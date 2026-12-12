import { spawn } from 'child_process';
import { existsSync, promises as fsp, readdirSync } from 'fs';
import dns from 'dns';
import net from 'net';
import path from 'path';
import { pathToFileURL } from 'url';
import type { Readable, Writable } from 'stream';
import { NextResponse } from 'next/server';

// Server-side helpers for the PDF tools (app/api/pdf). Wraps LibreOffice, qpdf, Ghostscript and
// headless Chromium. Every binary path can be overridden by env: SOFFICE_PATH, QPDF_PATH, GS_PATH, CHROMIUM_PATH.

export const MAX_PDF_UPLOAD = 200 * 1024 * 1024; // 200 MB
export const MAX_HTML_CHARS = 5 * 1024 * 1024; // 5 MB of pasted / uploaded HTML
export const TOOL_TIMEOUT_MS = 120_000;

/** An error whose message is safe to show to the user, with the HTTP status to answer with. */
export class HttpError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}

/** A tool exited with an unexpected code. `stderr` is kept for callers that want to inspect it. */
export class ToolFailed extends Error {
  constructor(message: string, public code: number | null, public stderr: string) {
    super(message);
  }
}

export type BinKind = 'soffice' | 'qpdf' | 'gs' | 'chromium';

const CHROMIUM_DEFAULT = '/opt/pw-browsers/chromium-1243/chrome-linux64/chrome';

const BINS: Record<BinKind, { env: string; label: string; install: string; path: () => string }> = {
  soffice: {
    env: 'SOFFICE_PATH', label: 'LibreOffice',
    install: 'sudo apt install libreoffice-writer libreoffice-calc libreoffice-impress',
    path: () => (existsSync('/usr/bin/soffice') ? '/usr/bin/soffice' : 'soffice'),
  },
  qpdf: {
    env: 'QPDF_PATH', label: 'qpdf', install: 'sudo apt install qpdf',
    path: () => (existsSync('/usr/bin/qpdf') ? '/usr/bin/qpdf' : 'qpdf'),
  },
  gs: {
    env: 'GS_PATH', label: 'Ghostscript', install: 'sudo apt install ghostscript',
    path: () => (existsSync('/usr/bin/gs') ? '/usr/bin/gs' : 'gs'),
  },
  chromium: {
    env: 'CHROMIUM_PATH', label: 'Chromium', install: 'sudo apt install chromium',
    path: () => (existsSync(CHROMIUM_DEFAULT) ? CHROMIUM_DEFAULT : 'chromium'),
  },
};

export function binPath(kind: BinKind): string {
  return process.env[BINS[kind].env] || BINS[kind].path();
}

function missingBinary(kind: BinKind) {
  const b = BINS[kind];
  return new HttpError(503, `${b.label} is not installed on the server: ${b.install} (or set ${b.env} to its path)`);
}

function killTree(pid: number | undefined) {
  if (!pid) return;
  try { process.kill(-pid, 'SIGKILL'); } catch { try { process.kill(pid, 'SIGKILL'); } catch { /* already gone */ } }
}

export interface RunResult { code: number; stdout: string; stderr: string }

/**
 * Spawn a binary with an args array (never a shell). It runs in its own process group so a timeout kills
 * helpers it forked too (LibreOffice's soffice.bin). Exit codes outside `okCodes` reject with ToolFailed.
 * Arguments are never logged or echoed back.
 */
