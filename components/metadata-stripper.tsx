'use client';

import { Fragment, useState } from 'react';
import { ShieldOff, Download, MapPin, X } from 'lucide-react';
import { toast } from 'sonner';
import { ToolHeader, DropZone, Chips, ActionButton, downloadBlob, formatBytes } from './tool-ui';

const ACCENT = 'rgb(34,197,94)';

type Meta = {
  fields: [string, string][];
  gps: { lat: number; lon: number } | null;
  hasGps: boolean;
  extras: string[];
};
type Item = { file: File; meta?: Meta; out?: Blob; err?: string };

// ---------- Tiny EXIF / metadata reader ----------

const ascii = (v: DataView, off: number, len: number) => {
  let s = '';
  for (let i = 0; i < len && off + i < v.byteLength; i++) {
    const c = v.getUint8(off + i);
    if (c === 0) break;
    s += String.fromCharCode(c);
  }
  return s.trim();
};

/** Reads the TIFF structure that holds EXIF data. `t` is where the TIFF header starts. */
function parseTiff(v: DataView, t: number, meta: Meta) {
  const le = v.getUint16(t) === 0x4949;
  const u16 = (o: number) => v.getUint16(o, le);
  const u32 = (o: number) => v.getUint32(o, le);

  const readIfd = (ifdOff: number) => {
    const tags: Record<number, { type: number; count: number; at: number }> = {};
    const start = t + ifdOff;
    if (start + 2 > v.byteLength) return tags;
    const n = u16(start);
    for (let i = 0; i < n; i++) {
      const e = start + 2 + i * 12;
      if (e + 12 > v.byteLength) break;
      tags[u16(e)] = { type: u16(e + 2), count: u32(e + 4), at: e + 8 };
    }
    return tags;
  };
  type Tag = { type: number; count: number; at: number } | undefined;
  const str = (tag: Tag) => {
    if (!tag || tag.type !== 2) return '';
    return ascii(v, tag.count <= 4 ? tag.at : t + u32(tag.at), tag.count);
  };
  const num = (tag: Tag) => (!tag ? 0 : tag.type === 3 ? u16(tag.at) : u32(tag.at));
  const rationals = (tag: Tag) => {
    const out: number[] = [];
    if (!tag || tag.type !== 5) return out;
    const p = t + u32(tag.at);
    for (let i = 0; i < tag.count && p + i * 8 + 8 <= v.byteLength; i++) {
      const d = u32(p + i * 8 + 4);
      out.push(d ? u32(p + i * 8) / d : 0);
    }
    return out;
  };

  const ifd0 = readIfd(u32(t + 4));
  const make = str(ifd0[0x010f]), model = str(ifd0[0x0110]);
  const camera = model.toLowerCase().startsWith(make.toLowerCase()) ? model : [make, model].filter(Boolean).join(' ');
  if (camera) meta.fields.push(['Camera', camera]);
  const add = (label: string, val: string) => { if (val) meta.fields.push([label, val]); };

  let exif: Record<number, { type: number; count: number; at: number }> = {};
  if (ifd0[0x8769]) exif = readIfd(num(ifd0[0x8769]));
  add('Lens', str(exif[0xa434]));
  add('Date taken', str(exif[0x9003]) || str(ifd0[0x0132]));
  add('Software', str(ifd0[0x0131]));
  add('Artist', str(ifd0[0x013b]));
  add('Copyright', str(ifd0[0x8298]));
  add('Camera serial no.', str(exif[0xa431]));
  if (ifd0[0x0112]) add('Orientation tag', String(num(ifd0[0x0112])));

  if (ifd0[0x8825]) {
    const g = readIfd(num(ifd0[0x8825]));
    meta.hasGps = !!(g[0x0002] || g[0x0004]);
    const lat = rationals(g[0x0002]), lon = rationals(g[0x0004]);
    if (lat.length === 3 && lon.length === 3) {
      let la = lat[0] + lat[1] / 60 + lat[2] / 3600;
      let lo = lon[0] + lon[1] / 60 + lon[2] / 3600;
      if (str(g[0x0001]) === 'S') la = -la;
      if (str(g[0x0003]) === 'W') lo = -lo;
      if (la || lo) meta.gps = { lat: la, lon: lo };
    }
  }
}

