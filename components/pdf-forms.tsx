'use client';

import { useState } from 'react';
import {
  PDFDocument, PDFTextField, PDFCheckBox, PDFDropdown, PDFOptionList, PDFRadioGroup, PDFSignature, PDFButton, PDFName, PDFBool,
  type PDFField,
} from 'pdf-lib';
import { ClipboardList, Download, X, Info, RotateCcw } from 'lucide-react';
import { toast } from 'sonner';
import { ToolHeader, DropZone, ActionButton, inputCls, downloadBlob } from './tool-ui';
import { isPdfFile, readBytes, openPdfLib, pdfBlob, baseName } from '@/lib/pdf-client';

const ACCENT = '#14b8a6';

type Kind = 'text' | 'checkbox' | 'dropdown' | 'list' | 'radio';
interface FieldInfo {
  name: string; label: string; kind: Kind; readOnly: boolean; page: number | null;
  options?: string[]; multiline?: boolean; maxLength?: number; multi?: boolean; editable?: boolean;
}
type Value = string | boolean | string[];

const prettify = (n: string) => {
  const last = n.split('.').pop() || n;
  return last.replace(/\[\d+\]$/, '').replace(/[_-]+/g, ' ').replace(/([a-z])([A-Z])/g, '$1 $2').trim() || n;
};

function describe(doc: PDFDocument): { fields: FieldInfo[]; values: Record<string, Value>; skipped: number } {
  const form = doc.getForm();
  const pageIdx = new Map<string, number>();
  doc.getPages().forEach((p, i) => pageIdx.set(p.ref.toString(), i + 1));
  const fields: FieldInfo[] = [];
  const values: Record<string, Value> = {};
  let skipped = 0;
  form.getFields().forEach((f: PDFField) => {
    const name = f.getName();
    let page: number | null = null;
    try {
      const w = f.acroField.getWidgets()[0];
      const pref = w?.P();
      if (pref) page = pageIdx.get(pref.toString()) ?? null;
    } catch { /* ignore */ }
    const base = { name, label: prettify(name), readOnly: f.isReadOnly(), page };
    if (f instanceof PDFTextField) {
      fields.push({ ...base, kind: 'text', multiline: f.isMultiline(), maxLength: f.getMaxLength() });
      values[name] = f.getText() || '';
    } else if (f instanceof PDFCheckBox) {
      fields.push({ ...base, kind: 'checkbox' });
      values[name] = f.isChecked();
    } else if (f instanceof PDFDropdown) {
      fields.push({ ...base, kind: 'dropdown', options: f.getOptions(), editable: f.isEditable() });
      values[name] = f.getSelected()[0] || '';
    } else if (f instanceof PDFOptionList) {
      fields.push({ ...base, kind: 'list', options: f.getOptions(), multi: f.isMultiselect() });
      values[name] = f.getSelected();
    } else if (f instanceof PDFRadioGroup) {
      fields.push({ ...base, kind: 'radio', options: f.getOptions() });
      values[name] = f.getSelected() || '';
    } else if (f instanceof PDFSignature || f instanceof PDFButton) {
      skipped++;
    } else skipped++;
  });
  return { fields, values, skipped };
}

