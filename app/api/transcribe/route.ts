import { NextRequest, NextResponse } from 'next/server';
import { promises as fsp } from 'fs';
import path from 'path';
import { makeTempDir, removeDir, saveUpload, decodePcm16k, run, errorJson } from '@/lib/media';
import { transcribe, splitCues, toSrt, WhisperLang, WhisperModel } from '@/lib/whisper';
import { YTDLP, baseArgs } from '@/lib/ytdlp';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

// POST multipart: file (audio/video) OR url (YouTube / Instagram / TikTok link)
// fields: language (urdu|english|hindi|auto), task (transcribe|translate), model (base|small), maxWords
export async function POST(req: NextRequest) {
  let dir = '';
  try {
    const form = await req.formData();
    const file = form.get('file');
    const url = String(form.get('url') || '').trim();
    const language = (String(form.get('language') || 'urdu') as WhisperLang);
    const task = String(form.get('task') || 'transcribe') === 'translate' ? 'translate' : 'transcribe';
    const model = (String(form.get('model') || 'small') === 'base' ? 'base' : 'small') as WhisperModel;
    const maxWords = Math.max(0, parseInt(String(form.get('maxWords') || '0')) || 0);

    dir = await makeTempDir();
    let input = '';
    if (file && typeof file !== 'string') {
      input = await saveUpload(file, dir);
    } else if (/^https?:\/\//i.test(url)) {
      await run(YTDLP, [...baseArgs(), '-f', 'ba/b', '-o', path.join(dir, 'audio.%(ext)s'), url], 10 * 60 * 1000);
      const f = (await fsp.readdir(dir)).find((n) => n.startsWith('audio.') && !n.endsWith('.part'));
      if (!f) throw new Error('Could not download audio from that link');
      input = path.join(dir, f);
    } else {
      return NextResponse.json({ error: 'Upload a file or paste a link' }, { status: 400 });
    }

    const pcm = await decodePcm16k(input);
    if (pcm.length < 16000 * 0.5) throw new Error('No audio found in this file');
    let cues = await transcribe(pcm, { model, language, task });
    if (maxWords > 0) cues = splitCues(cues, maxWords);
    return NextResponse.json({
      duration: pcm.length / 16000,
      text: cues.map((c) => c.text).join(' '),
      cues,
      srt: toSrt(cues),
    });
  } catch (e) {
    console.error('[transcribe]', e);
    return errorJson(e);
  } finally {
    if (dir) removeDir(dir);
  }
}
