// Browser-side qpdf and Ghostscript (WebAssembly) for the "Web" PDF tools.
//
// Both engines are single-shot Emscripten programs (callMain), so every job gets a FRESH module instance
// (own virtual file system). The glue script and the .wasm are loaded from pinned jsDelivr URLs inside a
// dedicated Web Worker per engine (lazy singleton), so the UI never freezes and nothing is bundled into the
// Next.js build. The compiled WebAssembly.Module is cached in the worker, so only the first job pays for the
// download and compile.
//
// Everything is free and local: the PDF never leaves the browser.

export type WasmKind = 'qpdf' | 'gs';

const QPDF_BASE = 'https://cdn.jsdelivr.net/npm/@neslinesli93/qpdf-wasm@0.3.1/dist/';
const GS_BASE_URL = 'https://cdn.jsdelivr.net/npm/@jspawn/ghostscript-wasm@0.0.2/';

export const WASM_URLS: Record<WasmKind, { js: string; wasm: string; precompile?: boolean }> = {
  qpdf: { js: QPDF_BASE + 'qpdf.js', wasm: QPDF_BASE + 'qpdf.wasm' },
  gs: { js: GS_BASE_URL + 'gs.js', wasm: GS_BASE_URL + 'gs.wasm', precompile: true },
};

/** Above this a browser tab may run out of memory (the wasm heap is 32-bit and the file is copied a few times). */
export const BIG_PDF_BYTES = 100 * 1024 * 1024;
export const bigPdfWarning = (size: number): string | null =>
  size > BIG_PDF_BYTES
    ? `This file is ${(size / 1024 / 1024).toFixed(0)} MB. Files over 100 MB may run out of memory in the browser: close other tabs and expect it to be slow. The PC version handles big files better.`
    : null;

// ------------------------------------------------------------------ worker

/**
 * Plain-JS worker program (a string, so it needs no bundler support). One worker serves one engine: it loads
 * the Emscripten glue with importScripts (which defines the global `Module` factory), compiles the wasm once,
 * and for every job creates a new instance, writes the input files, calls main and reads the output files.
 */
export const WORKER_SOURCE = `
'use strict';
var factory = null, compiledP = null;
function ensure(urls) {
  if (!compiledP) {
    compiledP = Promise.resolve().then(function () {
      importScripts(urls.js);
      factory = self.Module;
      if (typeof factory !== 'function') throw new Error('The engine script did not load');
      // Ghostscript honours instantiateWasm, so its compiled module is reused for every job. qpdf's build has no
      // such hook and fetches the (small, HTTP-cached) wasm itself via locateFile.
      if (!urls.precompile) return null;
      return fetch(urls.wasm).then(function (r) {
        if (!r.ok) throw new Error('Could not download the engine (HTTP ' + r.status + ')');
        return r.arrayBuffer();
      }).then(function (b) { return WebAssembly.compile(b); });
    });
    compiledP.catch(function () { compiledP = null; });
  }
  return compiledP;
}
function runJob(msg) {
  return ensure(msg.urls).then(function (mod) {
    var log = [];
    var push = function () {
      if (log.length < 4000) log.push(Array.prototype.slice.call(arguments).join(' '));
    };
    // Both builds bind console.log / console.error at start-up and ignore the print / printErr options, so
    // the console is swapped while the instance is created to capture stdout and stderr.
    var oldLog = console.log, oldErr = console.error, oldWarn = console.warn;
    console.log = push; console.error = push; console.warn = push;
    var made;
    try {
      made = factory({
      noInitialRun: true,
      print: push,
      printErr: push,
      locateFile: function () { return msg.urls.wasm; },
      instantiateWasm: mod ? function (imports, ok) {
        WebAssembly.instantiate(mod, imports).then(function (i) { ok(i, mod); });
        return {};
      } : undefined
      });
    } finally { console.log = oldLog; console.error = oldErr; console.warn = oldWarn; }
    return made.then(function (inst) {
      var FS = inst.FS;
      msg.files.forEach(function (f) { FS.writeFile('/' + f.name, f.data); });
      var code = 0, crashed = '';
      try {
        var r = inst.callMain(msg.args);
        if (typeof r === 'number') code = r;
      } catch (e) {
        if (e && typeof e.status === 'number') code = e.status;
        else { code = -1; crashed = String((e && e.message) || e); }
      }
      var outputs = {}, transfer = [];
      msg.outputs.forEach(function (n) {
        try {
          var d = FS.readFile('/' + n);
          var copy = new Uint8Array(d.length); copy.set(d);
          outputs[n] = copy; transfer.push(copy.buffer);
        } catch (e) { /* missing output */ }
      });
      return { res: { id: msg.id, ok: true, code: code, crashed: crashed, log: log.join('\\n'), outputs: outputs }, transfer: transfer };
    });
  });
}
self.onmessage = function (ev) {
  var msg = ev.data;
  runJob(msg).then(function (o) { self.postMessage(o.res, o.transfer); }, function (e) {
    self.postMessage({ id: msg.id, ok: false, error: String((e && e.message) || e) });
  });
};
`;