export function PdfForms() {
  const [file, setFile] = useState<{ name: string; bytes: Uint8Array; xfa: boolean } | null>(null);
  const [fields, setFields] = useState<FieldInfo[]>([]);
  const [values, setValues] = useState<Record<string, Value>>({});
  const [initial, setInitial] = useState<Record<string, Value>>({});
  const [skipped, setSkipped] = useState(0);
  const [flatten, setFlatten] = useState(false);
  const [busy, setBusy] = useState(false);

  const open = async (f: File) => {
    if (!isPdfFile(f)) { toast.error('Please choose a PDF'); return; }
    try {
      const bytes = await readBytes(f);
      const doc = await openPdfLib(bytes);
      const d = describe(doc);
      setFile({ name: f.name, bytes, xfa: doc.getForm().hasXFA() });
      setFields(d.fields); setValues(d.values); setInitial(d.values); setSkipped(d.skipped);
    } catch (e: any) { toast.error(e.message || 'Could not read the form'); }
  };

  const setV = (n: string, v: Value) => setValues((p) => ({ ...p, [n]: v }));

  const save = async () => {
    if (!file) return;
    setBusy(true);
    try {
      const doc = await openPdfLib(file.bytes);
      const form = doc.getForm();
      if (form.hasXFA()) form.deleteXFA(); // otherwise XFA-aware viewers ignore the filled AcroForm values
      for (const fi of fields) {
        if (fi.readOnly) continue;
        const f = form.getFieldMaybe(fi.name);
        const v = values[fi.name];
        if (!f) continue;
        if (f instanceof PDFTextField) {
          const s = String(v ?? '');
          f.setText(fi.maxLength ? s.slice(0, fi.maxLength) : s);
        } else if (f instanceof PDFCheckBox) { if (v) f.check(); else f.uncheck(); }
        else if (f instanceof PDFDropdown) { if (v) f.select(String(v)); else f.clear(); }
        else if (f instanceof PDFOptionList) { const arr = (v as string[]) || []; if (arr.length) f.select(arr); else f.clear(); }
        else if (f instanceof PDFRadioGroup) { if (v) f.select(String(v)); else f.clear(); }
      }
      let bytes: Uint8Array;
      try {
        if (flatten) form.flatten();
        bytes = await doc.save();
      } catch (e: any) {
        if (!/encode|WinAnsi|cannot/i.test(String(e?.message))) throw e;
        if (flatten) throw new Error('Some text uses characters (e.g. Urdu) the form’s built-in font can’t draw, so it can’t be flattened. Untick “Flatten” and try again.');
        // let the PDF viewer draw the field appearances itself
        form.acroForm.dict.set(PDFName.of('NeedAppearances'), PDFBool.True);
        bytes = await doc.save({ updateFieldAppearances: false });
        toast.info('Some characters need the PDF viewer to draw them — open the file in a full PDF reader to see them.');
      }
      downloadBlob(pdfBlob(bytes), `${baseName(file.name)}-filled.pdf`);
      toast.success(flatten ? 'Filled & flattened PDF downloaded' : 'Filled PDF downloaded');
    } catch (e: any) { toast.error(e.message || 'Could not save the form'); } finally { setBusy(false); }
  };

  const reset = () => setValues(initial);

  return (
    <div className="space-y-5">
      <ToolHeader icon={ClipboardList} color={ACCENT} title="Fill PDF Form" sub="Open a PDF form, fill its fields here, and download it — optionally flattened so it can’t be changed." />

      {!file ? (
        <DropZone accept=".pdf,application/pdf" onFiles={(f) => open(f[0])} color={ACCENT} label="Choose a PDF form" />
      ) : (
        <div className="flex items-center gap-3 rounded-lg border border-border bg-muted/50 px-3 py-2">
          <span className="text-sm text-foreground/80 flex-1 truncate">{file.name} · {fields.length} field{fields.length !== 1 ? 's' : ''}</span>
          <button onClick={() => { setFile(null); setFields([]); }} className="text-muted-foreground hover:text-foreground" aria-label="Remove PDF"><X className="h-4 w-4" /></button>
        </div>
      )}

      {file && fields.length === 0 && (
        <div className="rounded-lg border border-border bg-muted/50 p-4 text-sm text-foreground/80 space-y-1">
          <p className="font-medium text-foreground">This PDF has no fillable form fields.</p>
          <p className="text-muted-foreground">It may be a scanned or “flat” form. You can still type on top of it with the PDF Editor tool, or sign it with Sign PDF.</p>
        </div>
      )}

      {file && fields.length > 0 && (
        <>
          {(file.xfa || skipped > 0) && (
            <p className="flex gap-2 text-xs text-muted-foreground rounded-lg border border-border bg-muted/50 p-3">
              <Info className="h-4 w-4 shrink-0" />
              <span>
                {file.xfa && 'This form also contains XFA (Adobe LiveCycle) data; it will be removed so your values show in every viewer. '}
                {skipped > 0 && `${skipped} button/signature field${skipped > 1 ? 's are' : ' is'} not shown.`}
              </span>
            </p>
          )}

          <form className="grid sm:grid-cols-2 gap-x-4 gap-y-3" onSubmit={(e) => { e.preventDefault(); save(); }}>
            {fields.map((f) => {
              const id = `ff-${f.name.replace(/[^a-z0-9]/gi, '_')}`;
              const hint = (
                <span className="text-muted-foreground/80">{f.page ? ` · p.${f.page}` : ''}{f.readOnly ? ' · read-only' : ''}</span>
              );
              const wide = f.kind === 'radio' || (f.kind === 'text' && f.multiline) || f.kind === 'list';
              return (
                <div key={f.name} className={wide ? 'sm:col-span-2' : ''}>
                  {f.kind === 'checkbox' ? (
                    <label htmlFor={id} className="flex items-center gap-2 text-sm text-foreground/80 py-2">
                      <input id={id} type="checkbox" className="h-4 w-4 accent-teal-500" disabled={f.readOnly} checked={!!values[f.name]} onChange={(e) => setV(f.name, e.target.checked)} />
                      {f.label}{hint}
                    </label>
                  ) : f.kind === 'radio' ? (
                    <fieldset className="space-y-1">
                      <legend className="text-xs text-muted-foreground mb-1">{f.label}{hint}</legend>
                      <div className="flex flex-wrap gap-x-4 gap-y-1">
                        {f.options!.map((o) => (
                          <label key={o} className="flex items-center gap-1.5 text-sm text-foreground/80">
                            <input type="radio" name={id} className="accent-teal-500" disabled={f.readOnly} checked={values[f.name] === o} onChange={() => setV(f.name, o)} />{o}
                          </label>
                        ))}
                        <button type="button" className="text-xs text-muted-foreground hover:text-foreground/80" onClick={() => setV(f.name, '')}>clear</button>
                      </div>
                    </fieldset>
                  ) : (
                    <label htmlFor={id} className="block text-xs text-muted-foreground space-y-1">
                      <span>{f.label}{hint}</span>
                      {f.kind === 'text' && (f.multiline
                        ? <textarea id={id} dir="auto" className={`${inputCls} min-h-[80px]`} disabled={f.readOnly} maxLength={f.maxLength} value={String(values[f.name] ?? '')} onChange={(e) => setV(f.name, e.target.value)} />
                        : <input id={id} dir="auto" className={inputCls} disabled={f.readOnly} maxLength={f.maxLength} value={String(values[f.name] ?? '')} onChange={(e) => setV(f.name, e.target.value)} />)}
                      {f.kind === 'dropdown' && (f.editable ? (
                        <>
                          <input id={id} list={`${id}-l`} className={inputCls} disabled={f.readOnly} value={String(values[f.name] ?? '')} onChange={(e) => setV(f.name, e.target.value)} />
                          <datalist id={`${id}-l`}>{f.options!.map((o) => <option key={o} value={o} />)}</datalist>
                        </>
                      ) : (
                        <select id={id} className={`${inputCls} bg-card`} disabled={f.readOnly} value={String(values[f.name] ?? '')} onChange={(e) => setV(f.name, e.target.value)}>
                          <option value="">—</option>
                          {f.options!.map((o) => <option key={o} value={o}>{o}</option>)}
                        </select>
                      ))}
                      {f.kind === 'list' && (
                        <select id={id} multiple={f.multi} size={Math.min(5, Math.max(2, f.options!.length))} className={`${inputCls} bg-card`} disabled={f.readOnly}
                          value={f.multi ? (values[f.name] as string[]) : ((values[f.name] as string[])[0] || '')}
                          onChange={(e) => setV(f.name, Array.from(e.target.selectedOptions).map((o) => o.value))}>
                          {f.options!.map((o) => <option key={o} value={o}>{o}</option>)}
                        </select>
                      )}
                    </label>
                  )}
                </div>
              );
            })}
            <button type="submit" className="hidden" aria-hidden tabIndex={-1} />
          </form>

          <div className="flex flex-wrap items-center gap-4">
            <label className="flex items-center gap-2 text-sm text-foreground/80">
              <input type="checkbox" className="h-4 w-4 accent-teal-500" checked={flatten} onChange={(e) => setFlatten(e.target.checked)} />
              Flatten (turn fields into plain text — can’t be edited later)
            </label>
            <button onClick={reset} className="ml-auto flex items-center gap-1.5 text-xs text-muted-foreground hover:text-foreground"><RotateCcw className="h-3.5 w-3.5" />Reset values</button>
          </div>

          <ActionButton onClick={save} busy={busy} busyText="Saving…" color={ACCENT}><Download className="h-4 w-4" />Download filled PDF</ActionButton>
        </>
      )}
    </div>
  );
}
