// Shared browser-side PDF helpers (pdf.js loading, page rendering, text positions,
// page-range parsing, coordinate mapping for pdf-lib, tiny ZIP writer).
// Everything here runs in the browser; the pure helpers also run in node for tests.

import { useEffect, useState, type RefObject } from 'react';
import { PDFDocument, degrees, type PDFPage } from 'pdf-lib';
import type { PDFDocumentProxy, PDFPageProxy, PageViewport } from 'pdfjs-dist';

/* ───────────────────────────── pdf.js loading ───────────────────────────── */

type PdfJs = typeof import('pdfjs-dist');
let pdfjsPromise: Promise<PdfJs> | null = null;

/** Lazily import pdf.js and point it at the matching worker on unpkg (same approach as the other PDF tools). */
export function getPdfjs(): Promise<PdfJs> {
  if (!pdfjsPromise) {
    pdfjsPromise = import('pdfjs-dist').then((m) => {
      m.GlobalWorkerOptions.workerSrc = `https://unpkg.com/pdfjs-dist@${m.version}/build/pdf.worker.min.mjs`;
      return m;
    });
  }
  return pdfjsPromise;
}

/** Turn pdf.js / pdf-lib errors into something a person can act on. */
export function friendlyPdfError(e: unknown): string {
  const err = e as { name?: string; message?: string } | undefined;
  const name = err?.name || '';
  const msg = String(err?.message || e || '');
  if (name === 'PasswordException' || /password/i.test(msg)) {
    return 'This PDF is password-protected. Open it with the password and save an unlocked copy, then try again.';
  }
  if (/encrypt/i.test(msg)) {
    return 'This PDF is encrypted (protected), so it can’t be changed here. Save an unlocked copy first, then try again.';
  }
  if (name === 'InvalidPDFException' || /Invalid PDF|No PDF header|Failed to parse|not a PDF|Expected instance of PDF/i.test(msg)) {
    return 'This file doesn’t look like a valid PDF — it may be damaged or not really a PDF.';
  }
  return msg || 'Something went wrong while reading this PDF.';
}

export const isPdfFile = (f: File) => f.type === 'application/pdf' || /\.pdf$/i.test(f.name);
export const baseName = (name: string) => name.replace(/\.[^.]+$/, '') || 'document';

export async function readBytes(f: Blob): Promise<Uint8Array> {
  return new Uint8Array(await f.arrayBuffer());
}

/** Open bytes with pdf.js (bytes are copied, because pdf.js transfers the buffer to its worker). */
export async function openPdfjs(bytes: Uint8Array): Promise<PDFDocumentProxy> {
  const pdfjs = await getPdfjs();
  try {
    return await pdfjs.getDocument({ data: bytes.slice(), isEvalSupported: false }).promise;
  } catch (e) {
    throw new Error(friendlyPdfError(e));
  }
}

/**
 * Open bytes with pdf-lib. Encrypted files are loaded with `ignoreEncryption` only to detect them:
 * pdf-lib cannot decrypt, so editing them would produce a broken file. By default they are refused
 * with a friendly message.
 */
export async function openPdfLib(bytes: Uint8Array, opts: { allowEncrypted?: boolean } = {}): Promise<PDFDocument> {
  let doc: PDFDocument;
  try {
    doc = await PDFDocument.load(bytes, { ignoreEncryption: true, updateMetadata: false });
  } catch (e) {
    throw new Error(friendlyPdfError(e));
  }
  if (doc.isEncrypted && !opts.allowEncrypted) {
    throw new Error('This PDF is encrypted (protected), so it can’t be changed here. Save an unlocked copy first, then try again.');
  }
  return doc;
}

export interface PageInfo { w: number; h: number; rotation: number }
export interface LoadedPdf { name: string; bytes: Uint8Array; doc: PDFDocumentProxy; pages: PageInfo[] }