export interface WorkerLike {
  postMessage(msg: unknown): void;
  terminate(): void;
  onmessage: ((ev: { data: any }) => void) | null;
  onerror: ((ev: any) => void) | null;
}

/** Overridable for tests (node has no Worker). */
export const wasmConfig: { createWorker: (kind: WasmKind) => WorkerLike; urls: typeof WASM_URLS } = {
  urls: WASM_URLS,
  createWorker: () => {
    const blob = new Blob([WORKER_SOURCE], { type: 'text/javascript' });
    const url = URL.createObjectURL(blob);
    const w = new Worker(url);
    setTimeout(() => URL.revokeObjectURL(url), 10_000);
    return w as unknown as WorkerLike;
  },
};

interface Pending { resolve: (v: any) => void; reject: (e: Error) => void }
const workers: Partial<Record<WasmKind, WorkerLike>> = {};
const pending = new Map<number, Pending>();
let nextId = 1;

function getWorker(kind: WasmKind): WorkerLike {
  let w = workers[kind];
  if (!w) {
    w = wasmConfig.createWorker(kind);
    const dropWorker = (err: Error) => {
      try { w!.terminate(); } catch { /* gone */ }
      if (workers[kind] === w) delete workers[kind];
      pending.forEach((p, id) => { pending.delete(id); p.reject(err); });
    };
    w.onmessage = (ev) => {
      const p = pending.get(ev.data?.id);
      if (!p) return;
      pending.delete(ev.data.id);
      p.resolve(ev.data);
    };
    w.onerror = (ev) => dropWorker(new Error(String(ev?.message || 'The PDF engine crashed')));
    workers[kind] = w;
  }
  return w;
}

/** Stop an engine's worker and free its memory (the next job starts a new one). */
export function releaseWasm(kind?: WasmKind) {
  for (const k of (kind ? [kind] : (['qpdf', 'gs'] as WasmKind[]))) {
    try { workers[k]?.terminate(); } catch { /* gone */ }
    delete workers[k];
  }
}

// ------------------------------------------------------------------ errors

/** An error whose message is safe to show to the user. */
export class PdfWasmError extends Error {
  constructor(message: string, public code: 'password' | 'wrong-password' | 'not-pdf' | 'oom' | 'engine' | 'failed' | 'not-smaller' = 'failed') {
    super(message);
    this.name = 'PdfWasmError';
  }
}

