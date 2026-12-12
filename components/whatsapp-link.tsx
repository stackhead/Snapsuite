'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { MessageCircle, Copy, Download, ExternalLink } from 'lucide-react';
import QRCode from 'qrcode';
import { toast } from 'sonner';
import { ToolHeader, inputCls } from './tool-ui';

const ACCENT = 'rgb(37,211,102)';

// Turns "0324-1234567" / "+92 324 1234567" into "923241234567"
function normalizePhone(raw: string, cc: string) {
  let d = raw.replace(/\D/g, '');
  if (!d) return '';
  if (d.startsWith('00')) d = d.slice(2);
  if (d.startsWith('0')) d = cc + d.slice(1);
  return d;
}

export function WhatsappLink() {
  const [phone, setPhone] = useState('');
  const [cc, setCc] = useState('92');
  const [message, setMessage] = useState('');
  const [ref, setRef] = useState('');
  const canvasRef = useRef<HTMLCanvasElement>(null);

  const number = normalizePhone(phone, cc);
  const fullMsg = [message.trim(), ref.trim() ? `(Ref: ${ref.trim().toUpperCase()})` : ''].filter(Boolean).join(' ');
  const link = useMemo(
    () => (number ? `https://wa.me/${number}${fullMsg ? `?text=${encodeURIComponent(fullMsg)}` : ''}` : ''),
    [number, fullMsg]
  );

  useEffect(() => {
    if (!link || !canvasRef.current) return;
    QRCode.toCanvas(canvasRef.current, link, { width: 220, margin: 2, color: { dark: '#ffffff', light: '#111827' } }).catch(() => {});
  }, [link]);

  const copy = async () => { await navigator.clipboard.writeText(link); toast.success('Link copied'); };
  const downloadQr = () => canvasRef.current?.toBlob((b) => {
    if (!b) return;
    const a = document.createElement('a');
    a.href = URL.createObjectURL(b);
    a.download = `whatsapp${ref ? '-' + ref.toLowerCase() : ''}-qr.png`;
    a.click();
  });

  return (
    <div className="space-y-5">
      <ToolHeader icon={MessageCircle} color={ACCENT} title="WhatsApp Link Maker" sub="Click-to-chat link + QR with a pre-filled message. Add a ref code to see who sent the customer." />

      <div className="grid grid-cols-[90px_1fr] gap-2">
        <input className={inputCls} value={cc} onChange={(e) => setCc(e.target.value.replace(/\D/g, ''))} placeholder="92" title="Country code" />
        <input className={inputCls} value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="WhatsApp number e.g. 0324-1234567" />
      </div>
      <textarea className={`${inputCls} min-h-[80px]`} value={message} onChange={(e) => setMessage(e.target.value)} placeholder="Pre-filled message e.g. Assalam o Alaikum, mujhe doctor se baat karni hai" />
      <input className={inputCls} value={ref} onChange={(e) => setRef(e.target.value.replace(/\s/g, ''))} placeholder="Ref code (optional) e.g. HAMMAD" />

      {link ? (
        <div className="space-y-4">
          <div className="rounded-lg bg-muted/50 border border-border p-3">
            <p className="text-xs text-muted-foreground mb-1">Your link</p>
            <p className="text-sm text-foreground break-all font-mono">{link}</p>
            {fullMsg && <p className="text-xs text-muted-foreground mt-2">Message they will send: <span className="text-foreground/80">{fullMsg}</span></p>}
          </div>
          <div className="flex flex-wrap gap-2">
            <button onClick={copy} className="flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium text-white" style={{ backgroundColor: ACCENT }}><Copy className="h-4 w-4" />Copy link</button>
            <a href={link} target="_blank" rel="noreferrer" className="flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium text-foreground/80 bg-muted hover:bg-muted"><ExternalLink className="h-4 w-4" />Test it</a>
            <button onClick={downloadQr} className="flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium text-foreground/80 bg-muted hover:bg-muted"><Download className="h-4 w-4" />QR PNG</button>
          </div>
          <div className="flex justify-center"><canvas ref={canvasRef} className="rounded-xl border border-border" /></div>
        </div>
      ) : (
        <p className="text-xs text-muted-foreground">Enter a number to get the link.</p>
      )}
    </div>
  );
}