export function runBin(
  kind: BinKind,
  args: string[],
  opts: { timeoutMs?: number; okCodes?: number[]; env?: NodeJS.ProcessEnv; cwd?: string } = {},
): Promise<RunResult> {
  const { timeoutMs = TOOL_TIMEOUT_MS, okCodes = [0], env, cwd } = opts;
  const label = BINS[kind].label;
  return new Promise((resolve, reject) => {
    let out = '';
    let err = '';
    let timedOut = false;
    const cap = (s: string, d: Buffer) => (s.length < 1_000_000 ? s + d.toString() : s);
    const p = spawn(binPath(kind), args, { detached: true, stdio: ['ignore', 'pipe', 'pipe'], env: env || process.env, cwd });
    const timer = setTimeout(() => { timedOut = true; killTree(p.pid); }, timeoutMs);
    p.on('error', (e: NodeJS.ErrnoException) => {
      clearTimeout(timer);
      reject(e?.code === 'ENOENT' || e?.code === 'EACCES' ? missingBinary(kind) : e);
    });
    p.stdout!.on('data', (d: Buffer) => { out = cap(out, d); });
    p.stderr!.on('data', (d: Buffer) => { err = cap(err, d); });
    p.on('close', (code) => {
      clearTimeout(timer);
      if (timedOut) return reject(new HttpError(504, `${label} took longer than ${Math.round(timeoutMs / 1000)} s and was stopped`));
      if (code !== null && okCodes.includes(code)) return resolve({ code, stdout: out, stderr: err });
      const lines = err.trim().split('\n').map((l) => l.trim()).filter((l) => l && !/^(Operand|Execution|Dictionary) stack|^--/.test(l));
      const msg = (lines.slice(-2).join(' ') || `${label} exited with code ${code}`).slice(0, 400);
      reject(new ToolFailed(msg, code, err));
    });
  });
}

/** True if the file starts like a PDF (header within the first 1 KB, as readers allow). */
export async function looksLikePdf(file: string): Promise<boolean> {
  const fh = await fsp.open(file, 'r');
  try {
    const buf = Buffer.alloc(1024);
    const { bytesRead } = await fh.read(buf, 0, 1024, 0);
    return buf.subarray(0, bytesRead).includes('%PDF-');
  } finally {
    await fh.close();
  }
}

export async function fileSize(file: string): Promise<number> {
  return (await fsp.stat(file).catch(() => null))?.size ?? 0;
}

// ---------------------------------------------------------------- LibreOffice

/**
 * Convert `input` with LibreOffice into `dir/out/`, using a per-request profile so parallel conversions
 * don't clash. Returns the path of the produced file.
 */
export async function sofficeConvert(input: string, dir: string, convertTo: string, infilter?: string): Promise<string> {
  const outDir = path.join(dir, 'out');
  const profile = path.join(dir, 'lo-profile');
  await fsp.mkdir(outDir, { recursive: true });
  const args = [
    `-env:UserInstallation=${pathToFileURL(profile).href}`,
    '--headless', '--norestore', '--nolockcheck', '--nodefault', '--nologo',
    ...(infilter ? [`--infilter=${infilter}`] : []),
    '--convert-to', convertTo, '--outdir', outDir, input,
  ];
  await runBin('soffice', args, { env: { ...process.env, HOME: dir, SAL_USE_VCLPLUGIN: 'svp' }, cwd: dir });
  const produced = (await fsp.readdir(outDir)).filter((f) => !f.startsWith('.'));
  if (!produced.length) {
    throw new HttpError(422, 'LibreOffice could not convert this file. It may be damaged, password-protected or not really that format.');
  }
  return path.join(outDir, produced[0]);
}

// ---------------------------------------------------------------- Ghostscript

export const GS_BASE = ['-q', '-dSAFER', '-dNOPAUSE', '-dBATCH', '-sDEVICE=pdfwrite'];

/**
 * Run Ghostscript. gs can exit 0 even when it could not open the input at all ("Couldn't initialise file",
 * "No pages will be processed"), so its stderr is checked too.
 */
export async function runGs(args: string[]): Promise<RunResult> {
  let r: RunResult;
  try {
    r = await runBin('gs', [...GS_BASE, ...args]);
  } catch (e) {
    throw passwordHint(e) || e;
  }
  const log = r.stdout + r.stderr; // gs prints its PDF interpreter errors on stdout
  if (/requires a password/i.test(log)) throw passwordHint(new Error('password'))!;
  if (/No pages will be processed|Couldn't initialise file/i.test(log)) {
    throw new ToolFailed('Ghostscript could not read this PDF (it may be badly damaged)', 0, log);
  }
  return r;
}

