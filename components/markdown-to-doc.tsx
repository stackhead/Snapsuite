'use client';

import { useDeferredValue, useMemo, useState } from 'react';
import { marked, type Token, type Tokens, type MarkedToken } from 'marked';
import {
  Document, Packer, Paragraph, TextRun, ExternalHyperlink, HeadingLevel, Table, TableRow, TableCell,
  WidthType, BorderStyle, ShadingType, AlignmentType, LevelFormat,
  type ParagraphChild, type IParagraphOptions, type ILevelsOptions,
} from 'docx';
import { FileType2, FileDown, FileCode2, Upload } from 'lucide-react';
import { toast } from 'sonner';
import { ToolHeader, ActionButton, Chips, inputCls, downloadBlob } from './tool-ui';

const ACCENT = '#2563eb';

const SAMPLE = `# Project update

Write **Markdown** on the left and export it as a *Word* document or a web page.

## What’s done
- Fixed the ~~old~~ login bug
- Added [the new dashboard](https://example.com)
- Wrote \`setup.md\`

## Next steps
1. Review the design
2. Ship to users
   - Android first
   - iOS next

> Tip: tables work too.

| Task | Owner | Due |
|------|-------|----:|
| Design | Sara | Mon |
| Build | Ali | Fri |

\`\`\`
npm run build
\`\`\`
`;

// ---------- HTML ----------

const BLOCKED_TAGS = 'svg,math,script,style,iframe,frame,frameset,object,embed,link,meta,base,form,textarea,select,button,template,noscript,applet,portal';
const URL_ATTRS = ['href', 'src', 'xlink:href', 'action', 'formaction', 'poster', 'background', 'cite', 'data'];

function badUrl(v: string, allowDataImage: boolean) {
  const s = v.replace(/[\u0000- \u007f-\u009f]+/g, '').toLowerCase();
  if (allowDataImage && /^data:image\/(png|jpe?g|gif|webp|avif|bmp);/.test(s)) return false;
  return /^(javascript|vbscript|data|file):/.test(s);
}

/** Strip scripts, styles, event handlers and dangerous URLs from marked's HTML. */
function sanitize(html: string): string {
  if (typeof window === 'undefined') return '';
  const doc = new DOMParser().parseFromString(`<body>${html}</body>`, 'text/html');
  doc.body.querySelectorAll(BLOCKED_TAGS).forEach((el) => el.remove());
  doc.body.querySelectorAll('*').forEach((el) => {
    Array.from(el.attributes).forEach((a) => {
      const n = a.name.toLowerCase();
      if (n.startsWith('on') || n === 'style' || n === 'srcdoc' || n === 'srcset') el.removeAttribute(a.name);
      else if (URL_ATTRS.includes(n) && badUrl(a.value, n === 'src' && el.tagName === 'IMG')) el.removeAttribute(a.name);
    });
    if (el.tagName === 'INPUT' && (el as HTMLInputElement).type !== 'checkbox') el.remove();
    if (el.tagName === 'A') { el.setAttribute('rel', 'noopener noreferrer'); el.setAttribute('target', '_blank'); }
  });
  return doc.body.innerHTML;
}

const DOC_CSS = `
*{box-sizing:border-box}
body{font-family:-apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,Helvetica,Arial,sans-serif;line-height:1.6;color:#1f2937;background:#fff;max-width:760px;margin:0 auto;padding:24px 20px;font-size:16px;word-wrap:break-word}
h1,h2,h3,h4,h5,h6{line-height:1.25;margin:1.4em 0 .5em;color:#111827}
h1{font-size:2em;border-bottom:1px solid #e5e7eb;padding-bottom:.3em;margin-top:0}
h2{font-size:1.5em;border-bottom:1px solid #e5e7eb;padding-bottom:.25em}
a{color:#2563eb}
code{font-family:ui-monospace,SFMono-Regular,Consolas,monospace;background:#f3f4f6;padding:.15em .35em;border-radius:4px;font-size:.9em}
pre{background:#f3f4f6;padding:12px 14px;border-radius:8px;overflow:auto}
pre code{background:none;padding:0}
blockquote{margin:1em 0;padding:.25em 1em;border-left:4px solid #d1d5db;color:#4b5563}
table{border-collapse:collapse;width:100%;margin:1em 0;display:block;overflow:auto}
th,td{border:1px solid #d1d5db;padding:6px 10px}
th{background:#f3f4f6}
img{max-width:100%}
hr{border:0;border-top:1px solid #e5e7eb;margin:2em 0}
`;

const escapeHtml = (s: string) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]!));

