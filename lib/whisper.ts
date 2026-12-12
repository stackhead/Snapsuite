// Speech-to-text with Whisper running locally in Node (transformers.js + onnxruntime-node).
// The model downloads from Hugging Face on first use and is cached after that.

export type WhisperModel = 'base' | 'small';
export type WhisperLang = 'urdu' | 'english' | 'hindi' | 'auto';

export interface Cue {
  start: number;
  end: number;
  text: string;
}

const MODELS: Record<WhisperModel, string> = {
  base: 'onnx-community/whisper-base',
  small: 'onnx-community/whisper-small',
};

const cache = new Map<string, Promise<any>>();

async function getAsr(model: WhisperModel) {
  if (!cache.has(model)) {
    cache.set(
      model,
      (async () => {
        const { pipeline } = await import('@huggingface/transformers');
        return pipeline('automatic-speech-recognition', MODELS[model], { dtype: 'q8' } as any);
      })().catch((e) => {
        cache.delete(model);
        throw e;
      })
    );
  }
  return cache.get(model)!;
}

/** Transcribe 16 kHz mono PCM. task "translate" gives English text from any language. */
export async function transcribe(
  pcm: Float32Array,
  opts: { model?: WhisperModel; language?: WhisperLang; task?: 'transcribe' | 'translate' } = {}
): Promise<Cue[]> {
  const asr = await getAsr(opts.model || 'small');
  const args: any = { task: opts.task || 'transcribe', return_timestamps: true, chunk_length_s: 30, stride_length_s: 5 };
  if (opts.language && opts.language !== 'auto') args.language = opts.language;
  const res: any = await asr(pcm, args);
  const total = pcm.length / 16000;
  const chunks: any[] = res.chunks || [{ timestamp: [0, total], text: res.text }];
  const cues: Cue[] = [];
  for (const c of chunks) {
    const text = String(c.text || '').trim();
    if (!text) continue;
    const start = Number(c.timestamp?.[0] ?? cues.at(-1)?.end ?? 0);
    const end = Number(c.timestamp?.[1] ?? Math.min(total, start + 4));
    cues.push({ start, end: Math.max(end, start + 0.3), text });
  }
  return removeLoops(cues);
}

// Whisper sometimes repeats one word many times; collapse long runs.
function removeLoops(cues: Cue[]): Cue[] {
  return cues.map((c) => ({ ...c, text: c.text.replace(/(\b\S+\b)(?:\s+\1){3,}/gu, '$1') }));
}

/** Split long cues into short caption lines (good for reels). Timing is shared out by word count. */
export function splitCues(cues: Cue[], maxWords = 4): Cue[] {
  const out: Cue[] = [];
  for (const c of cues) {
    const words = c.text.split(/\s+/).filter(Boolean);
    if (words.length <= maxWords) { out.push(c); continue; }
    const groups: string[][] = [];
    for (let i = 0; i < words.length; i += maxWords) groups.push(words.slice(i, i + maxWords));
    const per = (c.end - c.start) / words.length;
    let t = c.start;
    for (const g of groups) {
      const end = t + per * g.length;
      out.push({ start: t, end, text: g.join(' ') });
      t = end;
    }
  }
  return out;
}

const ts = (s: number) => {
  const ms = Math.max(0, Math.round(s * 1000));
  const h = Math.floor(ms / 3600000), m = Math.floor((ms % 3600000) / 60000), sec = Math.floor((ms % 60000) / 1000);
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(sec).padStart(2, '0')},${String(ms % 1000).padStart(3, '0')}`;
};

export function toSrt(cues: Cue[]): string {
  return cues.map((c, i) => `${i + 1}\n${ts(c.start)} --> ${ts(c.end)}\n${c.text}\n`).join('\n');
}