/** Read a File, open it with pdf.js and collect each page's displayed size (points, rotation applied). */
export async function loadPdfFile(file: File): Promise<LoadedPdf> {
  const bytes = await readBytes(file);
  const doc = await openPdfjs(bytes);
  const pages: PageInfo[] = [];
  for (let i = 1; i <= doc.numPages; i++) {
    const p = await doc.getPage(i);
    const vp = p.getViewport({ scale: 1 });
    pages.push({ w: vp.width, h: vp.height, rotation: vp.rotation });
  }
  return { name: file.name, bytes, doc, pages };
}

/* ───────────────────────────── rendering ───────────────────────────── */

export const MAX_CANVAS_PIXELS = 24_000_000;

/** Render a page to a canvas at `scale` (1 = 72 dpi). Scale is reduced if the canvas would be too big. */
export async function renderPage(
  page: PDFPageProxy,
  scale: number,
  canvas: HTMLCanvasElement = document.createElement('canvas'),
  maxPixels = MAX_CANVAS_PIXELS,
): Promise<HTMLCanvasElement> {
  let vp = page.getViewport({ scale });
  if (vp.width * vp.height > maxPixels) {
    vp = page.getViewport({ scale: scale * Math.sqrt(maxPixels / (vp.width * vp.height)) });
  }
  canvas.width = Math.max(1, Math.floor(vp.width));
  canvas.height = Math.max(1, Math.floor(vp.height));
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  await page.render({ canvasContext: ctx, viewport: vp }).promise;
  return canvas;
}

/** Render page `pageNum` (1-based) to a JPEG data URL `width` CSS pixels wide. */
export async function renderThumb(doc: PDFDocumentProxy, pageNum: number, width = 160, quality = 0.75): Promise<string> {
  const page = await doc.getPage(pageNum);
  const base = page.getViewport({ scale: 1 });
  const c = await renderPage(page, width / base.width);
  const url = c.toDataURL('image/jpeg', quality);
  c.width = c.height = 0;
  return url;
}

/** React hook: rendered image (data URL) of one page, sized for `cssWidth` and the screen's pixel ratio. */
export function usePageImage(doc: PDFDocumentProxy | null, pageNum: number, cssWidth: number): string {
  const [url, setUrl] = useState('');
  useEffect(() => {
    let dead = false;
    if (!doc || cssWidth <= 0 || pageNum < 1 || pageNum > doc.numPages) { setUrl(''); return; }
    const dpr = typeof window !== 'undefined' ? Math.min(2, window.devicePixelRatio || 1) : 1;
    // round width so tiny resizes don't re-render
    const w = Math.ceil((cssWidth * dpr) / 100) * 100;
    renderThumb(doc, pageNum, w, 0.85).then((u) => { if (!dead) setUrl(u); }).catch(() => { if (!dead) setUrl(''); });
    return () => { dead = true; };
  }, [doc, pageNum, cssWidth]);
  return url;
}

/** React hook: current width of an element (updates on resize). */
export function useElementWidth(ref: RefObject<HTMLElement | null>): number {
  const [w, setW] = useState(0);
  // runs after every render on purpose: the element may mount later (e.g. once a file is loaded)
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    setW(el.clientWidth);
    if (typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(() => setW(el.clientWidth));
    ro.observe(el);
    return () => ro.disconnect();
  });
  return w;
}

export function canvasToBlob(c: HTMLCanvasElement, type = 'image/jpeg', quality = 0.85): Promise<Blob> {
  return new Promise((res, rej) => c.toBlob((b) => (b ? res(b) : rej(new Error('Could not encode image'))), type, quality));
}

export async function canvasToBytes(c: HTMLCanvasElement, type = 'image/jpeg', quality = 0.85): Promise<Uint8Array> {
  return readBytes(await canvasToBlob(c, type, quality));
}

