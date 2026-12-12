'use client';

import { useRef, ReactNode } from 'react';
import { Upload, Loader2 } from 'lucide-react';

export function ToolHeader({ icon: Icon, color, title, sub }: { icon: any; color: string; title: string; sub: string }) {
  return (
    <div>
      <h2 className="text-xl font-semibold text-foreground flex items-center gap-2">
        <Icon className="h-5 w-5" style={{ color }} />
        {title}
      </h2>
      <p className="text-sm text-muted-foreground mt-1">{sub}</p>
    </div>
  );
}

export function DropZone({
  accept, onFiles, multiple, label, children, color = 'rgb(59,130,246)',
}: {
  accept: string; onFiles: (files: File[]) => void; multiple?: boolean; label: string; children?: ReactNode; color?: string;
}) {
  const ref = useRef<HTMLInputElement>(null);
  return (
    <div
      className="border-2 border-dashed border-border rounded-xl p-6 text-center cursor-pointer hover:bg-primary/5 transition-colors"
      style={{ borderColor: undefined }}
      onDrop={(e) => { e.preventDefault(); const f = Array.from(e.dataTransfer.files); if (f.length) onFiles(f); }}
      onDragOver={(e) => e.preventDefault()}
      onClick={() => ref.current?.click()}
    >
      {children || (
        <div className="flex flex-col items-center gap-2 py-3">
          <Upload className="h-8 w-8" style={{ color }} />
          <p className="text-foreground/80 text-sm">{label}</p>
          <p className="text-muted-foreground/80 text-xs">Drop here or click to choose</p>
        </div>
      )}
      <input
        ref={ref} type="file" accept={accept} multiple={multiple} className="hidden"
        onChange={(e) => { const f = Array.from(e.target.files || []); if (f.length) onFiles(f); e.target.value = ''; }}
      />
    </div>
  );
}

export function ActionButton({
  onClick, busy, busyText, disabled, color, children,
}: { onClick: () => void; busy?: boolean; busyText?: string; disabled?: boolean; color: string; children: ReactNode }) {
  return (
    <button
      onClick={onClick}
      disabled={busy || disabled}
      className="w-full flex items-center justify-center gap-2 text-white font-medium rounded-lg py-2.5 shadow-sm text-sm transition-opacity disabled:opacity-50 hover:opacity-90"
      style={{ backgroundColor: color }}
    >
      {busy ? (<><Loader2 className="h-4 w-4 animate-spin" />{busyText || 'Working…'}</>) : children}
    </button>
  );
}

export const inputCls =
  'w-full bg-muted/50 border border-border rounded-lg px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground focus:outline-none focus:border-primary transition-colors';

export function Chips<T extends string>({ value, options, onChange, color }: {
  value: T; options: { v: T; label: string }[]; onChange: (v: T) => void; color: string;
}) {
  return (
    <div className="flex flex-wrap gap-2">
      {options.map((o) => (
        <button
          key={o.v}
          onClick={() => onChange(o.v)}
          className="px-3 py-1.5 rounded-lg text-xs font-medium border transition-colors"
          style={value === o.v
            ? { backgroundColor: color, borderColor: color, color: '#fff' }
            : { backgroundColor: 'hsl(var(--card))', borderColor: 'hsl(var(--border))', color: 'hsl(var(--muted-foreground))' }}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

export function downloadBlob(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 5000);
}

export function formatBytes(n: number) {
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`;
  return `${(n / 1024 / 1024).toFixed(2)} MB`;
}

/** POST a FormData to an API route; returns the response blob, or throws the server's error message. */
export async function postForBlob(url: string, form: FormData): Promise<Blob> {
  const res = await fetch(url, { method: 'POST', body: form });
  if (!res.ok) {
    const j = await res.json().catch(() => ({}));
    throw new Error(j.error || `Request failed (${res.status})`);
  }
  return res.blob();
}
