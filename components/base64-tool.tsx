'use client';

import { useState } from 'react';
import { Binary, ArrowLeftRight } from 'lucide-react';

const ACCENT = 'rgb(168,85,247)';

export function Base64Tool() {
  const [plain, setPlain] = useState('');
  const [encoded, setEncoded] = useState('');
  const [decodeError, setDecodeError] = useState('');
  const [copiedPlain, setCopiedPlain] = useState(false);
  const [copiedEncoded, setCopiedEncoded] = useState(false);

  const handlePlainChange = (val: string) => {
    setPlain(val);
    setDecodeError('');
    try {
      setEncoded(btoa(unescape(encodeURIComponent(val))));
    } catch {
      setEncoded('');
    }
  };

  const handleEncodedChange = (val: string) => {
    setEncoded(val);
    setDecodeError('');
    try {
      setPlain(decodeURIComponent(escape(atob(val))));
    } catch {
      setDecodeError('Invalid Base64 input');
      setPlain('');
    }
  };

  const handleSwap = () => {
    const tmp = plain;
    handlePlainChange(encoded);
    setEncoded(tmp);
  };

  const copyPlain = async () => {
    await navigator.clipboard.writeText(plain);
    setCopiedPlain(true);
    setTimeout(() => setCopiedPlain(false), 1500);
  };

  const copyEncoded = async () => {
    await navigator.clipboard.writeText(encoded);
    setCopiedEncoded(true);
    setTimeout(() => setCopiedEncoded(false), 1500);
  };

  const textareaClass =
    'w-full bg-muted/50 border border-border rounded-lg px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground focus:outline-none transition-colors resize-none font-mono text-xs';

  return (
    <div className="space-y-5">
      <div>
        <h2 className="text-xl font-semibold text-foreground flex items-center gap-2">
          <Binary className="h-5 w-5" style={{ color: ACCENT }} />
          Base64 Encoder / Decoder
        </h2>
        <p className="text-sm text-muted-foreground mt-1">Encode and decode Base64 instantly.</p>
      </div>

      <div className="flex flex-col md:flex-row gap-4 items-start">
        {/* Plain text panel */}
        <div className="flex-1 space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-muted-foreground uppercase tracking-wider">Plain Text</span>
            <button
              onClick={copyPlain}
              disabled={!plain}
              className="text-xs px-2 py-1 rounded text-muted-foreground hover:text-foreground hover:bg-muted transition-colors disabled:opacity-30"
            >
              {copiedPlain ? 'Copied!' : 'Copy'}
            </button>
          </div>
          <textarea
            value={plain}
            onChange={e => handlePlainChange(e.target.value)}
            rows={7}
            placeholder="Enter plain text…"
            className={textareaClass}
            onFocus={e => (e.currentTarget.style.borderColor = `${ACCENT}40`)}
            onBlur={e => (e.currentTarget.style.borderColor = '')}
          />
        </div>

        {/* Swap button */}
        <div className="flex md:flex-col items-center justify-center pt-0 md:pt-7">
          <button
            onClick={handleSwap}
            className="p-2 rounded-lg bg-muted/50 border border-border text-muted-foreground hover:text-foreground hover:bg-muted transition-colors"
            title="Swap panels"
          >
            <ArrowLeftRight className="h-4 w-4" />
          </button>
        </div>

        {/* Base64 panel */}
        <div className="flex-1 space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-muted-foreground uppercase tracking-wider">Base64</span>
            <button
              onClick={copyEncoded}
              disabled={!encoded}
              className="text-xs px-2 py-1 rounded text-muted-foreground hover:text-foreground hover:bg-muted transition-colors disabled:opacity-30"
            >
              {copiedEncoded ? 'Copied!' : 'Copy'}
            </button>
          </div>
          <textarea
            value={encoded}
            onChange={e => handleEncodedChange(e.target.value)}
            rows={7}
            placeholder="Enter Base64…"
            className={textareaClass}
            onFocus={e => (e.currentTarget.style.borderColor = `${ACCENT}40`)}
            onBlur={e => (e.currentTarget.style.borderColor = '')}
          />
          {decodeError && (
            <p className="text-xs text-red-600 bg-red-400/10 border border-red-400/20 rounded-lg px-2 py-1">{decodeError}</p>
          )}
        </div>
      </div>
    </div>
  );
}