function htmlDoc(body: string, title: string, preview: boolean) {
  const csp = preview
    ? `<meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src * data: blob:; style-src 'unsafe-inline'">`
    : '';
  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8">${csp}
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>${escapeHtml(title)}</title>${preview ? '<base target="_blank">' : ''}
<style>${DOC_CSS}</style></head>
<body>
${body}
</body></html>`;
}

// ---------- DOCX ----------

type Fmt = { bold?: boolean; italics?: boolean; strike?: boolean; code?: boolean; link?: boolean };

let entityEl: HTMLTextAreaElement | null = null;
function decodeEntities(s: string) {
  if (!s.includes('&') || typeof document === 'undefined') return s;
  entityEl = entityEl || document.createElement('textarea');
  return s.replace(/&(#\d+|#x[\da-f]+|[a-z][a-z\d]*);/gi, (m) => { entityEl!.innerHTML = m; return entityEl!.value; });
}

function run(text: string, f: Fmt) {
  return new TextRun({
    text,
    bold: f.bold,
    italics: f.italics,
    strike: f.strike,
    ...(f.code ? { font: 'Consolas', shading: { type: ShadingType.CLEAR, color: 'auto', fill: 'F3F4F6' } } : {}),
    ...(f.link ? { style: 'Hyperlink' } : {}),
  });
}

function inline(tokens: Token[] | undefined, f: Fmt = {}): ParagraphChild[] {
  const out: ParagraphChild[] = [];
  for (const tok of tokens || []) {
    const t = tok as MarkedToken;
    switch (t.type) {
      case 'strong': out.push(...inline(t.tokens, { ...f, bold: true })); break;
      case 'em': out.push(...inline(t.tokens, { ...f, italics: true })); break;
      case 'del': out.push(...inline(t.tokens, { ...f, strike: true })); break;
      case 'codespan': out.push(run(decodeEntities(t.text), { ...f, code: true })); break;
      case 'br': out.push(new TextRun({ text: '', break: 1 })); break;
      case 'checkbox': out.push(run(t.checked ? '☑ ' : '☐ ', f)); break;
      case 'image': out.push(run(`[${t.text || 'image'}]`, { ...f, italics: true })); break;
      case 'escape': out.push(run(t.text, f)); break;
      case 'html':
        if (/^<br\s*\/?>$/i.test(t.text.trim())) out.push(new TextRun({ text: '', break: 1 }));
        break; // other inline HTML tags are dropped
      case 'link': {
        const kids = inline(t.tokens, { ...f, link: true });
        if (/^(https?:|mailto:|tel:)/i.test(t.href)) out.push(new ExternalHyperlink({ link: t.href, children: kids }));
        else out.push(...inline(t.tokens, f));
        break;
      }
      case 'text':
        if (t.tokens && t.tokens.length) out.push(...inline(t.tokens, f));
        else out.push(run(decodeEntities(t.text), f));
        break;
      default:
        if (Array.isArray((t as Tokens.Generic).tokens)) out.push(...inline((t as Tokens.Generic).tokens, f));
        else if (typeof (t as Tokens.Generic).text === 'string') out.push(run(decodeEntities((t as Tokens.Generic).text), f));
    }
  }
  return out;
}

const HEADINGS = [HeadingLevel.HEADING_1, HeadingLevel.HEADING_2, HeadingLevel.HEADING_3, HeadingLevel.HEADING_4, HeadingLevel.HEADING_5, HeadingLevel.HEADING_6];
const ALIGN = { left: AlignmentType.LEFT, center: AlignmentType.CENTER, right: AlignmentType.RIGHT } as const;
const FORMATS = [LevelFormat.DECIMAL, LevelFormat.LOWER_LETTER, LevelFormat.LOWER_ROMAN];

function orderedLevels(start: number): ILevelsOptions[] {
  return Array.from({ length: 9 }, (_, l) => ({
    level: l,
    format: FORMATS[l % 3],
    text: `%${l + 1}.`,
    start,
    alignment: AlignmentType.START,
    style: { paragraph: { indent: { left: 720 * (l + 1), hanging: 360 } } },
  }));
}

type Block = Paragraph | Table;
type Ctx = { quote: number; numbering: { reference: string; levels: ILevelsOptions[] }[] };

const quoteProps = (ctx: Ctx): Partial<IParagraphOptions> => ctx.quote
  ? { indent: { left: 480 * ctx.quote }, border: { left: { style: BorderStyle.SINGLE, size: 12, color: 'D1D5DB', space: 10 } } }
  : {};

function listBlocks(list: Tokens.List, level: number, ctx: Ctx): Block[] {
  const out: Block[] = [];
  let ref = '';
  if (list.ordered) {
    ref = `ol-${ctx.numbering.length + 1}`;
    ctx.numbering.push({ reference: ref, levels: orderedLevels(typeof list.start === 'number' ? list.start : 1) });
  }
  const lvl = Math.min(level, 8);
  for (const item of list.items) {
    let first = true;
    let pending: ParagraphChild[] = [];
    const flush = () => {
      if (!pending.length && !first) return;
      out.push(new Paragraph({
        children: pending,
        spacing: { after: list.loose ? 120 : 40 },
        ...(first
          ? (list.ordered ? { numbering: { reference: ref, level: lvl } } : { bullet: { level: lvl } })
          : { indent: { left: 720 * (lvl + 1) } }),
      }));
      pending = [];
      first = false;
    };
    for (const child of item.tokens) {
      if (child.type === 'checkbox') pending.push(...inline([child]));
      else if (child.type === 'text' || child.type === 'paragraph') {
        if (pending.length && !(pending.length === 1 && item.task)) flush();
        pending.push(...inline((child as Tokens.Text).tokens || [child]));
      } else if (child.type === 'list') {
        flush();
        out.push(...listBlocks(child as Tokens.List, level + 1, ctx));
      } else if (child.type !== 'space') {
        flush();
        out.push(...toBlocks([child], ctx));
      }
    }
    if (pending.length || first) flush();
  }
  return out;
}

function tableBlock(t: Tokens.Table): Table {
  const cols = Math.max(1, t.header.length);
  const width = Math.floor(9000 / cols);
  const cell = (c: Tokens.TableCell, i: number, header: boolean) => new TableCell({
    width: { size: width, type: WidthType.DXA },
    margins: { top: 60, bottom: 60, left: 100, right: 100 },
    ...(header ? { shading: { type: ShadingType.CLEAR, color: 'auto', fill: 'F3F4F6' } } : {}),
    children: [new Paragraph({
      children: inline(c.tokens, header ? { bold: true } : {}),
      ...(t.align[i] ? { alignment: ALIGN[t.align[i]!] } : {}),
    })],
  });
  return new Table({
    width: { size: 100, type: WidthType.PERCENTAGE },
    columnWidths: Array.from({ length: cols }, () => width),
    rows: [
      new TableRow({ tableHeader: true, children: t.header.map((c, i) => cell(c, i, true)) }),
      ...t.rows.map((r) => new TableRow({ children: r.map((c, i) => cell(c, i, false)) })),
    ],
  });
}

function toBlocks(tokens: Token[], ctx: Ctx): Block[] {
  const out: Block[] = [];
  for (const tok of tokens) {
    const t = tok as MarkedToken;
    switch (t.type) {
      case 'heading':
        out.push(new Paragraph({ heading: HEADINGS[Math.min(6, t.depth) - 1], children: inline(t.tokens), ...quoteProps(ctx) }));
        break;
      case 'paragraph':
        out.push(new Paragraph({ children: inline(t.tokens), spacing: { after: 160 }, ...quoteProps(ctx) }));
        break;
      case 'text':
        out.push(new Paragraph({ children: inline(t.tokens || [t]), spacing: { after: 160 }, ...quoteProps(ctx) }));
        break;
      case 'list':
        out.push(...listBlocks(t, 0, ctx));
        break;
      case 'blockquote':
        out.push(...toBlocks(t.tokens, { ...ctx, quote: ctx.quote + 1 }));
        break;
      case 'code': {
        const lines = t.text.split('\n');
        out.push(new Paragraph({
          shading: { type: ShadingType.CLEAR, color: 'auto', fill: 'F3F4F6' },
          spacing: { after: 160 },
          ...quoteProps(ctx),
          children: lines.map((l, i) => new TextRun({ text: l, font: 'Consolas', size: 19, ...(i ? { break: 1 } : {}) })),
        }));
        break;
      }
      case 'hr':
        out.push(new Paragraph({ border: { bottom: { style: BorderStyle.SINGLE, size: 6, color: 'D1D5DB', space: 1 } }, spacing: { after: 160 } }));
        break;
      case 'table':
        out.push(tableBlock(t), new Paragraph({ children: [] }));
        break;
      case 'html': {
        const txt = decodeEntities(t.text.replace(/<[^>]*>/g, '')).trim();
        if (txt) out.push(new Paragraph({ children: [new TextRun(txt)], ...quoteProps(ctx) }));
        break;
      }
      default:
        break; // space, def, etc.
    }
  }
  return out;
}

async function buildDocx(md: string, title: string): Promise<Blob> {
  const ctx: Ctx = { quote: 0, numbering: [] };
  const children = toBlocks(marked.lexer(md), ctx);
  const doc = new Document({
    creator: 'Snapsuite',
    title,
    styles: { default: { document: { run: { font: 'Calibri', size: 22 } } } },
    numbering: { config: ctx.numbering },
    sections: [{ children: children.length ? children : [new Paragraph('')] }],
  });
  return Packer.toBlob(doc);
}

// ---------- UI ----------

export function MarkdownToDoc() {
  const [md, setMd] = useState(SAMPLE);
  const [pane, setPane] = useState<'write' | 'preview'>('write');
  const [busy, setBusy] = useState(false);
  const deferred = useDeferredValue(md);

  const title = useMemo(() => {
    const m = md.match(/^#{1,6}\s+(.+?)\s*#*\s*$/m);
    return (m ? m[1].replace(/[*_`~[\]]/g, '') : 'Document').trim().slice(0, 80) || 'Document';
  }, [md]);
  const fileBase = title.replace(/[^\w-]+/g, '-').replace(/^-+|-+$/g, '').toLowerCase() || 'document';

  const bodyHtml = useMemo(() => {
    try { return sanitize(marked.parse(deferred, { async: false, gfm: true })); } catch { return ''; }
  }, [deferred]);
  const previewDoc = useMemo(() => htmlDoc(bodyHtml, title, true), [bodyHtml, title]);

  const exportDocx = async () => {
    setBusy(true);
    try {
      downloadBlob(await buildDocx(md, title), `${fileBase}.docx`);
      toast.success('Word document ready');
    } catch (e: any) {
      console.error(e);
      toast.error(e?.message || 'Could not build the document');
    } finally {
      setBusy(false);
    }
  };

  const exportHtml = () => {
    const body = sanitize(marked.parse(md, { async: false, gfm: true }));
    downloadBlob(new Blob([htmlDoc(body, title, false)], { type: 'text/html;charset=utf-8' }), `${fileBase}.html`);
  };

  const openFile = async (f?: File) => {
    if (!f) return;
    if (f.size > 2 * 1024 * 1024) { toast.error('That file is too big (max 2 MB)'); return; }
    setMd(await f.text());
  };

  const words = md.trim() ? md.trim().split(/\s+/).length : 0;

  return (
    <div className="space-y-5">
      <ToolHeader icon={FileType2} color={ACCENT} title="Markdown → Word / HTML" sub="Write or paste Markdown, preview it, and download a .docx or .html file. Runs in your browser." />

      <div className="flex flex-wrap items-center gap-2">
        <div className="md:hidden" role="group" aria-label="Show">
          <Chips value={pane} onChange={setPane} color={ACCENT} options={[{ v: 'write', label: 'Write' }, { v: 'preview', label: 'Preview' }]} />
        </div>
        <span className="text-xs text-muted-foreground">{words} word{words === 1 ? '' : 's'}</span>
        <label className="ml-auto flex cursor-pointer items-center gap-1.5 rounded-lg border border-border bg-muted/50 px-3 py-1.5 text-xs text-foreground/80 hover:bg-muted">
          <Upload className="h-3.5 w-3.5" />Open .md
          <input type="file" accept=".md,.markdown,.txt,text/markdown,text/plain" className="hidden" onChange={(e) => { openFile(e.target.files?.[0]); e.target.value = ''; }} />
        </label>
        <button onClick={() => setMd('')} className="rounded-lg border border-border bg-muted/50 px-3 py-1.5 text-xs text-foreground/80 hover:bg-muted">Clear</button>
      </div>

      <div className="grid gap-3 md:grid-cols-2">
        <div className={`${pane === 'write' ? '' : 'hidden'} md:block`}>
          <label htmlFor="md2doc-input" className="sr-only">Markdown</label>
          <textarea
            id="md2doc-input"
            className={`${inputCls} h-[420px] resize-y font-mono text-[13px] leading-relaxed`}
            value={md}
            onChange={(e) => setMd(e.target.value)}
            placeholder="# Title&#10;&#10;Some **bold** text…"
            spellCheck
          />
        </div>
        <div className={`${pane === 'preview' ? '' : 'hidden'} md:block`}>
          <iframe
            title="Document preview"
            sandbox="allow-popups allow-popups-to-escape-sandbox"
            srcDoc={previewDoc}
            className="h-[420px] w-full rounded-lg border border-border bg-white"
          />
        </div>
      </div>

      <div className="grid gap-2 sm:grid-cols-2">
        <ActionButton onClick={exportDocx} busy={busy} busyText="Building…" disabled={!md.trim()} color={ACCENT}>
          <FileDown className="h-4 w-4" />Download .docx
        </ActionButton>
        <button
          onClick={exportHtml}
          disabled={!md.trim()}
          className="flex w-full items-center justify-center gap-2 rounded-lg border border-input bg-muted/50 py-2.5 text-sm font-medium text-foreground transition-colors hover:bg-muted disabled:opacity-50"
        >
          <FileCode2 className="h-4 w-4" />Download .html
        </button>
      </div>
      <p className="text-xs text-muted-foreground">Word export supports headings, bold/italic/strike, links, bullet & numbered lists, quotes, code and tables. Images appear as their alt text.</p>
    </div>
  );
}
