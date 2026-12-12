'use client';

import { useMemo, useState } from 'react';
import { Tags, Copy, ImageIcon } from 'lucide-react';
import { toast } from 'sonner';
import { ToolHeader, Chips, inputCls } from './tool-ui';

const ACCENT = '#22c55e';

function esc(s: string) {
  return s.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

function isHttpUrl(s: string) {
  try { const u = new URL(s); return u.protocol === 'http:' || u.protocol === 'https:'; } catch { return false; }
}

function hostOf(s: string) {
  try { return new URL(s).hostname.replace(/^www\./, ''); } catch { return ''; }
}

function Counter({ n, max }: { n: number; max: number }) {
  return <span className={`text-[11px] ${n > max ? 'text-amber-600' : 'text-muted-foreground'}`}>{n}/{max}</span>;
}

type Preview = 'social' | 'google';

export function MetaTags() {
  const [title, setTitle] = useState('');
  const [desc, setDesc] = useState('');
  const [url, setUrl] = useState('');
  const [image, setImage] = useState('');
  const [site, setSite] = useState('');
  const [twitter, setTwitter] = useState('');
  const [type, setType] = useState('website');
  const [preview, setPreview] = useState<Preview>('social');
  const [imgFailed, setImgFailed] = useState(false);

  const handle = twitter.trim() ? '@' + twitter.trim().replace(/^@+/, '').replace(/^https?:\/\/(www\.)?(twitter|x)\.com\//i, '') : '';

  const html = useMemo(() => {
    const t = title.trim(), d = desc.trim(), u = url.trim(), img = image.trim(), s = site.trim();
    const lines: string[] = [];
    lines.push('<!-- Primary -->');
    if (t) lines.push(`<title>${esc(t)}</title>`, `<meta name="title" content="${esc(t)}" />`);
    if (d) lines.push(`<meta name="description" content="${esc(d)}" />`);
    if (u) lines.push(`<link rel="canonical" href="${esc(u)}" />`);
    lines.push('', '<!-- Open Graph / Facebook / WhatsApp / LinkedIn -->');
    lines.push(`<meta property="og:type" content="${esc(type)}" />`);
    if (u) lines.push(`<meta property="og:url" content="${esc(u)}" />`);
    if (t) lines.push(`<meta property="og:title" content="${esc(t)}" />`);
    if (d) lines.push(`<meta property="og:description" content="${esc(d)}" />`);
    if (img) lines.push(`<meta property="og:image" content="${esc(img)}" />`, `<meta property="og:image:alt" content="${esc(t || s || 'Preview image')}" />`);
    if (s) lines.push(`<meta property="og:site_name" content="${esc(s)}" />`);
    lines.push('', '<!-- Twitter / X -->');
    lines.push(`<meta name="twitter:card" content="${img ? 'summary_large_image' : 'summary'}" />`);
    if (handle) lines.push(`<meta name="twitter:site" content="${esc(handle)}" />`, `<meta name="twitter:creator" content="${esc(handle)}" />`);
    if (u) lines.push(`<meta name="twitter:url" content="${esc(u)}" />`);
    if (t) lines.push(`<meta name="twitter:title" content="${esc(t)}" />`);
    if (d) lines.push(`<meta name="twitter:description" content="${esc(d)}" />`);
    if (img) lines.push(`<meta name="twitter:image" content="${esc(img)}" />`);
    return lines.join('\n');
  }, [title, desc, url, image, site, handle, type]);

  const host = hostOf(url.trim()) || 'example.com';
  const showImg = isHttpUrl(image.trim()) && !imgFailed;
  const warnings: string[] = [];
  if (url.trim() && !isHttpUrl(url.trim())) warnings.push('Page URL should be a full link starting with https://');
  if (image.trim() && !isHttpUrl(image.trim())) warnings.push('Image URL must be a full https:// link — relative paths don’t work for previews.');
  if (image.trim() && isHttpUrl(image.trim()) && imgFailed) warnings.push('The image could not be loaded in your browser — check the link is public.');

  const copy = async () => { await navigator.clipboard.writeText(html); toast.success('Meta tags copied'); };

  return (
    <div className="space-y-5">
      <ToolHeader icon={Tags} color={ACCENT} title="Meta Tag Generator" sub="SEO, Open Graph and Twitter tags for your page, with a live link preview." />

      <div className="grid gap-3 sm:grid-cols-2">
        <div className="sm:col-span-2">
          <div className="flex justify-between mb-1"><label htmlFor="mt-title" className="text-xs text-muted-foreground">Title</label><Counter n={title.length} max={60} /></div>
          <input id="mt-title" className={inputCls} value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Best Biryani in Lahore – Order Online" />
        </div>
        <div className="sm:col-span-2">
          <div className="flex justify-between mb-1"><label htmlFor="mt-desc" className="text-xs text-muted-foreground">Description</label><Counter n={desc.length} max={160} /></div>
          <textarea id="mt-desc" className={`${inputCls} min-h-[70px]`} value={desc} onChange={(e) => setDesc(e.target.value)} placeholder="One or two sentences that make people want to click." />
        </div>
        <div>
          <label htmlFor="mt-url" className="block text-xs text-muted-foreground mb-1">Page URL</label>
          <input id="mt-url" className={inputCls} value={url} onChange={(e) => setUrl(e.target.value)} placeholder="https://example.com/page" inputMode="url" />
        </div>
        <div>
          <label htmlFor="mt-img" className="block text-xs text-muted-foreground mb-1">Image URL (1200×630 is best)</label>
          <input id="mt-img" className={inputCls} value={image} onChange={(e) => { setImage(e.target.value); setImgFailed(false); }} placeholder="https://example.com/og.jpg" inputMode="url" />
        </div>
        <div>
          <label htmlFor="mt-site" className="block text-xs text-muted-foreground mb-1">Site name</label>
          <input id="mt-site" className={inputCls} value={site} onChange={(e) => setSite(e.target.value)} placeholder="My Shop" />
        </div>
        <div className="grid grid-cols-2 gap-2">
          <div>
            <label htmlFor="mt-tw" className="block text-xs text-muted-foreground mb-1">Twitter / X handle</label>
            <input id="mt-tw" className={inputCls} value={twitter} onChange={(e) => setTwitter(e.target.value)} placeholder="@myshop" />
          </div>
          <div>
            <label htmlFor="mt-type" className="block text-xs text-muted-foreground mb-1">Type</label>
            <select id="mt-type" className={inputCls} value={type} onChange={(e) => setType(e.target.value)}>
              <option value="website">website</option>
              <option value="article">article</option>
              <option value="product">product</option>
              <option value="profile">profile</option>
            </select>
          </div>
        </div>
      </div>

      {warnings.length > 0 && (
        <ul className="text-xs text-amber-700 bg-amber-400/10 border border-amber-400/20 rounded-lg px-3 py-2 space-y-1">
          {warnings.map((w) => <li key={w}>{w}</li>)}
        </ul>
      )}

      <div className="space-y-2">
        <div className="flex items-center justify-between gap-2">
          <p className="text-xs text-muted-foreground">Preview</p>
          <Chips<Preview> value={preview} onChange={setPreview} color={ACCENT} options={[{ v: 'social', label: 'Social card' }, { v: 'google', label: 'Google result' }]} />
        </div>
        {preview === 'social' ? (
          <div className="max-w-[520px] rounded-xl overflow-hidden border border-border bg-muted">
            <div className="aspect-[1.91/1] bg-black/40 flex items-center justify-center">
              {showImg ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={image.trim()} alt="" referrerPolicy="no-referrer" className="w-full h-full object-cover" onError={() => setImgFailed(true)} />
              ) : (
                <ImageIcon className="h-10 w-10 text-muted-foreground/80" aria-hidden />
              )}
            </div>
            <div className="p-3 space-y-0.5">
              <p className="text-[11px] uppercase tracking-wide text-muted-foreground">{host}</p>
              <p className="text-sm font-semibold text-foreground line-clamp-2">{title || 'Your page title'}</p>
              <p className="text-xs text-muted-foreground line-clamp-2">{desc || 'Your description shows here.'}</p>
            </div>
          </div>
        ) : (
          <div className="max-w-[600px] rounded-xl border border-border bg-white p-4">
            <div className="flex items-center gap-2 mb-1">
              <div className="h-7 w-7 rounded-full bg-gray-200 flex items-center justify-center text-[11px] font-semibold text-muted-foreground/80">{(site || host)[0]?.toUpperCase()}</div>
              <div className="leading-tight">
                <p className="text-sm text-foreground">{site || host}</p>
                <p className="text-xs text-muted-foreground/80 break-all">{url.trim() || `https://${host}`}</p>
              </div>
            </div>
            <p className="text-lg text-[#1a0dab] leading-snug truncate">{title || 'Your page title'}</p>
            <p className="text-sm text-foreground line-clamp-2">{desc ? (desc.length > 160 ? desc.slice(0, 157) + '…' : desc) : 'Your description shows here.'}</p>
          </div>
        )}
      </div>

      <div className="space-y-2">
        <div className="flex items-center justify-between">
          <p className="text-xs text-muted-foreground">Paste inside your page’s &lt;head&gt;</p>
          <button onClick={copy} className="flex items-center gap-2 px-3 py-1.5 rounded-lg text-xs font-medium text-white" style={{ backgroundColor: ACCENT }}><Copy className="h-3.5 w-3.5" />Copy tags</button>
        </div>
        <pre className="rounded-lg border border-border bg-muted p-3 text-xs text-foreground/80 font-mono whitespace-pre-wrap break-all max-h-96 overflow-auto">{html}</pre>
      </div>
    </div>
  );
}
