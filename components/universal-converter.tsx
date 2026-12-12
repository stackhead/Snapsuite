'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeftRight, ArrowRight, BookOpen, CheckCircle2, ChevronDown, Download, FileText, Film, Image as ImageIcon,
  Loader2, Music, PenTool, Presentation, Search, Table, Trash2, Type, X, AlertCircle,
} from 'lucide-react';
import { toast } from 'sonner';
import { ToolHeader, DropZone, ActionButton, formatBytes } from './tool-ui';
import {
  CATEGORIES, FORMATS, Caps, Category, FormatDef, extOf, getFormat, inCategory, targetsFor,
} from '@/lib/convert-formats';

const COLOR = '#ef4444';
const MAX_BYTES = 500 * 1024 * 1024;

const CAT_ICON: Record<Category, any> = {
  document: FileText, ebook: BookOpen, font: Type, image: ImageIcon, presentation: Presentation,
  spreadsheet: Table, vector: PenTool, video: Film, audio: Music,
};

type Status = 'queued' | 'uploading' | 'converting' | 'done' | 'error';
interface Item {
  id: string;
  file: File;
  status: Status;
  progress: number;
  url?: string;
  outName?: string;
  outSize?: number;
  error?: string;
}

const baseName = (n: string) => n.replace(/\.[^.]*$/, '') || 'file';