export function dataUrlToBytes(url: string): Uint8Array {
  const b64 = url.slice(url.indexOf(',') + 1);
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

export function pdfBlob(bytes: Uint8Array): Blob {
  return new Blob([bytes as BlobPart], { type: 'application/pdf' });
}

export function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((res, rej) => {
    const img = new Image();
    img.onload = () => res(img);
    img.onerror = () => rej(new Error('Could not read this image (unsupported format?)'));
    img.src = src;
  });
}

export function hexToRgb01(hex: string): { r: number; g: number; b: number } {
  const h = hex.replace('#', '');
  const full = h.length === 3 ? h.split('').map((c) => c + c).join('') : h;
  const n = parseInt(full, 16) || 0;
  return { r: ((n >> 16) & 255) / 255, g: ((n >> 8) & 255) / 255, b: (n & 255) / 255 };
}

/* ───────────────────────────── page ranges ───────────────────────────── */

/**
 * Parse "1-3, 5, 8-10, 12-" into groups of 1-based page numbers. Empty input → null.
 * Throws an Error with a readable message on bad input.
 */
export function parseRangeGroups(input: string, total: number): number[][] | null {
  const s = input.trim();
  if (!s) return null;
  const groups: number[][] = [];
  for (const raw of s.split(/[,;]+/)) {
    const part = raw.trim().toLowerCase();
    if (!part) continue;
    const m = part.match(/^(\d+|end|last)?\s*(?:-|–|to)\s*(\d+|end|last)?$/);
    const num = (t: string | undefined, dflt: number) => (!t ? dflt : t === 'end' || t === 'last' ? total : parseInt(t, 10));
    let a: number, b: number;
    if (m && (m[1] || m[2])) { a = num(m[1], 1); b = num(m[2], total); }
    else if (/^\d+$/.test(part)) { a = b = parseInt(part, 10); }
    else if (part === 'end' || part === 'last') { a = b = total; }
    else throw new Error(`“${raw.trim()}” isn’t a page or range (use e.g. 1-3, 5, 8-10)`);
    if (a < 1 || b < 1 || a > total || b > total) throw new Error(`“${raw.trim()}” is outside 1–${total}`);
    const g: number[] = [];
    if (a <= b) for (let i = a; i <= b; i++) g.push(i);
    else for (let i = a; i >= b; i--) g.push(i);
    groups.push(g);
  }
  return groups.length ? groups : null;
}

/** Sorted unique set of pages from a range string; empty input → all pages. */
export function parsePageSet(input: string, total: number): number[] {
  const groups = parseRangeGroups(input, total);
  if (!groups) return Array.from({ length: total }, (_, i) => i + 1);
  const seen: Record<number, true> = {};
  const out: number[] = [];
  groups.forEach((g) => g.forEach((p) => { if (!seen[p]) { seen[p] = true; out.push(p); } }));
  return out.sort((x, y) => x - y);
}

/** Split 1..total into chunks of n pages. */
export function chunkPages(total: number, n: number): number[][] {
  const size = Math.max(1, Math.floor(n));
  const out: number[][] = [];
  for (let i = 1; i <= total; i += size) {
    const g: number[] = [];
    for (let j = i; j < i + size && j <= total; j++) g.push(j);
    out.push(g);
  }
  return out;
}

/* ─────────────────── display ↔ pdf-lib coordinate mapping ─────────────────── */

/**
 * "Display" coordinates = how the page looks on screen: origin top-left, y down, in points,
 * with the page's /Rotate applied (the same space as a pdf.js viewport at scale 1).
 * These helpers turn display positions into pdf-lib drawing parameters for any page rotation.
 */
export function pageDisplaySize(page: PDFPage): { w: number; h: number; rot: number } {
  const box = page.getCropBox();
  const rot = (((page.getRotation().angle % 360) + 360) % 360);
  return rot === 90 || rot === 270 ? { w: box.height, h: box.width, rot } : { w: box.width, h: box.height, rot };
}

