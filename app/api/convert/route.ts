import { NextRequest, NextResponse } from 'next/server';
import { createWriteStream } from 'fs';
import { Readable } from 'stream';
import { pipeline } from 'stream/promises';
import path from 'path';
import { makeTempDir, removeDir, fileResponse, errorJson } from '@/lib/media';
import { extOf, getFormat } from '@/lib/convert-formats';
import { convertFile, getCapabilities, planConversion, ConvertError, MAX_UPLOAD_BYTES } from '@/lib/convert-server';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 300;

// GET → which converters this server has (capability tokens; the client filters the picker with them)
export async function GET() {
  try {
    const caps = await getCapabilities();
    return NextResponse.json(caps, { headers: { 'Cache-Control': 'no-store' } });
  } catch (e) {
    console.error('[convert] probe', e);
    return errorJson(e);
  }
}

// POST multipart: file + to (+ optional from, used only when the file name has no usable extension)
export async function POST(req: NextRequest) {
  let dir = '';
  let handedOff = false;
  try {
    const len = Number(req.headers.get('content-length') || 0);
    if (len > MAX_UPLOAD_BYTES + 1024 * 1024) return NextResponse.json({ error: 'File is larger than 500 MB' }, { status: 413 });

    const form = await req.formData();
    const file = form.get('file');
    if (!file || typeof file === 'string') return NextResponse.json({ error: 'Upload a file first' }, { status: 400 });
    if (file.size > MAX_UPLOAD_BYTES) return NextResponse.json({ error: 'File is larger than 500 MB' }, { status: 413 });
    if (file.size === 0) return NextResponse.json({ error: 'The file is empty' }, { status: 400 });

    const to = String(form.get('to') || '').toLowerCase();
    let from = extOf(file.name || '');
    if (!getFormat(from)?.read) {
      const hinted = String(form.get('from') || '').toLowerCase();
      if (getFormat(hinted)?.read) from = hinted;
    }
    if (!getFormat(from)?.read) {
      return NextResponse.json({ error: `Unsupported file type${from ? ` ".${from}"` : ''}` }, { status: 400 });
    }
    // Whitelist check (catalogue + server capabilities) before touching the disk.
    await planConversion(from, to);

    dir = await makeTempDir();
    // The only user-controlled part of the stored name is the whitelisted extension.
    const input = path.join(dir, `input.${from}`);
    await pipeline(Readable.fromWeb(file.stream() as any), createWriteStream(input));

    const out = await convertFile({ dir, input, from, to });
    const base = (file.name || 'file').replace(/\.[^.]*$/, '').replace(/[^\w\-. ]+/g, '_').trim().slice(0, 80) || 'file';
    handedOff = true;
    return fileResponse(out.file, dir, `${base}.${to}`, out.mime);
  } catch (e) {
    if (e instanceof ConvertError) return errorJson(e, e.status);
    console.error('[convert]', e);
    return errorJson(new Error('Conversion failed'), 500);
  } finally {
    if (dir && !handedOff) removeDir(dir);
  }
}
