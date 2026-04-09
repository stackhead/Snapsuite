'use client';

import { useState } from 'react';
import { Braces } from 'lucide-react';

const ACCENT = 'rgb(234,179,8)';

export function JsonFormatter() {
  const [input, setInput] = useState('');
  const [output, setOutput] = useState('');
  const [error, setError] = useState('');
  const [copied, setCopied] = useState(false);

  const parse = () => {
    try {
      const parsed = JSON.parse(input);
      setError('');
      return parsed;
    } catch (e) {
      setError((e as Error).message);
      setOutput('');
      return null;
    }
  };

  const handleFormat = () => {
    const parsed = parse();
    if (parsed !== null) setOutput(JSON.stringify(parsed, null, 2));
  };

  const handleMinify = () => {
    const parsed = parse();
    if (parsed !== null) setOutput(JSON.stringify(parsed));
  };

  const handleCopy = async () => {
    if (!output) return;
    await navigator.clipboard.writeText(output);
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  };

  return (
    <div className="space-y-5">
      <div>
        <h2 className="text-xl font-semibold text-white flex items-center gap-2">
          <Braces className="h-5 w-5" style={{ color: ACCENT }} />
          JSON Formatter
        </h2>
        <p className="text-sm text-gray-400 mt-1">Format, minify and inspect JSON.</p>
      </div>

      <div className="relative">
        <textarea
          value={input}
          onChange={e => { setInput(e.target.value); setError(''); }}
          rows={8}
          placeholder="Paste JSON here…"
          className="w-full bg-white/5 border border-white/10 rounded-lg px-3 py-2 text-sm text-white placeholder-gray-500 focus:outline-none transition-colors resize-none font-mono pr-16"
          onFocus={e => (e.currentTarget.style.borderColor = `${ACCENT}40`)}
          onBlur={e => (e.currentTarget.style.borderColor = '')}
        />
        {input && (
          <button
            onClick={() => { setInput(''); setOutput(''); setError(''); }}
            className="absolute top-2 right-2 text-xs px-2 py-1 rounded text-gray-400 hover:text-white hover:bg-white/10 transition-colors"
          >
            Clear
          </button>
        )}
      </div>

      {error && (
        <p className="text-xs text-red-400 bg-red-400/10 border border-red-400/20 rounded-lg px-3 py-2">{error}</p>
      )}

      <div className="flex gap-2">
        <button
          onClick={handleFormat}
          className="px-4 py-2 rounded-lg text-sm font-medium text-white transition-opacity hover:opacity-90"
          style={{ backgroundColor: ACCENT }}
        >
          Format
        </button>
        <button
          onClick={handleMinify}
          className="px-4 py-2 rounded-lg text-sm font-medium text-white transition-opacity hover:opacity-90 bg-white/10 hover:bg-white/15"
        >
          Minify
        </button>
        <button
          onClick={handleCopy}
          disabled={!output}
          className="px-4 py-2 rounded-lg text-sm font-medium text-white transition-opacity hover:opacity-90 bg-white/10 hover:bg-white/15 disabled:opacity-30"
        >
          {copied ? 'Copied!' : 'Copy Output'}
        </button>
      </div>

      {output && (
        <textarea
          readOnly
          value={output}
          rows={10}
          className="w-full bg-white/5 border border-white/10 rounded-lg px-3 py-2 text-sm text-white font-mono text-xs focus:outline-none resize-none"
        />
      )}
    </div>
  );
}