/** Map a display point (x right, y down from the top-left) to pdf-lib user space. */
export function displayToUser(page: PDFPage, x: number, y: number): { x: number; y: number } {
  const box = page.getCropBox();
  const { h, rot } = pageDisplaySize(page);
  const dy = h - y; // y measured up from the displayed bottom edge
  switch (rot) {
    case 90: return { x: box.x + box.width - dy, y: box.y + x };
    case 180: return { x: box.x + box.width - x, y: box.y + box.height - dy };
    case 270: return { x: box.x + dy, y: box.y + box.height - x };
    default: return { x: box.x + x, y: box.y + dy };
  }
}

/**
 * pdf-lib params to draw an upright rectangle/image whose displayed box is (x, y, w, h) (top-left origin),
 * optionally rotated by `angle` degrees counter-clockwise (as seen) around its centre.
 */
export function placeBox(page: PDFPage, x: number, y: number, w: number, h: number, angle = 0) {
  const { rot } = pageDisplaySize(page);
  const rad = (angle * Math.PI) / 180;
  // bottom-left corner of the box, rotated around the centre (display y-down: CCW visually = negative y)
  const cx = x + w / 2, cy = y + h / 2;
  const ox = -w / 2, oy = h / 2; // bottom-left relative to centre, y down
  const bx = cx + ox * Math.cos(rad) + oy * Math.sin(rad);
  const by = cy - ox * Math.sin(rad) + oy * Math.cos(rad);
  const p = displayToUser(page, bx, by);
  return { x: p.x, y: p.y, width: w, height: h, rotate: degrees(angle + rot) };
}

/** pdf-lib params for text whose baseline starts at display point (x, y). */
export function placeText(page: PDFPage, x: number, y: number) {
  const { rot } = pageDisplaySize(page);
  const p = displayToUser(page, x, y);
  return { x: p.x, y: p.y, rotate: degrees(rot) };
}

/* ───────────────────────────── text positions ───────────────────────────── */

export interface TextBox {
  str: string;
  /** display box in points (scale 1, top-left origin) */
  x: number; y: number; w: number; h: number;
  /** baseline y and font size in points */
  base: number; size: number;
  fontName: string;
  hasEOL: boolean;
  /** true when the text runs left-to-right horizontally */
  horizontal: boolean;
}

type RawItem = { str: string; transform: number[]; width: number; height: number; fontName: string; hasEOL: boolean };

/** Convert pdf.js text items into display-space boxes using a scale-1 viewport transform. */
export function itemsToBoxes(items: RawItem[], vpTransform: number[]): TextBox[] {
  const out: TextBox[] = [];
  for (const it of items) {
    if (typeof it.str !== 'string') continue;
    const m = it.transform;
    const t = vpTransform;
    // tx = t × m
    const a = t[0] * m[0] + t[2] * m[1];
    const b = t[1] * m[0] + t[3] * m[1];
    const c = t[0] * m[2] + t[2] * m[3];
    const d = t[1] * m[2] + t[3] * m[3];
    const e = t[0] * m[4] + t[2] * m[5] + t[4];
    const f = t[1] * m[4] + t[3] * m[5] + t[5];
    const size = Math.hypot(c, d) || Math.hypot(a, b) || 1;
    const blen = Math.hypot(a, b) || 1;
    const ux = a / blen, uy = b / blen; // baseline direction
    const vx = c / size, vy = d / size; // "up" direction (device space)
    const width = it.width * Math.hypot(t[0], t[1]);
    const asc = size * 0.88, desc = size * 0.24;
    const pts = [
      [e - vx * desc, f - vy * desc],
      [e + ux * width - vx * desc, f + uy * width - vy * desc],
      [e + vx * asc, f + vy * asc],
      [e + ux * width + vx * asc, f + uy * width + vy * asc],
    ];
    const xs = pts.map((p) => p[0]), ys = pts.map((p) => p[1]);
    const x0 = Math.min.apply(null, xs), x1 = Math.max.apply(null, xs);
    const y0 = Math.min.apply(null, ys), y1 = Math.max.apply(null, ys);
    out.push({
      str: it.str, x: x0, y: y0, w: x1 - x0, h: y1 - y0, base: f, size,
      fontName: it.fontName, hasEOL: !!it.hasEOL, horizontal: Math.abs(uy) < 0.05 && ux > 0,
    });
  }
  return out;
}