/** Map Ghostscript / qpdf failures on an encrypted input to a friendly 400. */
export function passwordHint(e: unknown): HttpError | null {
  if (e instanceof HttpError) return null;
  const text = e instanceof ToolFailed ? e.stderr + e.message : e instanceof Error ? e.message : '';
  if (/password|encrypt/i.test(text)) return new HttpError(400, 'This PDF is password-protected. Unlock it first with PDF Unlock.');
  return null;
}

/** Find an sRGB ICC profile for the PDF/A OutputIntent. */
export function findSrgbIcc(): string | null {
  if (process.env.GS_SRGB_ICC && existsSync(process.env.GS_SRGB_ICC)) return process.env.GS_SRGB_ICC;
  const candidates: string[] = [];
  try {
    for (const v of readdirSync('/usr/share/ghostscript')) candidates.push(path.join('/usr/share/ghostscript', v, 'iccprofiles', 'srgb.icc'));
  } catch { /* no versioned dir */ }
  candidates.push('/usr/share/ghostscript/iccprofiles/srgb.icc', '/usr/share/color/icc/ghostscript/srgb.icc', '/usr/share/color/icc/sRGB.icc');
  return candidates.find((c) => existsSync(c)) || null;
}

/** PostScript prologue that adds an sRGB OutputIntent (needed for a valid PDF/A). */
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

// ---------------------------------------------------------------- SSRF guard

const blockV4 = new net.BlockList();
for (const [a, p] of [
  ['0.0.0.0', 8], ['10.0.0.0', 8], ['100.64.0.0', 10], ['127.0.0.0', 8], ['169.254.0.0', 16], ['172.16.0.0', 12],
  ['192.0.0.0', 24], ['192.0.2.0', 24], ['192.168.0.0', 16], ['198.18.0.0', 15], ['198.51.100.0', 24], ['203.0.113.0', 24], ['224.0.0.0', 3],
] as const) blockV4.addSubnet(a, p, 'ipv4');
const blockV6 = new net.BlockList();
for (const [a, p] of [['::', 128], ['::1', 128], ['fc00::', 7], ['fe80::', 10], ['fec0::', 10], ['ff00::', 8], ['2001:db8::', 32]] as const) blockV6.addSubnet(a, p, 'ipv6');

/** Private, loopback, link-local, CGNAT, multicast or reserved address? (IPv4-mapped / NAT64 IPv6 included.) */
export function isPrivateAddress(ip: string): boolean {
  const v = net.isIP(ip);
  if (v === 4) return blockV4.check(ip, 'ipv4');
  if (v !== 6) return true;
  const lower = ip.toLowerCase();
  const embedded = lower.match(/^(?:::ffff:(?:0:)?|64:ff9b::)(.+)$/);
  if (embedded) {
    const rest = embedded[1];
    if (net.isIP(rest) === 4) return blockV4.check(rest, 'ipv4');
    const hex = rest.split(':');
    if (hex.length === 2) {
      const n = (parseInt(hex[0], 16) << 16) | parseInt(hex[1], 16);
      return blockV4.check([n >>> 24, (n >>> 16) & 255, (n >>> 8) & 255, n & 255].join('.'), 'ipv4');
    }
  }
  return blockV6.check(lower, 'ipv6');
}

function blockedHostname(host: string): boolean {
  return host === 'localhost' || host.endsWith('.localhost') || host.endsWith('.local') || host.endsWith('.internal') || host === '';
}

