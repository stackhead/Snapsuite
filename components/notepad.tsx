'use client';

import { useState, useEffect } from 'react';
import { StickyNote, Plus, Trash2 } from 'lucide-react';

interface Note {
  id: number;
  title: string;
  body: string;
  updated: number;
}

const KEY = 'snapkit_notes';

export function Notepad() {
  const [notes, setNotes] = useState<Note[]>([]);
  const [activeId, setActiveId] = useState<number | null>(null);

  useEffect(() => {
    try {
      const stored: Note[] = JSON.parse(localStorage.getItem(KEY) || '[]');
      setNotes(stored);
      if (stored.length) setActiveId(stored[0].id);
    } catch {}
  }, []);

  const save = (updated: Note[]) => {
    setNotes(updated);
    localStorage.setItem(KEY, JSON.stringify(updated));
  };

  const newNote = () => {
    const note: Note = { id: Date.now(), title: 'New Note', body: '', updated: Date.now() };
    const updated = [note, ...notes];
    save(updated);
    setActiveId(note.id);
  };

  const deleteNote = (id: number) => {
    const updated = notes.filter(n => n.id !== id);
    save(updated);
    setActiveId(updated[0]?.id ?? null);
  };

  const updateNote = (id: number, field: 'title' | 'body', value: string) => {
    save(notes.map(n => n.id === id ? { ...n, [field]: value, updated: Date.now() } : n));
  };

  const active = notes.find(n => n.id === activeId);

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-xl font-semibold text-foreground flex items-center gap-2">
            <StickyNote className="h-5 w-5 text-yellow-600" />
            Quick Notes
          </h2>
          <p className="text-sm text-muted-foreground mt-1">Saved locally in your browser</p>
        </div>
        <button
          onClick={newNote}
          className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-sm font-medium text-yellow-700 bg-yellow-500/15 border border-yellow-500/25 hover:bg-yellow-500/25 transition-colors"
        >
          <Plus className="h-4 w-4" /> New
        </button>
      </div>

      {notes.length === 0 ? (
        <div className="text-center py-12 text-muted-foreground">
          <StickyNote className="h-10 w-10 mx-auto mb-2 opacity-30" />
          <p className="text-sm">No notes yet</p>
          <button onClick={newNote} className="mt-3 text-yellow-600 text-sm hover:underline">
            Create your first note
          </button>
        </div>
      ) : (
        <div className="flex gap-3" style={{ height: '320px' }}>
          {/* Sidebar list */}
          <div className="w-36 shrink-0 space-y-1 overflow-y-auto scrollbar-none">
            {notes.map(n => (
              <button
                key={n.id}
                onClick={() => setActiveId(n.id)}
                className={`w-full text-left px-2.5 py-2 rounded-lg text-xs transition-colors ${
                  activeId === n.id
                    ? 'bg-yellow-500/15 text-yellow-700 border border-yellow-500/25'
                    : 'text-muted-foreground hover:bg-muted/50 border border-transparent'
                }`}
              >
                <p className="font-medium truncate">{n.title || 'Untitled'}</p>
                <p className="text-muted-foreground/80 truncate mt-0.5">{n.body.substring(0, 28) || '…'}</p>
              </button>
            ))}
          </div>

          {/* Editor */}
          {active && (
            <div className="flex-1 flex flex-col gap-2 min-w-0">
              <div className="flex gap-2 items-center">
                <input
                  className="flex-1 bg-muted/50 border border-border rounded-lg px-3 py-1.5 text-sm text-foreground focus:outline-none focus:border-yellow-500/40 transition-colors"
                  value={active.title}
                  onChange={e => updateNote(active.id, 'title', e.target.value)}
                  placeholder="Title"
                />
                <button
                  onClick={() => deleteNote(active.id)}
                  className="text-muted-foreground/80 hover:text-red-600 transition-colors p-1"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
              <textarea
                className="flex-1 bg-muted/50 border border-border rounded-lg px-3 py-2.5 text-sm text-foreground placeholder:text-muted-foreground focus:outline-none focus:border-yellow-500/40 resize-none transition-colors"
                value={active.body}
                onChange={e => updateNote(active.id, 'body', e.target.value)}
                placeholder="Start typing…"
              />
              <p className="text-xs text-muted-foreground/80 text-right">
                {active.body.split(/\s+/).filter(Boolean).length} words · {active.body.length} chars
              </p>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