/** Text boxes for one page (display space, points). */
export async function getTextBoxes(page: PDFPageProxy, viewport?: PageViewport): Promise<TextBox[]> {
  const vp = viewport ?? page.getViewport({ scale: 1 });
  const tc = await page.getTextContent();
  const items = tc.items.filter((i) => 'str' in i) as unknown as RawItem[];
  const boxes = itemsToBoxes(items, vp.transform as number[]);
  return boxes;
}

export interface TextLine { y: number; base: number; size: number; x0: number; x1: number; items: TextBox[]; text: string }

/** Group text boxes into visual lines (top to bottom), items in each line sorted left to right. */
export function groupIntoLines(boxes: TextBox[]): TextLine[] {
  const items = boxes.filter((b) => b.str.trim() !== '' || b.w > 0).filter((b) => b.str !== '');
  const sorted = items.slice().sort((p, q) => p.base - q.base || p.x - q.x);
  const lines: TextLine[] = [];
  for (const it of sorted) {
    const tol = Math.max(2, it.size * 0.45);
    let line: TextLine | undefined;
    for (let i = lines.length - 1; i >= 0 && i >= lines.length - 4; i--) {
      if (Math.abs(lines[i].base - it.base) <= tol) { line = lines[i]; break; }
    }
    if (!line) {
      line = { y: it.y, base: it.base, size: it.size, x0: it.x, x1: it.x + it.w, items: [], text: '' };
      lines.push(line);
    }
    line.items.push(it);
    line.y = Math.min(line.y, it.y);
    line.x0 = Math.min(line.x0, it.x);
    line.x1 = Math.max(line.x1, it.x + it.w);
    if (it.str.trim()) line.size = Math.max(line.size, it.size);
  }
  for (const l of lines) {
    l.items.sort((p, q) => p.x - q.x);
    l.text = joinLineItems(l.items);
  }
  return lines.sort((p, q) => p.base - q.base);
}

/** Join items of one line, inserting spaces where there is a visible gap. */
export function joinLineItems(items: TextBox[]): string {
  let s = '';
  let prevEnd = -Infinity;
  for (const it of items) {
    if (s && !/\s$/.test(s) && !/^\s/.test(it.str) && it.x - prevEnd > it.size * 0.18) s += ' ';
    s += it.str;
    prevEnd = Math.max(prevEnd, it.x + it.w);
  }
  return s.replace(/\s+/g, ' ').trim();
}

/** Plain text of a page, one line per visual line. */
export function linesToText(lines: TextLine[]): string {
  return lines.map((l) => l.text).filter(Boolean).join('\n');
}

/* ───────────────────────────── PDF → Markdown ───────────────────────────── */

const BULLET_RE = /^([•●▪■◦○◆◇►▶‣⁃∙·*–—-])\s*/;
const NUM_RE = /^(\(?\d{1,3}[.)]|\(?[a-z][.)])\s+/i;

/** Most common font size, weighted by characters. */
export function bodyFontSize(lines: TextLine[]): number {
  const w: Record<string, number> = {};
  lines.forEach((l) => l.items.forEach((it) => {
    const k = (Math.round(it.size * 2) / 2).toFixed(1);
    w[k] = (w[k] || 0) + it.str.trim().length;
  }));
  let best = 0, bestN = -1;
  Object.keys(w).forEach((k) => { if (w[k] > bestN) { bestN = w[k]; best = parseFloat(k); } });
  return best || 11;
}

