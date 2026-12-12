import { NextRequest, NextResponse } from 'next/server';
import { promises as fsp } from 'fs';
import { randomBytes } from 'crypto';
import path from 'path';
import { makeTempDir, removeDir, fileResponse } from '@/lib/media';
import {
  MAX_PDF_UPLOAD, MAX_HTML_CHARS, HttpError, ToolFailed, runBin, runGs, sofficeConvert, looksLikePdf, fileSize,
  passwordHint, findSrgbIcc, pdfaDefPs, assertPublicUrl, renderHtmlToPdf, pdfErrorJson, type Paper,
} from '@/lib/pdf-server';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 300;

const OPS = ['office-to-pdf', 'pdf-to-word', 'protect', 'unlock', 'repair', 'pdfa', 'compress-gs', 'html-to-pdf'] as const;
type Op = (typeof OPS)[number];

const OFFICE_EXT = ['.doc', '.docx', '.odt', '.rtf', '.txt', '.ppt', '.pptx', '.odp', '.xls', '.xlsx', '.ods', '.csv'];
const ZIP_EXT = ['.docx', '.pptx', '.xlsx', '.odt', '.odp', '.ods']; // Office Open XML / ODF are ZIP containers
const HTML_EXT = ['.html', '.htm'];
const PDF_MIME = ['application/pdf', 'application/x-pdf', 'application/octet-stream', ''];
const GS_LEVELS = ['screen', 'ebook', 'printer'] as const;

const PDF = 'application/pdf';
const DOCX = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';

const str = (v: FormDataEntryValue | null) => (typeof v === 'string' ? v : '');
const flag = (v: FormDataEntryValue | null) => ['1', 'true', 'on', 'yes'].includes(str(v).toLowerCase());
const kb = (n: number) => (n < 1024 * 1024 ? `${(n / 1024).toFixed(1)} KB` : `${(n / 1024 / 1024).toFixed(2)} MB`);

/** PDF passwords: 1–127 characters, no control characters (they would break the qpdf argument file). */
function checkPassword(pw: string, what: string, required: boolean): string {
  if (!pw) {
    if (required) throw new HttpError(400, `Enter ${what}`);
    return '';
  }
  if (pw.length > 127) throw new HttpError(400, `${what[0].toUpperCase() + what.slice(1)} is too long (max 127 characters)`);
  if (/[\u0000-\u001f\u007f]/.test(pw)) throw new HttpError(400, `${what[0].toUpperCase() + what.slice(1)} contains invalid characters`);
  return pw;
}

/** Write a secret to a 0600 file in the temp dir, so it never appears in the process list. */
async function secretFile(dir: string, name: string, content: string) {
  const p = path.join(dir, name);
  await fsp.writeFile(p, content, { encoding: 'utf8', mode: 0o600 });
  return p;
}

/** qpdf --requires-password: 0 = needs a password, 2 = not encrypted, 3 = encrypted but opens without one. */
async function encryptionState(input: string): Promise<'password' | 'none' | 'restrictions'> {
  const r = await runBin('qpdf', ['--requires-password', input], { okCodes: [0, 2, 3] });
  return r.code === 0 ? 'password' : r.code === 3 ? 'restrictions' : 'none';
}

async function refuseLocked(input: string) {
  if ((await encryptionState(input)) === 'password') throw new HttpError(400, 'This PDF is password-protected. Unlock it first with PDF Unlock.');
}