const OOM_RE = /out of memory|cannot enlarge memory|memory access out of bounds|allocation failed|RangeError|Invalid array length|abort\(/i;

function tail(log: string): string {
  const lines = log.split('\n').map((l) => l.trim()).filter((l) => l && !/^(Operand|Execution|Dictionary) stack|^--/.test(l));
  return lines.slice(-2).join(' ').slice(0, 300);
}

/** Map engine output / failures onto a friendly error. `what` names the tool for the generic fallback. */
export function mapEngineError(log: string, crashed: string, what: string): PdfWasmError {
  const all = log + '\n' + crashed;
  if (OOM_RE.test(all)) {
    return new PdfWasmError('The browser ran out of memory on this file. Close other tabs and try again, or use a smaller PDF (the PC version handles big files).', 'oom');
  }
  if (/invalid password/i.test(all)) return new PdfWasmError('Wrong password', 'wrong-password');
  if (/requires a password|password-protected|is encrypted|encryption/i.test(all) && /password/i.test(all)) {
    return new PdfWasmError('This PDF is password-protected. Unlock it first with PDF Unlock.', 'password');
  }
  if (/can't find PDF header|not a PDF|unable to find trailer|no \/Root|not a valid PDF|Couldn't initialise file|No pages will be processed/i.test(all)) {
    return new PdfWasmError(`This file doesn't look like a valid PDF (or it is too damaged for ${what}). Try PDF Repair.`, 'not-pdf');
  }
  const t = tail(log) || crashed.slice(0, 300);
  return new PdfWasmError(t ? `${what} failed: ${t}` : `${what} failed`, 'failed');
}

// ------------------------------------------------------------------ running a job

export interface EngineResult { code: number; log: string; outputs: Record<string, Uint8Array> }

/**
 * Run one single-shot job in a fresh module instance. `files` are written to the virtual FS root, `outputs`
 * names the files to read back. Never throws for a non-zero exit code (the caller inspects `code` and `log`),
 * only for crashes, out-of-memory and failures to load the engine.
 */
export async function runEngine(
  kind: WasmKind, args: string[], files: { name: string; data: Uint8Array }[], outputs: string[], label: string,
): Promise<EngineResult> {
  // let the "working" state paint before the worker starts hogging a CPU core
  await new Promise((r) => setTimeout(r, 30));
  const id = nextId++;
  let reply: any;
  try {
    reply = await new Promise((resolve, reject) => {
      pending.set(id, { resolve, reject });
      getWorker(kind).postMessage({ id, urls: wasmConfig.urls[kind], args, files, outputs });
    });
  } catch (e) {
    pending.delete(id);
    const msg = e instanceof Error ? e.message : String(e);
    if (OOM_RE.test(msg)) throw mapEngineError('', msg, label);
    throw new PdfWasmError(`${label} crashed: ${msg}`, 'engine');
  }
  if (!reply.ok) {
    releaseWasm(kind);
    if (OOM_RE.test(reply.error)) throw mapEngineError('', reply.error, label);
    throw new PdfWasmError(`Could not load ${label} in your browser (${reply.error}). Check your internet connection (the engine is downloaded once) and try again.`, 'engine');
  }
  if (reply.crashed) {
    releaseWasm(kind); // the instance is dead; drop the worker so its memory is returned
    throw mapEngineError(String(reply.log || ''), reply.crashed, label);
  }
  const log = String(reply.log || '').split('\n').filter((l) => !/^(wasm streaming compile failed|falling back to ArrayBuffer)/.test(l)).join('\n');
  return { code: reply.code, log, outputs: reply.outputs };
}

const IN = 'in.pdf';
const OUT = 'out.pdf';

/** True if the bytes start like a PDF (header within the first 1 KB, as readers allow). */
export function looksLikePdf(b: Uint8Array): boolean {
  const head = new TextDecoder('latin1').decode(b.subarray(0, 1024));
  return head.includes('%PDF-');
}

// ------------------------------------------------------------------ qpdf

/** qpdf --requires-password: 0 = needs a password, 2 = not encrypted, 3 = encrypted but opens without one. */
export async function qpdfEncryptionState(pdf: Uint8Array): Promise<'password' | 'none' | 'restrictions'> {
  const r = await runEngine('qpdf', ['--requires-password', '/' + IN], [{ name: IN, data: pdf }], [], 'qpdf');
  if (r.code === 0) return 'password';
  if (r.code === 3) return 'restrictions';
  // qpdf 12 reports "needs a password" as exit 2 plus an "invalid password" message; a plain exit 2 means
  // "not encrypted" unless it also printed an error (damaged file, not a PDF).
  if (r.code === 2 && /invalid password/i.test(r.log)) return 'password';
  if (r.code === 2 && !r.log.trim()) return 'none';
  throw mapEngineError(r.log, '', 'qpdf');
}

async function refuseLocked(pdf: Uint8Array) {
  if ((await qpdfEncryptionState(pdf)) === 'password') {
    throw new PdfWasmError('This PDF is password-protected. Unlock it first with PDF Unlock.', 'password');
  }
}

/** PDF passwords: 1-127 characters, no control characters. */
export function checkPassword(pw: string, what: string, required: boolean): string {
  if (!pw) {
    if (required) throw new PdfWasmError(`Enter ${what}`);
    return '';
  }
  if (pw.length > 127) throw new PdfWasmError(`${what[0].toUpperCase() + what.slice(1)} is too long (max 127 characters)`);
  if (/[\u0000-\u001f\u007f]/.test(pw)) throw new PdfWasmError(`${what[0].toUpperCase() + what.slice(1)} contains invalid characters`);
  return pw;
}

function randomHex(bytes: number): string {
  const a = new Uint8Array(bytes);
  (globalThis.crypto || (globalThis as any).msCrypto).getRandomValues(a);
  return Array.from(a, (x) => x.toString(16).padStart(2, '0')).join('');
}

export interface ProtectOptions { password: string; ownerPassword?: string; noPrint?: boolean; noCopy?: boolean; noEdit?: boolean }

/** AES-256: qpdf --encrypt user owner 256 [restrictions] -- in out. */
export async function protectPdf(pdf: Uint8Array, o: ProtectOptions): Promise<Uint8Array> {
  const user = checkPassword(o.password, 'a password', true);
  const owner = checkPassword(o.ownerPassword || '', 'the owner password', false) || randomHex(24);
  if ((await qpdfEncryptionState(pdf)) === 'password') {
    throw new PdfWasmError('This PDF already has a password. Unlock it first, then protect it again.', 'password');
  }
  const restrictions = [
    ...(o.noPrint ? ['--print=none'] : []),
    ...(o.noCopy ? ['--extract=n'] : []),
    ...(o.noEdit ? ['--modify=none', '--annotate=n', '--form=n', '--assemble=n'] : []),
  ];
  const r = await runEngine('qpdf', ['--encrypt', user, owner, '256', ...restrictions, '--', '/' + IN, '/' + OUT],
    [{ name: IN, data: pdf }], [OUT], 'Encryption');
  if (![0, 3].includes(r.code) || !r.outputs[OUT]?.length) throw mapEngineError(r.log, '', 'Encryption');
  return r.outputs[OUT];
}

/** qpdf [--password=…] --decrypt in out. */
export async function unlockPdf(pdf: Uint8Array, password: string): Promise<Uint8Array> {
  const state = await qpdfEncryptionState(pdf);
  if (state === 'none') throw new PdfWasmError("This PDF isn't password-protected, so there is nothing to unlock");
  const args: string[] = [];
  if (state === 'password') args.push(`--password=${checkPassword(password, "the PDF's password", true)}`);
  args.push('--decrypt', '/' + IN, '/' + OUT);
  const r = await runEngine('qpdf', args, [{ name: IN, data: pdf }], [OUT], 'Unlocking');
  if (/invalid password/i.test(r.log)) throw new PdfWasmError('Wrong password', 'wrong-password');
  if (![0, 3].includes(r.code) || !r.outputs[OUT]?.length) throw mapEngineError(r.log, '', 'Unlocking');
  return r.outputs[OUT];
}

// ------------------------------------------------------------------ Ghostscript

export const GS_BASE = ['-q', '-dSAFER', '-dNOPAUSE', '-dBATCH', '-sDEVICE=pdfwrite'];

/** Run Ghostscript. It can exit 0 even when it could not open the input, so its output is checked too. */
export async function runGs(args: string[], files: { name: string; data: Uint8Array }[]): Promise<EngineResult> {
  const r = await runEngine('gs', [...GS_BASE, ...args], files, [OUT], 'Ghostscript');
  if (/requires a password/i.test(r.log)) throw new PdfWasmError('This PDF is password-protected. Unlock it first with PDF Unlock.', 'password');
  if (/No pages will be processed|Couldn't initialise file/i.test(r.log)) {
    throw new PdfWasmError('Ghostscript could not read this PDF (it may be badly damaged)', 'not-pdf');
  }
  // a clean run exits 0; anything else (e.g. text that is not a PDF being read as PostScript) is a failure
  if (r.code !== 0) throw mapEngineError(r.log, '', 'Ghostscript');
  return r;
}

export type RepairMethod = 'qpdf' | 'ghostscript';

/** qpdf rewrite; if that fails, rebuild with Ghostscript's pdfwrite. */
export async function repairPdf(pdf: Uint8Array): Promise<{ data: Uint8Array; method: RepairMethod }> {
  try {
    const r = await runEngine('qpdf', ['/' + IN, '/' + OUT], [{ name: IN, data: pdf }], [OUT], 'qpdf');
    if ([0, 3].includes(r.code) && r.outputs[OUT]?.length && looksLikePdf(r.outputs[OUT])) return { data: r.outputs[OUT], method: 'qpdf' };
    if (/password/i.test(r.log)) throw mapEngineError(r.log, '', 'qpdf');
  } catch (e) {
    if (e instanceof PdfWasmError && (e.code === 'password' || e.code === 'oom')) throw e;
  }
  try {
    const r = await runGs([`-sOutputFile=/${OUT}`, '/' + IN], [{ name: IN, data: pdf }]);
    const out = r.outputs[OUT];
    if (!out?.length || !looksLikePdf(out)) throw new Error('empty output');
    return { data: out, method: 'ghostscript' };
  } catch (e) {
    if (e instanceof PdfWasmError && (e.code === 'password' || e.code === 'oom' || e.code === 'engine')) throw e;
    throw new PdfWasmError('This PDF is too damaged to repair (both qpdf and Ghostscript failed)', 'failed');
  }
}

/** sRGB profile that ships inside the Ghostscript wasm build (its %rom% file system). */
const ROM_SRGB = '%rom%iccprofiles/srgb.icc';
/** Fallback if the build has no ROM profile: Ghostscript's own sRGB profile, same version as the wasm. */
export const SRGB_ICC_URL = 'https://cdn.jsdelivr.net/gh/ArtifexSoftware/ghostpdl@ghostpdl-9.56.0/iccprofiles/srgb.icc';

/** PostScript prologue that adds an sRGB OutputIntent (needed for a valid PDF/A). Same as the server's. */
export function pdfaDefPs(iccPath: string): string {
  const ps = iccPath.replace(/[\\()]/g, (c) => '\\' + c);
  return [
    '%!',
    `/ICCProfile (${ps}) def`,
    '[/_objdef {icc_PDFA} /type /stream /OBJ pdfmark',
    '[{icc_PDFA} << /N 3 >> /PUT pdfmark',
    '[{icc_PDFA} ICCProfile (r) file /PUT pdfmark',
    '[/_objdef {OutputIntent_PDFA} /type /dict /OBJ pdfmark',
    '[{OutputIntent_PDFA} << /Type /OutputIntent /S /GTS_PDFA1 /DestOutputProfile {icc_PDFA} /OutputConditionIdentifier (sRGB IEC61966-2.1) /Info (sRGB IEC61966-2.1) >> /PUT pdfmark',
    '[{Catalog} << /OutputIntents [ {OutputIntent_PDFA} ] >> /PUT pdfmark',
    '',
  ].join('\n');
}

const textBytes = (s: string) => new TextEncoder().encode(s);
const PDFA_ARGS = ['-dPDFA=2', '-dPDFACompatibilityPolicy=1', '-sColorConversionStrategy=RGB'];

/** Cheap check: does the file carry an /OutputIntents entry? (Ghostscript writes the catalog uncompressed.) */
export function hasOutputIntent(pdf: Uint8Array): boolean {
  return new TextDecoder('latin1').decode(pdf).includes('/OutputIntents');
}

/**
 * PDF/A-2b, best effort. Tries the sRGB profile built into the Ghostscript wasm, then downloads Ghostscript's
 * own srgb.icc from the CDN. If neither works it still converts, but without an OutputIntent (`intent: false`).
 */
export async function pdfToPdfa(pdf: Uint8Array, opts: { fetchIcc?: () => Promise<Uint8Array> } = {}): Promise<{ data: Uint8Array; intent: boolean; profile: 'built-in' | 'downloaded' | 'none' }> {
  await refuseLocked(pdf);
  const input = { name: IN, data: pdf };
  const attempt = async (iccPath: string, extra: { name: string; data: Uint8Array }[]) => {
    const r = await runGs(
      [`--permit-file-read=${iccPath}`, ...PDFA_ARGS, `-sOutputFile=/${OUT}`, '/pdfa_def.ps', '/' + IN],
      [input, { name: 'pdfa_def.ps', data: textBytes(pdfaDefPs(iccPath)) }, ...extra],
    );
    const out = r.outputs[OUT];
    if (!out?.length || !looksLikePdf(out)) throw new Error('no output');
    return out;
  };
  try {
    const out = await attempt(ROM_SRGB, []);
    if (hasOutputIntent(out)) return { data: out, intent: true, profile: 'built-in' };
  } catch (e) {
    if (e instanceof PdfWasmError && ['password', 'oom', 'engine'].includes(e.code)) throw e;
  }
  try {
    const icc = opts.fetchIcc ? await opts.fetchIcc() : new Uint8Array(await (await fetch(SRGB_ICC_URL)).arrayBuffer());
    if (icc.length < 1000) throw new Error('bad profile');
    const out = await attempt('/srgb.icc', [{ name: 'srgb.icc', data: icc }]);
    if (hasOutputIntent(out)) return { data: out, intent: true, profile: 'downloaded' };
  } catch (e) {
    if (e instanceof PdfWasmError && ['password', 'oom', 'engine'].includes(e.code)) throw e;
  }
  const r = await runGs([...PDFA_ARGS, `-sOutputFile=/${OUT}`, '/' + IN], [input]);
  if (!r.outputs[OUT]?.length) throw new PdfWasmError('Ghostscript could not convert this PDF', 'failed');
  return { data: r.outputs[OUT], intent: false, profile: 'none' };
}

export type GsLevel = 'screen' | 'ebook' | 'printer';

const kb = (n: number) => (n < 1024 * 1024 ? `${(n / 1024).toFixed(1)} KB` : `${(n / 1024 / 1024).toFixed(2)} MB`);

/** Same arguments as the server's compress-gs. Throws PdfWasmError('not-smaller') if the result isn't smaller. */
export async function compressPdf(pdf: Uint8Array, level: GsLevel): Promise<Uint8Array> {
  await refuseLocked(pdf);
  const r = await runGs(['-dCompatibilityLevel=1.5', `-dPDFSETTINGS=/${level}`, '-dDetectDuplicateImages=true',
    '-dCompressFonts=true', '-dSubsetFonts=true', `-sOutputFile=/${OUT}`, '/' + IN], [{ name: IN, data: pdf }]);
  const out = r.outputs[OUT];
  if (!out?.length) throw new PdfWasmError('Ghostscript could not process this PDF', 'failed');
  if (out.length >= pdf.length) {
    throw new PdfWasmError(`This PDF is already well optimised: the ${level} setting gave ${kb(out.length)} vs ${kb(pdf.length)} originally. Try a stronger level.`, 'not-smaller');
  }
  return out;
}

/** Copy into a Blob for download / preview. */
export const pdfBlob = (b: Uint8Array) => new Blob([b as BlobPart], { type: 'application/pdf' });

/** Read a File and give back its bytes. */
export async function fileBytes(f: Blob): Promise<Uint8Array> {
  return new Uint8Array(await f.arrayBuffer());
}