/** Split a line into cells where there is a wide gap (used to spot table rows). */
function lineCells(l: TextLine): number {
  let n = 0, prevEnd = -Infinity;
  for (const it of l.items) {
    if (!it.str.trim()) continue;
    if (it.x - prevEnd > Math.max(8, it.size * 1.5)) n++;
    prevEnd = Math.max(prevEnd, it.x + it.w);
  }
  return n;
}

function mdTable(lines: TextLine[]): string[] {
  const grid = detectTable(lines);
  if (!grid.length) return [];
  const esc = (v: string) => v.replace(/\|/g, '\\|');
  const out = ['| ' + grid[0].map(esc).join(' | ') + ' |', '|' + grid[0].map(() => ' --- ').join('|') + '|'];
  grid.slice(1).forEach((r) => out.push('| ' + r.map(esc).join(' | ') + ' |'));
  return out;
}

export function buildMarkdown(pages: TextLine[][], opts: { pageBreaks: boolean; headings?: boolean; tables?: boolean } = { pageBreaks: false }): string {
  const all: TextLine[] = [];
  pages.forEach((p) => p.forEach((l) => all.push(l)));
  const body = bodyFontSize(all);
  const out: string[] = [];
  const blank = () => { if (out.length && out[out.length - 1] !== '') out.push(''); };
  pages.forEach((lines, pi) => {
    if (opts.pageBreaks && pages.length > 1) {
      if (pi > 0) { blank(); out.push('---', ''); }
      out.push(`<!-- Page ${pi + 1} -->`, '');
    }
    let para = '';
    let prev: TextLine | null = null;
    const flush = () => { if (para.trim()) { blank(); out.push(para.trim(), ''); } para = ''; };
    const cells = lines.map(lineCells);
    for (let li = 0; li < lines.length; li++) {
      const l = lines[li];
      const text = l.text.trim();
      if (!text) continue;
      // table: 2+ consecutive lines with 2+ wide-gap cells
      if (opts.tables !== false && cells[li] >= 2) {
        let end = li;
        while (end + 1 < lines.length && cells[end + 1] >= 2) end++;
        if (end > li) {
          flush(); blank();
          mdTable(lines.slice(li, end + 1)).forEach((r) => out.push(r));
          out.push('');
          prev = lines[end];
          li = end;
          continue;
        }
      }
      const ratio = l.size / body;
      const level = opts.headings === false ? 0 : ratio >= 1.6 ? 1 : ratio >= 1.3 ? 2 : ratio >= 1.12 ? 3 : 0;
      const gap = prev ? l.y - (prev.y + prev.size * 1.25) : 0;
      if (level && text.length <= 140) {
        const lastIdx = out.length - 2;
        // merge a heading that wraps onto two lines
        if (!para && prev && prev.size === l.size && gap < l.size * 0.8 && lastIdx >= 0 && out[lastIdx].startsWith('#'.repeat(level) + ' ')) {
          out[lastIdx] += ' ' + text;
        } else {
          flush(); blank();
          out.push('#'.repeat(level) + ' ' + text, '');
        }
        prev = l;
        continue;
      }
      const bm = text.match(BULLET_RE);
      const nm = text.match(NUM_RE);
      const lastOut = out[out.length - 1] || '';
      if ((bm && text.length > bm[0].length) || nm) {
        flush();
        if (lastOut === '' && out.length >= 2 && !/^(- |\d+\. )/.test(out[out.length - 2])) { /* new list after a blank line */ }
        else if (lastOut !== '' && !/^(- |\d+\. )/.test(lastOut)) out.push('');
        if (bm && text.length > bm[0].length) out.push('- ' + text.slice(bm[0].length));
        else if (nm) {
          const num = nm[1].replace(/[()]/g, '').replace(/[.)]$/, '');
          out.push(/^\d+$/.test(num) ? `${num}. ${text.slice(nm[0].length)}` : `- ${nm[1]} ${text.slice(nm[0].length)}`);
        }
        prev = l;
        continue;
      }
      // continuation of a list item: indented, small gap, previous output is a list line
      if (!para && prev && gap < l.size * 0.6 && /^(- |\d+\. )/.test(lastOut) && l.x0 > prev.x0 + 2) {
        out[out.length - 1] = joinWrapped(lastOut, text);
        prev = l;
        continue;
      }
      if (prev && para && (gap > l.size * 0.65 || Math.abs(l.size - prev.size) > 1)) flush();
      para = para ? joinWrapped(para, text) : text;
      prev = l;
    }
    flush();
  });
  return out.join('\n').replace(/\n{3,}/g, '\n\n').trim() + '\n';
}

