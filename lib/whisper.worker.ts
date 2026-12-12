// Whisper in a Web Worker (transformers.js, onnxruntime-web). Models come from the Hugging Face CDN
// and are cached by the browser (Cache API). Imported only via `new Worker(new URL(...))` in lib/captions-web.ts.
/* eslint-disable @typescript-eslint/no-explicit-any */

const ctx: any = self;

const MODELS: Record<string, string> = {
  tiny: 'onnx-community/whisper-tiny',
  base: 'onnx-community/whisper-base',
  small: 'onnx-community/whisper-small',
};

type Loaded = { asr: any; device: 'webgpu' | 'wasm' };
const cache = new Map<string, Promise<Loaded>>();

const post = (msg: any) => ctx.postMessage(msg);

async function load(model: string, id: number, allowGpu: boolean): Promise<Loaded> {
  const key = `${model}:${allowGpu}`;
  if (cache.has(key)) return cache.get(key)!;

  const p = (async () => {
    const tf: any = await import('@huggingface/transformers');
    tf.env.allowLocalModels = false;
    tf.env.useBrowserCache = true;

    // aggregate download progress over all files
    const files = new Map<string, { loaded: number; total: number }>();
    const progress_callback = (p: any) => {
      if (p.status === 'progress' && p.total) {
        files.set(p.file, { loaded: p.loaded, total: p.total });
        let l = 0, t = 0;
        files.forEach((f) => { l += f.loaded; t += f.total; });
        post({ type: 'progress', id, stage: 'download', progress: t ? (l / t) * 100 : 0, mb: l / 1048576, totalMb: t / 1048576 });
      } else if (p.status === 'ready') {
        post({ type: 'progress', id, stage: 'init', progress: 100 });
      }
    };

    const create = (device: 'webgpu' | 'wasm') =>
      tf.pipeline('automatic-speech-recognition', MODELS[model], {
        device,
        // WebGPU: fp32 encoder (fp16 needs shader-f16 on every GPU) + q4 decoder is the smallest known-good mix.
        // WASM: q8 everywhere.
        dtype: device === 'webgpu' ? { encoder_model: 'fp32', decoder_model_merged: 'q4' } : 'q8',
        progress_callback,
      });

    if (allowGpu && ctx.navigator?.gpu) {
      try {
        const adapter = await ctx.navigator.gpu.requestAdapter();
        if (adapter) return { asr: await create('webgpu'), device: 'webgpu' as const };
      } catch (e) {
        console.warn('[whisper] WebGPU unavailable, falling back to WASM', e);
        files.clear();
      }
    }
    return { asr: await create('wasm'), device: 'wasm' as const };
  })();

  cache.set(key, p);
  p.catch(() => cache.delete(key));
  return p;
}

async function run(msg: any) {
  const { id, pcm, model, language, task } = msg as {
    id: number; pcm: Float32Array; model: string; language: string; task: 'transcribe' | 'translate';
  };
  const seconds = pcm.length / 16000;
  // measured: transformers.js v4 fires streamer.end() about once per ~11s of audio (not per 30s window)
  const totalChunks = Math.max(1, Math.ceil(seconds / 11));
  const run1 = async (allowGpu: boolean) => {
    const { asr, device } = await load(model, id, allowGpu);
    post({ type: 'progress', id, stage: 'decode', progress: 0, device });
    let done = 0;
    const args: any = {
      task: task || 'transcribe',
      return_timestamps: true,
      chunk_length_s: 30,
      stride_length_s: 5,
      // transformers.js has no chunk callback; generate() calls streamer.end() periodically
      streamer: {
        put() {},
        end() {
          done++;
          post({ type: 'progress', id, stage: 'decode', progress: Math.min(99, (done / totalChunks) * 100), device });
        },
      },
    };
    if (language && language !== 'auto') args.language = language;
    const res: any = await asr(pcm, args);
    return { res, device };
  };

  let out;
  try {
    out = await run1(true);
  } catch (e) {
    // a WebGPU run can fail at inference time on odd drivers: retry once on WASM
    if (cache.has(`${model}:true`) && (await cache.get(`${model}:true`)!.then((l) => l.device).catch(() => 'wasm')) === 'webgpu') {
      cache.delete(`${model}:true`);
      out = await run1(false);
    } else throw e;
  }
  post({
    type: 'done', id, device: out.device,
    chunks: out.res.chunks || null, text: out.res.text || '',
  });
}

ctx.onmessage = (ev: MessageEvent) => {
  const msg: any = ev.data;
  if (msg?.type === 'run') {
    run(msg).catch((e: any) => post({ type: 'error', id: msg.id, message: String(e?.message || e) }));
  }
};

export {};