/** Resolve a hostname and say whether every address it maps to is public. */
async function hostIsPublic(hostname: string): Promise<boolean> {
  const host = hostname.toLowerCase().replace(/^\[|\]$/g, '').replace(/\.$/, '');
  if (blockedHostname(host)) return false;
  if (net.isIP(host)) return !isPrivateAddress(host);
  try {
    const addrs = await dns.promises.lookup(host, { all: true, verbatim: true });
    return addrs.length > 0 && addrs.every((a) => !isPrivateAddress(a.address));
  } catch {
    return false;
  }
}

/** Validate a user-supplied URL: http/https only, no credentials, and a public host. */
export async function assertPublicUrl(raw: string): Promise<URL> {
  let u: URL;
  try { u = new URL(raw.trim()); } catch { throw new HttpError(400, 'That is not a valid web address'); }
  if (u.protocol !== 'http:' && u.protocol !== 'https:') throw new HttpError(400, 'Only http:// and https:// addresses are allowed');
  if (u.username || u.password) throw new HttpError(400, 'Addresses with a username or password are not allowed');
  if (!(await hostIsPublic(u.hostname))) {
    throw new HttpError(400, `"${u.hostname.slice(0, 80)}" is a local/private address or could not be found; only public web pages can be converted`);
  }
  return u;
}

// ---------------------------------------------------------------- HTML → PDF (headless Chromium)

const PAPER = { A4: { w: 8.27, h: 11.69 }, Letter: { w: 8.5, h: 11 } } as const;
export type Paper = keyof typeof PAPER;
const FAKE_HOST = 'html-to-pdf.snapsuite.invalid';
const FAKE_URL = `http://${FAKE_HOST}/index.html`;

/**
 * Render pasted HTML or a public URL to PDF with headless Chromium, driven over --remote-debugging-pipe.
 * Every network request the page (and its iframes / workers) makes is intercepted: only public http(s)
 * hosts are allowed, so redirects and sub-resources can't reach localhost, the LAN or cloud metadata, and
 * pasted HTML is served from a fake http origin so it can never read file:// paths on the server.
 */