function joinWrapped(a: string, b: string): string {
  if (/[A-Za-z]-$/.test(a) && /^[a-z]/.test(b)) return a.slice(0, -1) + b; // de-hyphenate
  return a + ' ' + b;
}

/* ───────────────────────────── PDF → table ───────────────────────────── */

interface Cell { text: string; x0: number; x1: number }

/** Detect a simple table grid on a page from text positions (rows by y, columns by x gaps). */
export function detectTable(lines: TextLine[]): string[][] {
  if (!lines.length) return [];
  // 1. merge items into cells where the gap is word-sized
  const rows: Cell[][] = lines.map((l) => {
    const cells: Cell[] = [];
    for (const it of l.items) {
      if (!it.str.trim()) continue;
      const last = cells[cells.length - 1];
      const gap = last ? it.x - last.x1 : Infinity;
      if (last && gap < Math.max(3, it.size * 0.9)) {
        last.text = (last.text + (gap > it.size * 0.15 && !/\s$/.test(last.text) ? ' ' : '') + it.str).replace(/\s+/g, ' ');
        last.x1 = Math.max(last.x1, it.x + it.w);
      } else cells.push({ text: it.str.trim(), x0: it.x, x1: it.x + it.w });
    }
    cells.forEach((c) => (c.text = c.text.trim()));
    return cells;
  }).filter((r) => r.length);

  // 2. column spans from rows that have 2+ cells
  const multi = rows.filter((r) => r.length >= 2);
  const source = multi.length ? multi : rows;
  const iv = source.reduce<Cell[]>((acc, r) => acc.concat(r), []).map((c) => [c.x0, c.x1]).sort((p, q) => p[0] - q[0]);
  const spans: number[][] = [];
  for (const [a, b] of iv) {
    const last = spans[spans.length - 1];
    if (last && a <= last[1] + 1.5) last[1] = Math.max(last[1], b);
    else spans.push([a, b]);
  }
  if (!spans.length) return [];

  // 3. assign cells to columns by best overlap, then nearest span
  const colOf = (c: Cell) => {
    let best = -1, bestOv = 0;
    spans.forEach(([a, b], i) => {
      const ov = Math.min(b, c.x1) - Math.max(a, c.x0);
      if (ov > bestOv) { bestOv = ov; best = i; }
    });
    if (best >= 0) return best;
    let nd = Infinity;
    spans.forEach(([a, b], i) => {
      const d = Math.min(Math.abs(c.x0 - a), Math.abs(c.x0 - b));
      if (d < nd) { nd = d; best = i; }
    });
    return best;
  };
  return rows.map((r) => {
    const row: string[] = spans.map(() => '');
    r.forEach((c) => {
      const i = colOf(c);
      row[i] = row[i] ? row[i] + ' ' + c.text : c.text;
    });
    return row;
  });
}

