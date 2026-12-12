import { NextRequest, NextResponse } from 'next/server';
import { promises as fsp } from 'fs';
import path from 'path';
import { makeTempDir, removeDir, saveUpload, ffmpeg, fileResponse, errorJson } from '@/lib/media';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const ENC = ['-c:v', 'libx264', '-preset', 'veryfast', '-pix_fmt', 'yuv420p', '-c:a', 'aac', '-b:a', '128k', '-movflags', '+faststart'];

/** "1:05", "00:01:05.5" or "65" → seconds */
function secs(v: FormDataEntryValue | null): number {
  const s = String(v ?? '').trim();
  if (!s) return NaN;
  return s.split(':').reduce((acc, part) => acc * 60 + parseFloat(part || '0'), 0);
}

const hasArabicScript = (s: string) => /[؀-ۿ]/.test(s);

// POST multipart: file + op (trim | compress | vertical | thumb | mute | burn) + op params
export async function POST(req: NextRequest) {
  let dir = '';
  let handedOff = false;
  try {
    const form = await req.formData();
    const file = form.get('file');
    const op = String(form.get('op') || '');
    if (!file || typeof file === 'string') return NextResponse.json({ error: 'Upload a video first' }, { status: 400 });

    dir = await makeTempDir();
    const input = await saveUpload(file, dir);
    const base = (file.name || 'video').replace(/\.[^.]+$/, '').slice(0, 50) || 'video';
    const out = path.join(dir, 'output.mp4');

    if (op === 'trim') {
      const start = secs(form.get('start')), end = secs(form.get('end'));
      if (isNaN(start) || isNaN(end) || end <= start) throw new Error('Set a start time and an end time after it');
      await ffmpeg(['-ss', String(start), '-to', String(end), '-i', input, ...ENC, '-crf', '20', out]);
      // note: -ss/-to before -i are relative to input start
    } else if (op === 'compress') {
      const level = String(form.get('level') || 'medium');
      const crf = level === 'small' ? '32' : level === 'high' ? '23' : '27';
      const maxSide = parseInt(String(form.get('maxSide') || '1080')) || 1080;
      await ffmpeg(['-i', input, '-vf', `scale='if(gt(iw,ih),min(${maxSide},iw),-2)':'if(gt(iw,ih),-2,min(${maxSide},ih))'`,
        ...ENC, '-crf', crf, '-b:a', '96k', out]);
    } else if (op === 'vertical') {
      const mode = String(form.get('mode') || 'blur');
      const vf = mode === 'crop'
        ? 'scale=1080:1920:force_original_aspect_ratio=increase,crop=1080:1920,setsar=1'
        : '[0:v]split[a][b];[a]scale=1080:1920:force_original_aspect_ratio=increase,crop=1080:1920,boxblur=24:2[bg];[b]scale=1080:1920:force_original_aspect_ratio=decrease[fg];[bg][fg]overlay=(W-w)/2:(H-h)/2,setsar=1';
      await ffmpeg(['-i', input, mode === 'crop' ? '-vf' : '-filter_complex', vf, ...ENC, '-crf', '20', out]);
    } else if (op === 'mute') {
      await ffmpeg(['-i', input, '-c:v', 'copy', '-an', out]);
    } else if (op === 'thumb') {
      const at = secs(form.get('at'));
      const jpg = path.join(dir, 'thumb.jpg');
      await ffmpeg(['-ss', String(isNaN(at) ? 1 : at), '-i', input, '-frames:v', '1', '-q:v', '2', jpg]);
      handedOff = true;
      return fileResponse(jpg, dir, `${base}_thumbnail.jpg`, 'image/jpeg');
    } else if (op === 'burn') {
      const srt = String(form.get('srt') || '');
      if (!srt.trim()) throw new Error('No captions to burn');
      await fsp.writeFile(path.join(dir, 'subs.srt'), srt, 'utf8');
      const size = Math.min(40, Math.max(8, parseInt(String(form.get('size') || '20')) || 20));
      const pos = String(form.get('position') || 'lower');
      const align = pos === 'middle' ? 5 : pos === 'top' ? 8 : 2;
      const marginV = pos === 'lower' ? 70 : 20;
      const font = hasArabicScript(srt) ? 'Noto Naskh Arabic' : 'Noto Sans';
      const style = `FontName=${font},Fontsize=${size},Bold=1,PrimaryColour=&H00FFFFFF,OutlineColour=&H00000000,BackColour=&H80000000,BorderStyle=1,Outline=2,Shadow=1,Alignment=${align},MarginV=${marginV}`;
      const subsPath = path.join(dir, 'subs.srt').replace(/\\/g, '/').replace(/:/g, '\\:');
      await ffmpeg(['-i', input, '-vf', `subtitles='${subsPath}':charenc=UTF-8:force_style='${style}'`, ...ENC, '-crf', '20', out]);
    } else {
      return NextResponse.json({ error: `Unknown operation "${op}"` }, { status: 400 });
    }

    handedOff = true;
    return fileResponse(out, dir, `${base}_${op}.mp4`, 'video/mp4');
  } catch (e) {
    console.error('[video]', e);
    return errorJson(e);
  } finally {
    if (dir && !handedOff) removeDir(dir);
  }
}