// POST multipart: op + file (+ options). html-to-pdf takes `html`, `url` or an .html `file`.
export async function POST(req: NextRequest) {
  let dir = '';
  let handedOff = false;
  let op = '';
  try {
    const len = parseInt(req.headers.get('content-length') || '0');
    if (len > MAX_PDF_UPLOAD + 1024 * 1024) return NextResponse.json({ error: 'File is too large (max 200 MB)' }, { status: 413 });

    const form = await req.formData();
    op = str(form.get('op'));
    if (!(OPS as readonly string[]).includes(op)) return NextResponse.json({ error: `Unknown operation "${op.slice(0, 40)}"` }, { status: 400 });

    const fileEntry = form.get('file');
    const file = fileEntry && typeof fileEntry !== 'string' ? fileEntry : null;
    if (file && file.size > MAX_PDF_UPLOAD) return NextResponse.json({ error: 'File is too large (max 200 MB)' }, { status: 413 });
    const ext = file ? path.extname(file.name || '').toLowerCase() : '';
    const base = (file?.name || 'document').replace(/\.[^.]+$/, '').replace(/[^\w\- .]+/g, '_').trim().slice(0, 60) || 'document';

    // ---- validate the upload against what this op accepts, before touching the disk
    if (op === 'html-to-pdf') {
      if (file && !HTML_EXT.includes(ext)) throw new HttpError(400, 'Upload an .html or .htm file');
    } else {
      if (!file || file.size === 0) throw new HttpError(400, 'Upload a file first');
      if (op === 'office-to-pdf') {
        if (!OFFICE_EXT.includes(ext)) throw new HttpError(400, `Unsupported file type. Use one of: ${OFFICE_EXT.join(' ')}`);
        if (/^(image|video|audio)\//.test(file.type)) throw new HttpError(400, 'That file is not an office document');
        if (ZIP_EXT.includes(ext)) {
          const head = new Uint8Array(await file.slice(0, 4).arrayBuffer());
          if (head[0] !== 0x50 || head[1] !== 0x4b) throw new HttpError(400, `This is not a real ${ext} file (it may be damaged or renamed)`);
        }
      } else {
        if (ext !== '.pdf' || !PDF_MIME.includes(file.type)) throw new HttpError(400, 'Upload a PDF file');
      }
    }

    dir = await makeTempDir();
    const out = path.join(dir, 'output.pdf');
    let input = '';
    if (file && op !== 'html-to-pdf') {
      input = path.join(dir, 'input' + ext);
      await fsp.writeFile(input, Buffer.from(await file.arrayBuffer()));
      if (ext === '.pdf' && !(await looksLikePdf(input))) throw new HttpError(400, 'This file is not a valid PDF (no PDF header found)');
    }

    // Stream the result back; from then on fileResponse owns (and deletes) the temp dir.
    const send = async (p: string, name: string, type = PDF, headers: Record<string, string> = {}) => {
      const res = await fileResponse(p, dir, name, type);
      handedOff = true;
      for (const [k, v] of Object.entries(headers)) res.headers.set(k, v);
      return res;
    };

    switch (op as Op) {
      case 'office-to-pdf': {
        const produced = await sofficeConvert(input, dir, 'pdf');
        return await send(produced, `${base}.pdf`);
      }

      case 'pdf-to-word': {
        await refuseLocked(input);
        const produced = await sofficeConvert(input, dir, 'docx:MS Word 2007 XML', 'writer_pdf_import');
        return await send(produced, `${base}.docx`, DOCX);
      }

      case 'protect': {
        const user = checkPassword(str(form.get('password')), 'a password', true);
        const owner = checkPassword(str(form.get('ownerPassword')), 'the owner password', false) || randomBytes(24).toString('hex');
        if ((await encryptionState(input)) === 'password') throw new HttpError(400, 'This PDF already has a password. Unlock it first, then protect it again.');
        const restrictions = [
          ...(flag(form.get('noPrint')) ? ['--print=none'] : []),
          ...(flag(form.get('noCopy')) ? ['--extract=n'] : []),
          ...(flag(form.get('noEdit')) ? ['--modify=none', '--annotate=n', '--form=n', '--assemble=n'] : []),
        ];
        // passwords go through an @argument file, so they never show up in `ps`
        const argFile = await secretFile(dir, 'qpdf-args', [
          '--encrypt', `--user-password=${user}`, `--owner-password=${owner}`, '--bits=256', ...restrictions, '--', input, out,
        ].join('\n') + '\n');
        await runBin('qpdf', [`@${argFile}`], { okCodes: [0, 3] });
        await fsp.rm(argFile, { force: true });
        return await send(out, `${base}_protected.pdf`);
      }

      case 'unlock': {
        const state = await encryptionState(input);
        if (state === 'none') throw new HttpError(400, "This PDF isn't password-protected, so there is nothing to unlock");
        const args = ['--decrypt'];
        if (state === 'password') {
          const pw = checkPassword(str(form.get('password')), "the PDF's password", true);
          args.push(`--password-file=${await secretFile(dir, 'qpdf-pass', pw + '\n')}`);
        }
        try {
          await runBin('qpdf', [...args, input, out], { okCodes: [0, 3] });
        } catch (e) {
          if (e instanceof ToolFailed && /invalid password/i.test(e.stderr)) throw new HttpError(400, 'Wrong password');
          throw e;
        }
        return await send(out, `${base}_unlocked.pdf`);
      }

      case 'repair': {
        let method = 'qpdf';
        try {
          await runBin('qpdf', [input, out], { okCodes: [0, 3] });
          if (!(await fileSize(out))) throw new Error('qpdf produced no output');
        } catch (e) {
          const pw = passwordHint(e);
          if (pw) throw pw;
          method = 'ghostscript';
          await fsp.rm(out, { force: true });
          try {
            await runGs([`-sOutputFile=${out}`, input]);
            if (!(await fileSize(out)) || !(await looksLikePdf(out))) throw new Error('empty output');
          } catch (e2) {
            throw e2 instanceof HttpError ? e2 : passwordHint(e2) || new HttpError(422, 'This PDF is too damaged to repair (both qpdf and Ghostscript failed)');
          }
        }
        return await send(out, `${base}_repaired.pdf`, PDF, { 'X-Repair-Method': method });
      }

      case 'pdfa': {
        await refuseLocked(input);
        const icc = findSrgbIcc();
        const pre: string[] = [];
        if (icc) {
          const def = path.join(dir, 'pdfa_def.ps');
          await fsp.writeFile(def, pdfaDefPs(icc));
          pre.push(`--permit-file-read=${icc}`);
          await runGs([...pre, '-dPDFA=2', '-dPDFACompatibilityPolicy=1', '-sColorConversionStrategy=RGB', `-sOutputFile=${out}`, def, input]);
        } else {
          await runGs(['-dPDFA=2', '-dPDFACompatibilityPolicy=1', '-sColorConversionStrategy=RGB', `-sOutputFile=${out}`, input]);
        }
        if (!(await fileSize(out))) throw new HttpError(422, 'Ghostscript could not convert this PDF');
        return await send(out, `${base}_pdfa.pdf`, PDF, { 'X-Pdfa-Output-Intent': icc ? 'sRGB' : 'missing' });
      }

      case 'compress-gs': {
        const level = str(form.get('level')) as (typeof GS_LEVELS)[number];
        if (!GS_LEVELS.includes(level)) throw new HttpError(400, 'Choose a compression level');
        await refuseLocked(input);
        await runGs(['-dCompatibilityLevel=1.5', `-dPDFSETTINGS=/${level}`, '-dDetectDuplicateImages=true',
          '-dCompressFonts=true', '-dSubsetFonts=true', `-sOutputFile=${out}`, input]);
        const before = await fileSize(input);
        const after = await fileSize(out);
        if (!after) throw new HttpError(422, 'Ghostscript could not process this PDF');
        if (after >= before) {
          throw new HttpError(422, `This PDF is already well optimised: the ${level} setting gave ${kb(after)} vs ${kb(before)} originally. Try a stronger level.`);
        }
        return await send(out, `${base}_compressed.pdf`, PDF, { 'X-Original-Size': String(before), 'X-Compressed-Size': String(after) });
      }

      case 'html-to-pdf': {
        const paper: Paper = str(form.get('paper')) === 'Letter' ? 'Letter' : 'A4';
        const landscape = flag(form.get('landscape'));
        const url = str(form.get('url')).trim();
        let html = str(form.get('html'));
        let name = 'page';
        if (url) {
          const u = await assertPublicUrl(url);
          name = u.hostname.replace(/^www\./, '').replace(/[^\w.-]+/g, '_').slice(0, 60) || 'page';
          await renderHtmlToPdf({ dir, out, url: u.href, paper, landscape });
        } else {
          if (!html.trim() && file) {
            if (file.size > MAX_HTML_CHARS) throw new HttpError(413, 'HTML file is too large (max 5 MB)');
            html = Buffer.from(await file.arrayBuffer()).toString('utf8');
            name = base;
          }
          if (!html.trim()) throw new HttpError(400, 'Paste some HTML, upload an .html file or enter a web address');
          if (html.length > MAX_HTML_CHARS) throw new HttpError(413, 'HTML is too large (max 5 MB)');
          await renderHtmlToPdf({ dir, out, html, paper, landscape });
        }
        return await send(out, `${name}.pdf`);
      }
    }
    return NextResponse.json({ error: 'Unknown operation' }, { status: 400 });
  } catch (e) {
    return pdfErrorJson(e, op || 'request');
  } finally {
    if (dir && !handedOff) removeDir(dir);
  }
}