export function toCsv(rows: string[][]): string {
  return rows.map((r) => r.map((v) => (/[",\n\r]/.test(v) || /^\s|\s$/.test(v) ? `"${v.replace(/"/g, '""')}"` : v)).join(',')).join('\r\n');
}

/** "1,234.50" → 1234.5, "(12)" → -12, "45%" → 0.45; anything else → null. */
export function parseNumberCell(v: string): number | null {
  const s = v.trim();
  if (!s || s.length > 24) return null;
  let m = s.match(/^\(?(-|−)?[$€£₹]?\s?(\d{1,3}(,\d{3})+|\d+)(\.\d+)?\)?$/);
  if (m) {
    const neg = (s.startsWith('(') && s.endsWith(')')) || !!m[1];
    const n = parseFloat((m[2] + (m[4] || '')).replace(/,/g, ''));
    return neg ? -n : n;
  }
  m = s.match(/^(-|−)?(\d+(\.\d+)?)\s?%$/);
  if (m) return (m[1] ? -1 : 1) * parseFloat(m[2]) / 100;
  return null;
}

/* ───────────────────────────── tiny ZIP (store) ───────────────────────────── */

let CRC: Uint32Array | null = null;
function crc32(d: Uint8Array) {
  if (!CRC) {
    CRC = new Uint32Array(256);
    for (let n = 0; n < 256; n++) {
      let c = n;
      for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
      CRC[n] = c >>> 0;
    }
  }
  let c = 0xffffffff;
  for (let i = 0; i < d.length; i++) c = CRC[(c ^ d[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

/** Store-only ZIP (PDFs are already compressed). */
export function makeZip(files: { name: string; data: Uint8Array }[]): Blob {
  const enc = new TextEncoder();
  const parts: Uint8Array[] = [];
  const central: Uint8Array[] = [];
  let offset = 0;
  for (const f of files) {
    const name = enc.encode(f.name);
    const crc = crc32(f.data);
    const local = new Uint8Array(30 + name.length);
    const lv = new DataView(local.buffer);
    lv.setUint32(0, 0x04034b50, true); lv.setUint16(4, 20, true); lv.setUint16(6, 0x0800, true);
    lv.setUint16(8, 0, true); lv.setUint16(10, 0, true); lv.setUint16(12, 0x21, true);
    lv.setUint32(14, crc, true); lv.setUint32(18, f.data.length, true); lv.setUint32(22, f.data.length, true);
    lv.setUint16(26, name.length, true); lv.setUint16(28, 0, true);
    local.set(name, 30);
    const cen = new Uint8Array(46 + name.length);
    const cv = new DataView(cen.buffer);
    cv.setUint32(0, 0x02014b50, true); cv.setUint16(4, 20, true); cv.setUint16(6, 20, true); cv.setUint16(8, 0x0800, true);
    cv.setUint16(10, 0, true); cv.setUint16(12, 0, true); cv.setUint16(14, 0x21, true);
    cv.setUint32(16, crc, true); cv.setUint32(20, f.data.length, true); cv.setUint32(24, f.data.length, true);
    cv.setUint16(28, name.length, true); cv.setUint32(42, offset, true);
    cen.set(name, 46);
    parts.push(local, f.data);
    central.push(cen);
    offset += local.length + f.data.length;
  }
  const cenSize = central.reduce((s, c) => s + c.length, 0);
  const end = new Uint8Array(22);
  const ev = new DataView(end.buffer);
  ev.setUint32(0, 0x06054b50, true); ev.setUint16(8, files.length, true); ev.setUint16(10, files.length, true);
  ev.setUint32(12, cenSize, true); ev.setUint32(16, offset, true);
  return new Blob([...parts, ...central, end] as BlobPart[], { type: 'application/zip' });
}

/** Trigger several downloads, spaced out so browsers don't drop them. */
export function downloadMany(files: { blob: Blob; name: string }[], gapMs = 350) {
  files.forEach((f, i) => {
    setTimeout(() => {
      const url = URL.createObjectURL(f.blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = f.name;
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 5000);
    }, i * gapMs);
  });
}
