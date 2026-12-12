'use client';

import { useState, useEffect, useRef, useCallback } from 'react';
import { Code2, Copy, Trash2, ExternalLink } from 'lucide-react';
import { toast } from 'sonner';

const DEFAULT_HTML = `<!DOCTYPE html>
<html>
<head><meta charset="UTF-8"></head>
<body>
  <h1>Hello World</h1>
</body>
</html>`;

type EditorTab = 'html' | 'css' | 'js';

export function HtmlPreview() {
  const [html, setHtml] = useState(DEFAULT_HTML);
  const [css, setCss] = useState('');
  const [js, setJs] = useState('');
  const [activeEditor, setActiveEditor] = useState<EditorTab>('html');
  const [srcDoc, setSrcDoc] = useState('');
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const buildSrcDoc = useCallback((h: string, c: string, j: string) => {
    return `<style>${c}</style>${h}<script>${j}</script>`;
  }, []);

  useEffect(() => {
    if (debounceRef.current) clearTimeout(debounceRef.current);
    debounceRef.current = setTimeout(() => {
      setSrcDoc(buildSrcDoc(html, css, js));
    }, 300);
    return () => { if (debounceRef.current) clearTimeout(debounceRef.current); };
  }, [html, css, js, buildSrcDoc]);

  const handleCopyHtml = () => {
    navigator.clipboard.writeText(html).then(() => toast.success('HTML copied!')).catch(() => toast.error('Copy failed'));
  };

  const handleClearAll = () => {
    setHtml('');
    setCss('');
    setJs('');
    toast.success('Cleared all');
  };

  const handleOpenInNewTab = () => {
    const blob = new Blob([buildSrcDoc(html, css, js)], { type: 'text/html' });
    const url = URL.createObjectURL(blob);
    window.open(url, '_blank');
  };

  const editorTabs: { id: EditorTab; label: string }[] = [
    { id: 'html', label: 'HTML' },
    { id: 'css', label: 'CSS' },
    { id: 'js', label: 'JS' },
  ];

  const currentValue = activeEditor === 'html' ? html : activeEditor === 'css' ? css : js;
  const handleChange = (val: string) => {
    if (activeEditor === 'html') setHtml(val);
    else if (activeEditor === 'css') setCss(val);
    else setJs(val);
  };

  return (
    <div className="space-y-5">
      <h2 className="text-xl font-semibold text-foreground flex items-center gap-2">
        <Code2 className="h-5 w-5" style={{ color: 'rgb(234,179,8)' }} />
        HTML Preview
      </h2>

      {/* Buttons */}
      <div className="flex flex-wrap gap-2">
        <button
          onClick={handleCopyHtml}
          className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-sm font-medium bg-muted/50 border border-border text-foreground/80 hover:text-foreground hover:bg-muted transition-colors"
        >
          <Copy className="h-3.5 w-3.5" />
          Copy HTML
        </button>
        <button
          onClick={handleClearAll}
          className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-sm font-medium bg-muted/50 border border-border text-foreground/80 hover:text-foreground hover:bg-muted transition-colors"
        >
          <Trash2 className="h-3.5 w-3.5" />
          Clear All
        </button>
        <button
          onClick={handleOpenInNewTab}
          className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-sm font-medium bg-muted/50 border border-border text-foreground/80 hover:text-foreground hover:bg-muted transition-colors"
        >
          <ExternalLink className="h-3.5 w-3.5" />
          Open in New Tab
        </button>
      </div>

      {/* Split pane */}
      <div className="flex flex-col md:flex-row gap-4">
        {/* Editor pane */}
        <div className="w-full md:w-1/2 flex flex-col gap-2">
          {/* Editor tab buttons */}
          <div className="flex gap-1">
            {editorTabs.map(t => (
              <button
                key={t.id}
                onClick={() => setActiveEditor(t.id)}
                className="px-3 py-1.5 rounded-lg text-sm font-medium transition-colors"
                style={
                  activeEditor === t.id
                    ? { backgroundColor: 'rgb(234,179,8)', color: '#000' }
                    : { backgroundColor: 'hsl(var(--muted) / 0.5)', color: '#9ca3af' }
                }
              >
                {t.label}
              </button>
            ))}
          </div>
          <textarea
            value={currentValue}
            onChange={e => handleChange(e.target.value)}
            spellCheck={false}
            className="flex-1 min-h-[300px] w-full font-mono text-sm bg-muted/50 border border-border rounded-lg px-3 py-2 text-foreground resize-none focus:outline-none focus:border-primary"
            placeholder={activeEditor === 'html' ? '<!-- HTML here -->' : activeEditor === 'css' ? '/* CSS here */' : '// JS here'}
          />
        </div>

        {/* Preview pane */}
        <div className="w-full md:w-1/2">
          <div className="text-xs text-muted-foreground mb-2 font-medium uppercase tracking-wider">Preview</div>
          <iframe
            srcDoc={srcDoc}
            sandbox="allow-scripts"
            className="w-full rounded-lg border border-border bg-white"
            style={{ height: '300px' }}
            title="HTML Preview"
          />
        </div>
      </div>
    </div>
  );
}