function readMeta(buf: ArrayBuffer): Meta {
  const v = new DataView(buf);
  const meta: Meta = { fields: [], gps: null, hasGps: false, extras: [] };
  const extra = (s: string) => { if (meta.extras.indexOf(s) < 0) meta.extras.push(s); };
  const safeTiff = (off: number) => { try { parseTiff(v, off, meta); extra('EXIF'); } catch { extra('EXIF (unreadable)'); } };

  if (v.byteLength > 4 && v.getUint16(0) === 0xffd8) {
    // JPEG: walk the segments before the image data
    let off = 2;
    while (off + 4 <= v.byteLength && v.getUint8(off) === 0xff) {
      const marker = v.getUint8(off + 1);
      if (marker === 0xda || marker === 0xd9) break;
      const len = v.getUint16(off + 2);
      const s = off + 4;
      if (marker === 0xe1) {
        if (ascii(v, s, 4) === 'Exif') safeTiff(s + 6);
        else if (ascii(v, s, 28).indexOf('ns.adobe.com/xap') >= 0) extra('XMP');
      } else if (marker === 0xe2 && ascii(v, s, 11) === 'ICC_PROFILE') extra('ICC colour profile');
      else if (marker === 0xed) extra('IPTC / Photoshop');
      else if (marker === 0xfe) extra('Comment');
      off += 2 + len;
    }
  } else if (v.byteLength > 8 && v.getUint32(0) === 0x89504e47) {
    // PNG chunks
    let off = 8;
    while (off + 8 <= v.byteLength) {
      const len = v.getUint32(off), type = ascii(v, off + 4, 4);
      if (type === 'eXIf') safeTiff(off + 8);
      else if (type === 'tEXt' || type === 'iTXt' || type === 'zTXt') {
        const key = ascii(v, off + 8, 79);
        extra(key === 'XML:com.adobe.xmp' ? 'XMP' : `Text: ${key}`);
      } else if (type === 'iCCP') extra('ICC colour profile');
      else if (type === 'tIME') extra('Modified time');
      if (type === 'IEND') break;
      off += 12 + len;
    }
  } else if (v.byteLength > 12 && ascii(v, 0, 4) === 'RIFF' && ascii(v, 8, 4) === 'WEBP') {
    let off = 12;
    while (off + 8 <= v.byteLength) {
      const type = ascii(v, off, 4), len = v.getUint32(off + 4, true);
      if (type === 'EXIF') safeTiff(ascii(v, off + 8, 4) === 'Exif' ? off + 14 : off + 8);
      else if (type === 'XMP ') extra('XMP');
      else if (type === 'ICCP') extra('ICC colour profile');
      off += 8 + len + (len % 2);
    }
  }
  return meta;
}

// ---------- Component ----------

type OutFmt = 'keep' | 'jpg' | 'png';

function targetType(f: File, fmt: OutFmt) {
  if (fmt === 'jpg') return 'image/jpeg';
  if (fmt === 'png') return 'image/png';
  return f.type === 'image/jpeg' || f.type === 'image/webp' ? f.type : 'image/png';
}
const extOf = (t: string) => (t === 'image/jpeg' ? 'jpg' : t === 'image/webp' ? 'webp' : 'png');