// ---- format picker popover -----------------------------------------------------------------
function FormatPicker({
  title, options, value, onPick, onClose,
}: { title: string; options: FormatDef[]; value: string | null; onPick: (ext: string) => void; onClose: () => void }) {
  const cats = useMemo(() => CATEGORIES.filter((c) => options.some((f) => inCategory(f, c.id))), [options]);
  const initial = (value && cats.find((c) => getFormat(value) && inCategory(getFormat(value)!, c.id))?.id) || cats[0]?.id;
  const [cat, setCat] = useState<Category | undefined>(initial);
  const [q, setQ] = useState('');
  const searchRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    // focus search on desktop only (avoid popping the phone keyboard)
    if (window.matchMedia('(min-width: 640px)').matches) searchRef.current?.focus();
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const query = q.trim().toLowerCase().replace(/^\./, '');
  const shown = query
    ? options.filter((f) => f.ext.includes(query) || f.name.toLowerCase().includes(query))
    : options.filter((f) => cat && inCategory(f, cat));

  return (
    <>
      <div className="fixed inset-0 z-40 bg-black/50 sm:bg-transparent" onClick={onClose} />
      <div
        role="dialog"
        aria-label={title}
        className="fixed inset-x-0 bottom-0 z-50 max-h-[80vh] rounded-t-2xl sm:absolute sm:inset-x-0 sm:bottom-auto sm:top-full sm:mt-2 sm:max-h-[440px] sm:rounded-xl
          bg-muted border border-border shadow-2xl flex flex-col overflow-hidden"
      >
        <div className="flex items-center gap-2 p-3 border-b border-border">
          <div className="relative flex-1">
            <Search className="h-4 w-4 text-muted-foreground absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              ref={searchRef}
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Search formats…"
              className="w-full bg-muted/50 border border-border rounded-lg pl-9 pr-3 py-2 text-sm text-foreground placeholder:text-muted-foreground focus:outline-none focus:border-primary"
            />
          </div>
          <button onClick={onClose} className="p-2 rounded-lg text-muted-foreground hover:text-foreground hover:bg-muted/50" aria-label="Close">
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex flex-col sm:flex-row min-h-0 flex-1">
          {!query && (
            <div className="flex sm:flex-col gap-1 overflow-x-auto sm:overflow-y-auto sm:w-44 shrink-0 p-2 border-b sm:border-b-0 sm:border-r border-border">
              {cats.map((c) => {
                const Icon = CAT_ICON[c.id];
                const active = c.id === cat;
                return (
                  <button
                    key={c.id}
                    onClick={() => setCat(c.id)}
                    className={`flex items-center gap-2 whitespace-nowrap rounded-lg px-3 py-2 text-sm transition-colors ${
                      active ? 'bg-muted text-foreground' : 'text-muted-foreground hover:text-foreground hover:bg-muted/50'
                    }`}
                  >
                    <Icon className="h-4 w-4 shrink-0" style={active ? { color: COLOR } : undefined} />
                    {c.label}
                  </button>
                );
              })}
            </div>
          )}
          <div className="flex-1 overflow-y-auto p-3">
            {shown.length === 0 ? (
              <p className="text-sm text-muted-foreground text-center py-8">No matching formats</p>
            ) : (
              <div className="grid grid-cols-3 sm:grid-cols-4 gap-2">
                {shown.map((f) => {
                  const active = f.ext === value;
                  return (
                    <button
                      key={f.ext}
                      onClick={() => onPick(f.ext)}
                      title={f.name}
                      className="rounded-lg border px-2 py-2 text-left transition-colors hover:border-primary/40"
                      style={active
                        ? { backgroundColor: COLOR, borderColor: COLOR }
                        : { backgroundColor: 'hsl(var(--muted) / 0.5)', borderColor: 'hsl(var(--muted) / 0.5)' }}
                    >
                      <span className="block text-sm font-semibold text-foreground">{f.label}</span>
                      <span className={`block text-[10px] leading-tight truncate ${active ? 'text-white/80' : 'text-muted-foreground'}`}>{f.name}</span>
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </div>
    </>
  );
}

function FormatButton({ caption, ext, onClick, disabled }: { caption: string; ext: string | null; onClick: () => void; disabled?: boolean }) {
  const f = getFormat(ext);
  const cat = f ? CATEGORIES.find((c) => c.id === f.category)?.label : null;
  return (
    <button
      onClick={onClick}
      disabled={disabled}
      className="w-full min-w-0 flex items-center justify-between gap-2 rounded-xl border border-border bg-muted/50 hover:bg-muted/50 px-3 py-3 sm:px-4 text-left transition-colors disabled:opacity-50"
    >
      <span className="min-w-0">
        <span className="block text-[10px] uppercase tracking-wider text-muted-foreground">{caption}</span>
        <span className="block text-lg sm:text-xl font-semibold text-foreground truncate">{f ? f.label : 'Choose…'}</span>
        <span className="block text-[11px] text-muted-foreground truncate">{f ? `${cat} · ${f.name}` : 'any format'}</span>
      </span>
      <ChevronDown className="h-4 w-4 text-muted-foreground shrink-0" />
    </button>
  );
}

// ---- main tool -------------------------------------------------------------------------------
export function UniversalConverter() {
  const [caps, setCaps] = useState<Caps | null>(null);
  const [capsError, setCapsError] = useState(false);
  const [from, setFrom] = useState<string | null>(null);
  const [to, setTo] = useState<string | null>(null);
  const [picker, setPicker] = useState<'from' | 'to' | null>(null);
  const [items, setItems] = useState<Item[]>([]);
  const [running, setRunning] = useState(false);
  const itemsRef = useRef<Item[]>([]);
  itemsRef.current = items;

  useEffect(() => {
    let alive = true;
    fetch('/api/convert')
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error(String(r.status)))))
      .then((c: Caps) => alive && setCaps(c))
      .catch(() => alive && setCapsError(true));
    return () => { alive = false; };
  }, []);

  // free download URLs when leaving
  useEffect(() => () => itemsRef.current.forEach((i) => i.url && URL.revokeObjectURL(i.url)), []);

  const sources = useMemo(() => (caps ? FORMATS.filter((f) => f.read && targetsFor(f.ext, caps).length > 0) : []), [caps]);
  const allTargets = useMemo(() => {
    if (!caps) return [];
    const set = new Set<string>();
    sources.forEach((s) => targetsFor(s.ext, caps).forEach((t) => set.add(t.ext)));
    return FORMATS.filter((f) => set.has(f.ext));
  }, [caps, sources]);
  const targets = useMemo(() => (from && caps ? targetsFor(from, caps) : allTargets), [from, caps, allTargets]);

  const update = (id: string, patch: Partial<Item>) =>
    setItems((list) => list.map((i) => (i.id === id ? { ...i, ...patch } : i)));

  const resetResults = useCallback(() => {
    setItems((list) => list.map((i) => {
      if (i.url) URL.revokeObjectURL(i.url);
      return { ...i, status: 'queued', progress: 0, url: undefined, outName: undefined, outSize: undefined, error: undefined };
    }));
  }, []);

  const pickFrom = (ext: string) => {
    setPicker(null);
    if (ext === from) return;
    if (items.length && items.some((i) => extOf(i.file.name) !== ext)) {
      itemsRef.current.forEach((i) => i.url && URL.revokeObjectURL(i.url));
      setItems([]);
    }
    setFrom(ext);
    if (to && caps && !targetsFor(ext, caps).some((t) => t.ext === to)) setTo(null);
  };
  const pickTo = (ext: string) => {
    setPicker(null);
    if (ext !== to) { setTo(ext); resetResults(); }
  };

  const canSwap = !!(from && to && caps && !running && items.length === 0
    && getFormat(to)?.read && targetsFor(to, caps).some((t) => t.ext === from));
  const swap = () => { if (canSwap) { setFrom(to); setTo(from); } };

  const addFiles = (files: File[]) => {
    if (running) return;
    let src = items.length ? extOf(items[0].file.name) : '';
    const accepted: Item[] = [];
    const skipped: string[] = [];
    for (const file of files) {
      const ext = extOf(file.name);
      const ok = !!caps && sources.some((s) => s.ext === ext);
      if (!ok) { skipped.push(`${file.name} (unsupported type)`); continue; }
      if (file.size > MAX_BYTES) { skipped.push(`${file.name} (over 500 MB)`); continue; }
      if (!src) src = ext;
      if (ext !== src) { skipped.push(`${file.name} (not .${src})`); continue; }
      accepted.push({ id: Math.random().toString(36).slice(2), file, status: 'queued', progress: 0 });
    }
    if (skipped.length) toast.error(`Skipped ${skipped.length} file${skipped.length > 1 ? 's' : ''}: ${skipped.slice(0, 3).join(', ')}${skipped.length > 3 ? '…' : ''}`);
    if (!accepted.length) return;
    if (src !== from) {
      setFrom(src);
      if (to && caps && !targetsFor(src, caps).some((t) => t.ext === to)) setTo(null);
    }
    setItems((list) => [...list, ...accepted]);
  };

  const remove = (id: string) => setItems((list) => list.filter((i) => {
    if (i.id === id && i.url) URL.revokeObjectURL(i.url);
    return i.id !== id;
  }));

  const clearAll = () => {
    items.forEach((i) => i.url && URL.revokeObjectURL(i.url));
    setItems([]);
  };

  const convertOne = (item: Item, target: string) => new Promise<void>((resolve) => {
    const form = new FormData();
    form.append('file', item.file);
    form.append('to', target);
    if (from) form.append('from', from);
    const xhr = new XMLHttpRequest();
    xhr.open('POST', '/api/convert');
    xhr.responseType = 'blob';
    update(item.id, { status: 'uploading', progress: 0, error: undefined });
    xhr.upload.onprogress = (e) => { if (e.lengthComputable) update(item.id, { progress: e.loaded / e.total }); };
    xhr.upload.onload = () => update(item.id, { status: 'converting', progress: 1 });
    xhr.onerror = () => { update(item.id, { status: 'error', error: 'Network error — check your connection' }); resolve(); };
    xhr.onload = async () => {
      const blob: Blob = xhr.response;
      if (xhr.status === 200 && blob) {
        const outName = `${baseName(item.file.name)}.${target}`;
        update(item.id, { status: 'done', url: URL.createObjectURL(blob), outName, outSize: blob.size });
      } else {
        let msg = `Conversion failed (${xhr.status})`;
        try { msg = JSON.parse(await blob.text()).error || msg; } catch { /* not JSON */ }
        update(item.id, { status: 'error', error: msg });
      }
      resolve();
    };
    xhr.send(form);
  });

  const convertAll = async () => {
    if (!to) { toast.error('Choose a format to convert to'); setPicker('to'); return; }
    const queue = itemsRef.current.filter((i) => i.status !== 'done');
    if (!queue.length) return;
    setRunning(true);
    for (const item of queue) {
      if (!itemsRef.current.some((i) => i.id === item.id)) continue; // removed meanwhile
      await convertOne(item, to);
    }
    setRunning(false);
    const after = itemsRef.current;
    const ok = after.filter((i) => i.status === 'done').length;
    const bad = after.filter((i) => i.status === 'error').length;
    if (ok && !bad) toast.success(ok > 1 ? `${ok} files converted` : 'File converted');
    else if (bad) toast.error(`${bad} file${bad > 1 ? 's' : ''} failed`);
  };

  const download = (i: Item) => {
    if (!i.url || !i.outName) return;
    const a = document.createElement('a');
    a.href = i.url;
    a.download = i.outName;
    a.click();
  };
  const downloadAll = () => items.filter((i) => i.status === 'done').forEach((i, n) => setTimeout(() => download(i), n * 400));

  const done = items.filter((i) => i.status === 'done').length;
  const pending = items.filter((i) => i.status !== 'done').length;
  const accept = from ? `.${from}` : sources.map((s) => '.' + s.ext).join(',');

  return (
    <div className="bg-card border border-border rounded-2xl p-4 sm:p-6 space-y-5">
      <ToolHeader
        icon={ArrowLeftRight}
        color={COLOR}
        title="Universal Converter"
        sub="Convert documents, ebooks, fonts, images, slides, spreadsheets, vectors, video and audio. Several files of the same type at once."
      />

      {capsError && (
        <p className="text-sm text-amber-600 bg-amber-400/10 border border-amber-400/20 rounded-lg px-3 py-2">
          Couldn&apos;t reach the conversion server. Refresh to try again.
        </p>
      )}

      <div className="relative">
        <div className="grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-2 sm:gap-3">
          <FormatButton caption="Convert" ext={from} disabled={!caps || running} onClick={() => setPicker(picker === 'from' ? null : 'from')} />
          <button
            onClick={swap}
            disabled={!canSwap}
            title={canSwap ? 'Swap formats' : undefined}
            aria-label="Swap formats"
            className="h-10 w-10 rounded-full flex items-center justify-center border border-border bg-muted/50 text-foreground/80 enabled:hover:bg-muted disabled:cursor-default"
          >
            {canSwap ? <ArrowLeftRight className="h-4 w-4" /> : <ArrowRight className="h-4 w-4" style={{ color: COLOR }} />}
          </button>
          <FormatButton caption="To" ext={to} disabled={!caps || running} onClick={() => setPicker(picker === 'to' ? null : 'to')} />
        </div>
        {!caps && !capsError && (
          <p className="text-xs text-muted-foreground mt-2 flex items-center gap-1.5"><Loader2 className="h-3 w-3 animate-spin" /> Checking available converters…</p>
        )}
        {picker === 'from' && (
          <FormatPicker title="Convert from" options={sources} value={from} onPick={pickFrom} onClose={() => setPicker(null)} />
        )}
        {picker === 'to' && (
          <FormatPicker title="Convert to" options={targets} value={to} onPick={pickTo} onClose={() => setPicker(null)} />
        )}
      </div>

      <DropZone
        accept={accept}
        multiple
        color={COLOR}
        onFiles={addFiles}
        label={from ? `Add ${getFormat(from)?.label} files` : 'Add files — the type is detected automatically'}
      />

      {items.length > 0 && (
        <div className="space-y-2">
          <div className="flex items-center justify-between text-xs text-muted-foreground">
            <span>{items.length} file{items.length > 1 ? 's' : ''}{done ? ` · ${done} converted` : ''}</span>
            <div className="flex gap-3">
              {done > 1 && <button onClick={downloadAll} className="hover:text-foreground">Download all</button>}
              {!running && <button onClick={clearAll} className="hover:text-foreground">Clear</button>}
            </div>
          </div>
          <ul className="space-y-2">
            {items.map((i) => (
              <li key={i.id} className="rounded-lg border border-border bg-muted/50 px-3 py-2.5">
                <div className="flex items-center gap-3">
                  <span className="shrink-0">
                    {i.status === 'done' ? <CheckCircle2 className="h-5 w-5 text-emerald-600" />
                      : i.status === 'error' ? <AlertCircle className="h-5 w-5 text-red-600" />
                      : i.status === 'queued' ? <span className="block h-5 w-5 rounded-full border-2 border-input" />
                      : <Loader2 className="h-5 w-5 animate-spin" style={{ color: COLOR }} />}
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="text-sm text-foreground truncate">{i.status === 'done' && i.outName ? i.outName : i.file.name}</p>
                    <p className={`text-xs truncate ${i.status === 'error' ? 'text-red-600' : 'text-muted-foreground'}`}>
                      {i.status === 'queued' && `${formatBytes(i.file.size)} · ready`}
                      {i.status === 'uploading' && `Uploading ${Math.round(i.progress * 100)}%`}
                      {i.status === 'converting' && 'Converting on server…'}
                      {i.status === 'done' && `${formatBytes(i.file.size)} → ${formatBytes(i.outSize || 0)}`}
                      {i.status === 'error' && i.error}
                    </p>
                  </div>
                  {i.status === 'done' && (
                    <button
                      onClick={() => download(i)}
                      className="shrink-0 flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium text-foreground"
                      style={{ backgroundColor: COLOR }}
                    >
                      <Download className="h-3.5 w-3.5" /> <span className="hidden sm:inline">Download</span>
                    </button>
                  )}
                  {!running && i.status !== 'uploading' && i.status !== 'converting' && (
                    <button onClick={() => remove(i.id)} className="shrink-0 p-1.5 rounded-lg text-muted-foreground hover:text-foreground hover:bg-muted/50" aria-label="Remove">
                      <Trash2 className="h-4 w-4" />
                    </button>
                  )}
                </div>
                {(i.status === 'uploading' || i.status === 'converting') && (
                  <div className="mt-2 h-1 rounded-full bg-muted overflow-hidden">
                    <div
                      className={`h-full rounded-full transition-all ${i.status === 'converting' ? 'animate-pulse' : ''}`}
                      style={{ width: `${Math.max(4, Math.round(i.progress * 100))}%`, backgroundColor: COLOR }}
                    />
                  </div>
                )}
              </li>
            ))}
          </ul>
        </div>
      )}

      <ActionButton onClick={convertAll} busy={running} busyText="Converting…" disabled={!pending || !caps} color={COLOR}>
        <ArrowLeftRight className="h-4 w-4" />
        {pending ? `Convert ${pending} file${pending > 1 ? 's' : ''}${to ? ` to ${getFormat(to)?.label}` : ''}` : items.length ? 'All files converted' : 'Add files to convert'}
      </ActionButton>
      <p className="text-[11px] text-muted-foreground/80 text-center">Files are processed on the server, up to 500 MB each, and deleted right after conversion.</p>
    </div>
  );
}
