import { spawn } from 'child_process';
import { createReadStream, promises as fsp } from 'fs';
import { tmpdir } from 'os';
import path from 'path';
import { NextResponse } from 'next/server';

// Server-side helpers for the video/audio tools. Needs `ffmpeg` on PATH (or FFMPEG_PATH).
export const FFMPEG = process.env.FFMPEG_PATH || 'ffmpeg';

export async function makeTempDir(): Promise<string> {
  return fsp.mkdtemp(path.join(tmpdir(), 'snapsuite-'));
}

export async function removeDir(dir: string) {
  await fsp.rm(dir, { recursive: true, force: true }).catch(() => {});
}

/** Save an uploaded File into dir, keeping a safe extension. */
export async function saveUpload(file: File, dir: string, base = 'input'): Promise<string> {
  const ext = (path.extname(file.name || '').toLowerCase().replace(/[^.a-z0-9]/g, '') || '.mp4').slice(0, 6);
  const p = path.join(dir, base + ext);
  await fsp.writeFile(p, Buffer.from(await file.arrayBuffer()));
  return p;
}

export function run(cmd: string, args: string[], timeoutMs = 30 * 60 * 1000): Promise<{ stdout: Buffer; stderr: string }> {
  return new Promise((resolve, reject) => {
    const out: Buffer[] = [];
    let err = '';
    const p = spawn(cmd, args);
    const timer = setTimeout(() => p.kill('SIGKILL'), timeoutMs);
    p.on('error', (e: any) => {
      clearTimeout(timer);
      reject(e?.code === 'ENOENT' ? new Error(`${path.basename(cmd)} is not installed`) : e);
    });
    p.stdout.on('data', (d) => out.push(d));
    p.stderr.on('data', (d) => (err += d));
    p.on('close', (code) => {
      clearTimeout(timer);
      if (code === 0) return resolve({ stdout: Buffer.concat(out), stderr: err });
      const lines = err.trim().split('\n').filter((l) => !l.startsWith('  ') && l.trim());
      reject(new Error((lines.slice(-2).join(' ') || `${path.basename(cmd)} exited with ${code}`).slice(0, 400)));
    });
  });
}

export function ffmpeg(args: string[]) {
  return run(FFMPEG, ['-nostdin', '-y', '-loglevel', 'error', ...args]);
}

/** Decode any audio/video file to 16 kHz mono float32 PCM (for whisper). */
export async function decodePcm16k(file: string): Promise<Float32Array> {
  const { stdout } = await run(FFMPEG, ['-nostdin', '-loglevel', 'error', '-i', file, '-vn', '-ac', '1', '-ar', '16000', '-f', 'f32le', '-']);
  const copy = new Uint8Array(stdout.byteLength);
  copy.set(stdout);
  return new Float32Array(copy.buffer);
}

export async function probeDuration(file: string): Promise<number> {
  const probe = process.env.FFPROBE_PATH || (FFMPEG.endsWith('ffmpeg') ? FFMPEG.replace(/ffmpeg$/, 'ffprobe') : 'ffprobe');
  const { stdout } = await run(probe, ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', file]);
  return parseFloat(stdout.toString()) || 0;
}

/** Stream a file back as a download and delete its temp dir afterwards. */
export async function fileResponse(file: string, dir: string, downloadName: string, contentType: string) {
  const stat = await fsp.stat(file);
  const node = createReadStream(file);
  const readable = new ReadableStream({
    start(controller) {
      node.on('data', (chunk) => controller.enqueue(chunk));
      node.on('end', () => { controller.close(); removeDir(dir); });
      node.on('error', (e) => { controller.error(e); removeDir(dir); });
    },
    cancel() { node.destroy(); removeDir(dir); },
  });
  const safe = downloadName.replace(/[^a-z0-9\-_.]/gi, '_');
  return new NextResponse(readable, {
    status: 200,
    headers: {
      'Content-Type': contentType,
      'Content-Length': String(stat.size),
      'Content-Disposition': `attachment; filename="${safe}"`,
    },
  });
}

export function errorJson(err: unknown, status = 500) {
  const msg = err instanceof Error ? err.message : String(err);
  return NextResponse.json({ error: msg }, { status });
}