export function MetadataStripper() {
  const [items, setItems] = useState<Item[]>([]);
  const [fmt, setFmt] = useState<OutFmt>('keep');
  const [quality, setQuality] = useState(0.92);
  const [busy, setBusy] = useState(false);

  const addFiles = async (files: File[]) => {
    const imgs = files.filter((f) => f.type.startsWith('image/'));
    if (!imgs.length) { toast.error('Please choose images'); return; }
    const read: Item[] = [];
    for (const file of imgs) {
      try {
        const isJpeg = file.type === 'image/jpeg';
        const buf = await (isJpeg ? file.slice(0, 4 * 1024 * 1024) : file).arrayBuffer();
        read.push({ file, meta: readMeta(buf) });
      } catch {
        read.push({ file, meta: { fields: [], gps: null, hasGps: false, extras: [] } });
      }
    }
    setItems((old) => old.concat(read));
  };

  const run = async () => {
    setBusy(true);
    try {
      const out: Item[] = [];
      for (const it of items) {
        try {
          // createImageBitmap applies the EXIF rotation, so the clean copy stays upright
          const bmp = await createImageBitmap(it.file);
          const c = document.createElement('canvas');
          c.width = bmp.width; c.height = bmp.height;
          const ctx = c.getContext('2d')!;
          const type = targetType(it.file, fmt);
          if (type === 'image/jpeg') { ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, c.width, c.height); }
          ctx.drawImage(bmp, 0, 0);
          bmp.close();
          const blob = await new Promise<Blob | null>((r) => c.toBlob(r, type, quality));
          c.width = c.height = 0;
          if (!blob) throw new Error('encode failed');
          out.push({ ...it, out: blob, err: undefined });
        } catch {
          out.push({ ...it, out: undefined, err: 'Could not read this image in the browser' });
        }
      }
      setItems(out);
      const ok = out.filter((i) => i.out).length;
      if (ok) toast.success(`Cleaned ${ok} image${ok > 1 ? 's' : ''}`);
    } finally { setBusy(false); }
  };

  const nameOf = (it: Item) => `${it.file.name.replace(/\.[^.]+$/, '')}_clean.${extOf(it.out?.type || 'image/png')}`;
  const withGps = items.filter((i) => i.meta?.hasGps).length;
  const lossy = fmt === 'jpg' || (fmt === 'keep' && items.some((i) => i.file.type === 'image/jpeg' || i.file.type === 'image/webp'));

  return (
    <div className="space-y-5">
      <ToolHeader icon={ShieldOff} color={ACCENT} title="Remove Photo Metadata" sub="See what your photos reveal (camera, date, location) and save clean copies with all of it removed." />
      <DropZone accept="image/*" multiple label="Add photos (you can pick many)" color={ACCENT} onFiles={addFiles} />

      {items.length > 0 && (
        <div className="space-y-4">
          {withGps > 0 && (
            <p className="flex items-center gap-2 text-sm text-amber-600"><MapPin className="h-4 w-4 shrink-0" />{withGps} photo{withGps > 1 ? 's contain' : ' contains'} GPS location data.</p>
          )}

          <div className="space-y-2">
            {items.map((it, i) => {
              const m = it.meta;
              const nothing = m && !m.fields.length && !m.extras.length;
              return (
                <div key={i} className="rounded-lg bg-muted/50 border border-border px-3 py-2 text-sm space-y-2">
                  <div className="flex items-center gap-3">
                    <span className="flex-1 truncate text-foreground/80">{it.file.name}</span>
                    <span className="text-muted-foreground text-xs">{formatBytes(it.file.size)}</span>
                    {it.out && <>
                      <span className="text-xs" style={{ color: ACCENT }}>→ {formatBytes(it.out.size)}</span>
                      <button onClick={() => downloadBlob(it.out!, nameOf(it))} className="text-foreground/80 hover:text-foreground" aria-label={`Download clean ${it.file.name}`}><Download className="h-4 w-4" /></button>
                    </>}
                    <button onClick={() => setItems((old) => old.filter((_, j) => j !== i))} className="text-muted-foreground hover:text-foreground" aria-label={`Remove ${it.file.name}`}><X className="h-4 w-4" /></button>
                  </div>
                  {it.err && <p className="text-xs text-red-600">{it.err}</p>}
                  {m && (
                    <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-0.5 text-xs">
                      {m.fields.map(([k, val]) => (<Fragment key={k}><dt className="text-muted-foreground">{k}</dt><dd className="text-foreground/80 break-all">{val}</dd></Fragment>))}
                      <dt className="text-muted-foreground">GPS location</dt>
                      <dd className={m.hasGps ? 'text-amber-600' : 'text-foreground/80'}>
                        {m.gps ? `Yes (${m.gps.lat.toFixed(5)}, ${m.gps.lon.toFixed(5)})` : m.hasGps ? 'Yes' : 'No'}
                      </dd>
                      {m.extras.length > 0 && (<><dt className="text-muted-foreground">Other data</dt><dd className="text-foreground/80">{m.extras.join(', ')}</dd></>)}
                    </dl>
                  )}
                  {nothing && <p className="text-xs text-muted-foreground">No metadata found. Re-saving is still safe.</p>}
                </div>
              );
            })}
          </div>

          <div className="space-y-2">
            <p className="text-xs text-muted-foreground">Save as</p>
            <Chips value={fmt} onChange={setFmt} color={ACCENT} options={[{ v: 'keep', label: 'Same format' }, { v: 'jpg', label: 'JPG' }, { v: 'png', label: 'PNG' }]} />
          </div>
          {lossy && (
            <div className="space-y-1">
              <label htmlFor="ms-q" className="text-xs text-muted-foreground">Quality: {Math.round(quality * 100)}%</label>
              <input id="ms-q" type="range" min={0.6} max={1} step={0.01} value={quality} onChange={(e) => setQuality(+e.target.value)} className="w-full" />
            </div>
          )}
          <p className="text-xs text-muted-foreground">The photo is redrawn, so EXIF, GPS, XMP, comments and colour profiles are all dropped. Wide-colour phone photos may look a touch less vivid.</p>
          <ActionButton onClick={run} busy={busy} busyText="Cleaning…" color={ACCENT}><ShieldOff className="h-4 w-4" />Remove metadata from {items.length} image{items.length > 1 ? 's' : ''}</ActionButton>
          {items.filter((i) => i.out).length > 1 && (
            <button onClick={() => items.forEach((it, i) => it.out && setTimeout(() => downloadBlob(it.out!, nameOf(it)), i * 350))} className="flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium text-foreground/80 bg-muted hover:bg-muted">
              <Download className="h-4 w-4" />Download all
            </button>
          )}
        </div>
      )}
    </div>
  );
}