export async function renderHtmlToPdf(opts: {
  dir: string; out: string; html?: string; url?: string; paper: Paper; landscape?: boolean; timeoutMs?: number;
}): Promise<void> {
  const { dir, out, html, url, paper, landscape = false, timeoutMs = TOOL_TIMEOUT_MS } = opts;
  const args = [
    '--headless=new', '--no-sandbox', '--disable-gpu', '--no-first-run', '--no-default-browser-check',
    '--disable-extensions', '--disable-background-networking', '--disable-sync', '--disable-component-update',
    '--disable-default-apps', '--mute-audio', '--hide-scrollbars', '--block-new-web-contents', '--disable-dev-shm-usage',
    `--user-data-dir=${path.join(dir, 'chrome-profile')}`, '--remote-debugging-pipe', 'about:blank',
  ];

  const p = spawn(binPath('chromium'), args, { detached: true, stdio: ['ignore', 'ignore', 'pipe', 'pipe', 'pipe'] });
  const toChrome = p.stdio[3] as Writable;
  const fromChrome = p.stdio[4] as Readable;

  let failed: Error | null = null;
  let failWaiters: ((e: Error) => void)[] = [];
  const fail = (e: Error) => {
    if (failed) return;
    failed = e;
    for (const w of failWaiters) w(e);
    failWaiters = [];
  };
  const onFail = <T>(promise: Promise<T>) => new Promise<T>((resolve, reject) => {
    if (failed) return reject(failed);
    failWaiters.push(reject);
    promise.then(resolve, reject);
  });

  p.on('error', (e: NodeJS.ErrnoException) => fail(e?.code === 'ENOENT' || e?.code === 'EACCES' ? missingBinary('chromium') : e));
  const exited = new Promise<void>((resolve) => p.on('close', () => { fail(new HttpError(500, 'Chromium closed unexpectedly')); resolve(); }));
  const waitExit = (ms: number) => Promise.race([exited, new Promise<void>((r) => setTimeout(r, ms))]);
  toChrome.on('error', () => { /* reported via close */ });
  const timer = setTimeout(() => fail(new HttpError(504, `Rendering took longer than ${Math.round(timeoutMs / 1000)} s and was stopped`)), timeoutMs);

  // --- minimal CDP client (NUL-delimited JSON over fds 3/4)
  let nextId = 1;
  const pending = new Map<number, { resolve: (v: any) => void; reject: (e: Error) => void }>();
  const handlers: ((msg: any) => void)[] = [];
  let buf = Buffer.alloc(0);
  fromChrome.on('data', (chunk: Buffer) => {
    buf = Buffer.concat([buf, chunk]);
    let i: number;
    while ((i = buf.indexOf(0)) !== -1) {
      const raw = buf.subarray(0, i).toString('utf8');
      buf = buf.subarray(i + 1);
      let msg: any;
      try { msg = JSON.parse(raw); } catch { continue; }
      if (typeof msg.id === 'number' && pending.has(msg.id)) {
        const w = pending.get(msg.id)!;
        pending.delete(msg.id);
        if (msg.error) w.reject(new Error(msg.error.message || 'CDP error'));
        else w.resolve(msg.result);
      } else if (msg.method) {
        for (const h of handlers) h(msg);
      }
    }
  });
  const send = (method: string, params: object = {}, sessionId?: string): Promise<any> => {
    if (failed) return Promise.reject(failed);
    const id = nextId++;
    return new Promise((resolve, reject) => {
      pending.set(id, { resolve, reject });
      toChrome.write(JSON.stringify({ id, method, params, ...(sessionId ? { sessionId } : {}) }) + '\0');
    });
  };
  const quiet = (pr: Promise<unknown>) => { pr.catch(() => {}); };

  // --- request filter
  const hostCache = new Map<string, Promise<boolean>>();
  const allowed = async (raw: string): Promise<boolean> => {
    let u: URL;
    try { u = new URL(raw); } catch { return false; }
    if (u.protocol !== 'http:' && u.protocol !== 'https:') return false;
    if (u.hostname === FAKE_HOST) return false; // relative links of pasted HTML go nowhere
    if (!hostCache.has(u.hostname)) hostCache.set(u.hostname, hostIsPublic(u.hostname));
    return hostCache.get(u.hostname)!;
  };
  const htmlB64 = html !== undefined ? Buffer.from(html, 'utf8').toString('base64') : '';

  const pageEvents: ((msg: any) => void)[] = [];
  // Channels the request filter can't see: WebSocket, WebRTC, service / shared workers.
  const stopWorker = 'try{window.WebSocket=undefined;window.RTCPeerConnection=undefined;window.webkitRTCPeerConnection=undefined;'
    + 'window.SharedWorker=undefined;Object.defineProperty(Navigator.prototype,"serviceWorker",{get:function(){return undefined;}});}catch(e){}';

  /** Prepare a session (page, iframe or worker) so all its requests go through the filter. */
  const instrument = async (sessionId: string, isPage: boolean) => {
    await send('Fetch.enable', { patterns: [{ urlPattern: '*', requestStage: 'Request' }] }, sessionId);
    quiet(send('Network.enable', {}, sessionId).then(() => send('Network.setBlockedURLs', { urls: ['ws://*', 'wss://*'] }, sessionId)));
    if (isPage) quiet(send('Page.addScriptToEvaluateOnNewDocument', { source: stopWorker }, sessionId));
    await send('Target.setAutoAttach', { autoAttach: true, waitForDebuggerOnStart: true, flatten: true }, sessionId).catch(() => {});
  };

  handlers.push((msg) => {
    const sid: string | undefined = msg.sessionId;
    if (msg.method === 'Fetch.requestPaused' && sid) {
      const requestId = msg.params.requestId;
      const reqUrl: string = msg.params.request?.url || '';
      if (html !== undefined && reqUrl === FAKE_URL) {
        quiet(send('Fetch.fulfillRequest', {
          requestId, responseCode: 200,
          responseHeaders: [{ name: 'Content-Type', value: 'text/html; charset=utf-8' }],
          body: htmlB64,
        }, sid));
        return;
      }
      allowed(reqUrl).then(
        (ok) => quiet(ok ? send('Fetch.continueRequest', { requestId }, sid) : send('Fetch.failRequest', { requestId, errorReason: 'AccessDenied' }, sid)),
        () => quiet(send('Fetch.failRequest', { requestId, errorReason: 'AccessDenied' }, sid)),
      );
    } else if (msg.method === 'Target.attachedToTarget') {
      // iframe in another process, worker or service worker: filter it too before it runs.
      // If it can't be instrumented it stays paused (fail closed).
      const child: string = msg.params.sessionId;
      const type: string = msg.params.targetInfo?.type || '';
      instrument(child, type === 'iframe')
        .then(() => send('Runtime.runIfWaitingForDebugger', {}, child))
        .catch(() => {});
    } else {
      for (const h of pageEvents) h(msg);
    }
  });

  try {
    const { targetId } = await onFail(send('Target.createTarget', { url: 'about:blank' }));
    const { sessionId } = await onFail(send('Target.attachToTarget', { targetId, flatten: true }));
    await onFail(instrument(sessionId, true));
    await onFail(send('Page.enable', {}, sessionId));

    const loaded = new Promise<void>((resolve) => {
      pageEvents.push((m) => { if (m.sessionId === sessionId && m.method === 'Page.loadEventFired') resolve(); });
    });
    const nav = await onFail(send('Page.navigate', { url: html !== undefined ? FAKE_URL : url }, sessionId));
    if (nav?.errorText) {
      throw new HttpError(422, `Could not load the page (${String(nav.errorText).replace(/^net::/, '')})`);
    }
    // wait for the load event (max 30 s), then for web fonts and a short settle for late layout
    await onFail(Promise.race([loaded, new Promise<void>((r) => setTimeout(r, 30_000))]));
    await onFail(Promise.race([
      send('Runtime.evaluate', { expression: 'document.fonts ? document.fonts.ready.then(() => true) : true', awaitPromise: true }, sessionId),
      new Promise((r) => setTimeout(r, 5000)),
    ]));
    await new Promise((r) => setTimeout(r, 600));

    const size = PAPER[paper];
    const pdf = await onFail(send('Page.printToPDF', {
      printBackground: true, landscape, displayHeaderFooter: false, preferCSSPageSize: false,
      paperWidth: size.w, paperHeight: size.h,
      marginTop: 0.4, marginBottom: 0.4, marginLeft: 0.4, marginRight: 0.4,
    }, sessionId));
    if (!pdf?.data) throw new HttpError(500, 'Chromium returned an empty PDF');
    await fsp.writeFile(out, Buffer.from(pdf.data, 'base64'));
    quiet(send('Browser.close'));
  } finally {
    clearTimeout(timer);
    failWaiters = [];
    // Make sure Chromium is gone before the caller deletes its profile dir.
    if (p.exitCode === null && p.signalCode === null) {
      await waitExit(failed ? 0 : 2000);
      killTree(p.pid);
      await waitExit(3000);
    }
  }
}

// ---------------------------------------------------------------- responses

export function pdfErrorJson(e: unknown, tag: string) {
  if (e instanceof HttpError) {
    if (e.status >= 500) console.error(`[pdf] ${tag}: ${e.message}`);
    return NextResponse.json({ error: e.message }, { status: e.status });
  }
  const msg = e instanceof Error ? e.message : String(e);
  console.error(`[pdf] ${tag}: ${msg}`);
  return NextResponse.json({ error: msg || 'Something went wrong' }, { status: 500 });
}
