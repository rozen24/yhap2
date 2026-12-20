'use client';
/* eslint-disable @typescript-eslint/no-explicit-any */
import { useState, type ReactNode } from 'react';
import { Button, Field } from '@/components/ui';
import { useLang } from '@/lib/i18n';
import { ImageField } from './media';

/** A starter set of icons: click one, or type or paste any emoji. */
const EMOJI = ['📚', '💬', '🤝', '💪', '🏆', '📢', '🌟', '🌱', '🎯', '📝', '✔️', '🔑', '🎓', '✅', '🏅', '🤲', '🎖️', '❤️', '🚀', '👥', '👨', '👩', '🧑‍🤝‍🧑', '📈', '📉', '📞', '✉️', '🏥', '💊', '🩺', '🧠', '🥗', '🏃', '🛡️', '🌍', '📅', '🔔', '💡', '⭐', '🔍', '📍', '🧑‍🎓', '🏛️', '🌐', '📖', '🧪', '🍎', '💧', '🧼', '😷'];

export function IconField({ label, value, onChange }: { label: string; value: string; onChange: (v: string) => void }) {
  const { t } = useLang();
  const [open, setOpen] = useState(false);
  return (
    <div className="y-field">
      <span className="y-field__label">{label}</span>
      <div className="y-row">
        <span className="adm-icon-preview" aria-hidden>{value || '·'}</span>
        <input className="y-input" style={{ width: 120 }} value={value} maxLength={16} placeholder="🌟" onChange={(e) => onChange(e.target.value)} />
        <Button type="button" variant="soft" className="y-btn--sm" onClick={() => setOpen((o) => !o)}>{open ? t('বন্ধ', 'Close') : t('আইকন বাছুন', 'Pick an icon')}</Button>
        {value ? <Button type="button" variant="ghost" className="y-btn--sm" onClick={() => onChange('')}>{t('সরান', 'Remove')}</Button> : null}
      </div>
      {open ? (
        <div className="adm-emoji">
          {EMOJI.map((e) => <button type="button" key={e} className={e === value ? 'is-on' : ''} onClick={() => { onChange(e); setOpen(false); }}>{e}</button>)}
        </div>
      ) : null}
    </div>
  );
}

/** The project's own colours, plus any colour you like. */
const PALETTE = ['#1CABE2', '#00689D', '#0D47A1', '#00838F', '#00897B', '#2E7D32', '#80BD41', '#F57F17', '#FFC20E', '#F57C00', '#C62828', '#6A1B9A', '#7B1FA2', '#EC407A', '#00C9B1'];
export function ColorField({ label, value, onChange }: { label: string; value: string; onChange: (v: string) => void }) {
  return (
    <div className="y-field">
      <span className="y-field__label">{label}</span>
      <div className="y-row">
        <input type="color" className="adm-color" value={/^#[0-9a-fA-F]{6}$/.test(value) ? value : '#1CABE2'} onChange={(e) => onChange(e.target.value.toUpperCase())} />
        <input className="y-input" style={{ width: 110 }} value={value} placeholder="#1CABE2" maxLength={9} onChange={(e) => onChange(e.target.value)} />
      </div>
      <div className="adm-swatches">{PALETTE.map((c) => <button type="button" key={c} style={{ background: c }} className={c.toLowerCase() === value.toLowerCase() ? 'is-on' : ''} aria-label={c} onClick={() => onChange(c)} />)}</div>
    </div>
  );
}

/** A list of "label + number" rows, for chart data. */
export function RowsEditor({ rows, onChange, labelText, valueText }: { rows: Array<{ label: string; value: number }>; onChange: (r: Array<{ label: string; value: number }>) => void; labelText: string; valueText: string }) {
  const { t } = useLang();
  const set = (i: number, patch: Partial<{ label: string; value: number }>) => onChange(rows.map((r, k) => (k === i ? { ...r, ...patch } : r)));
  return (
    <div className="adm-rows">
      {rows.map((r, i) => (
        <div className="adm-rows__row" key={i}>
          <input className="y-input" placeholder={labelText} value={r.label} onChange={(e) => set(i, { label: e.target.value })} />
          <input className="y-input" type="number" placeholder={valueText} value={Number.isFinite(r.value) ? r.value : 0} onChange={(e) => set(i, { value: Number(e.target.value) })} />
          <button type="button" className="y-modal__x" aria-label="Remove row" onClick={() => onChange(rows.filter((_, k) => k !== i))}>×</button>
        </div>
      ))}
      <Button type="button" variant="ghost" className="y-btn--sm" onClick={() => onChange([...rows, { label: '', value: 0 }])}>+ {t('সারি যোগ', 'Add row')}</Button>
    </div>
  );
}

export type FieldKind = 'text' | 'area' | 'link' | 'image' | 'icon' | 'color' | 'select' | 'check' | 'number';
export interface FieldSpec {
  /** Where the value lives: "title" (titleBn/titleEn when bi), "settings.columns", "data.phone". */
  path: string;
  kind: FieldKind;
  label: string;
  /** Shown twice: Bengali and English. */
  bi?: boolean;
  hint?: string;
  options?: Array<[string, string]>;
  /** Only show the field when this holds. */
  showIf?: (draft: any, parent?: any) => boolean;
}

export const getPath = (o: any, path: string) => path.split('.').reduce((a, k) => (a == null ? a : a[k]), o);
export const setPath = (o: any, path: string, value: unknown): any => {
  const [head, ...rest] = path.split('.');
  return { ...o, [head]: rest.length ? setPath(o?.[head] ?? {}, rest.join('.'), value) : value };
};

function One({ f, value, onChange, label }: { f: FieldSpec; value: any; onChange: (v: any) => void; label: ReactNode }) {
  switch (f.kind) {
    case 'area': return <Field label={label} hint={f.hint}><textarea className="y-input" rows={5} value={value ?? ''} onChange={(e) => onChange(e.target.value)} /></Field>;
    case 'image': return <ImageField label={String(label)} value={value ?? ''} onChange={onChange} hint={f.hint} />;
    case 'icon': return <IconField label={String(label)} value={value ?? ''} onChange={onChange} />;
    case 'color': return <ColorField label={String(label)} value={value ?? ''} onChange={onChange} />;
    case 'select': return <Field label={label} hint={f.hint}><select className="y-input" value={value ?? f.options?.[0]?.[0]} onChange={(e) => onChange(e.target.value)}>{f.options?.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></Field>;
    case 'check': return <label className="y-check"><input type="checkbox" checked={!!value} onChange={(e) => onChange(e.target.checked)} /><span>{label}{f.hint ? <small className="y-muted"> · {f.hint}</small> : null}</span></label>;
    case 'number': return <Field label={label} hint={f.hint}><input className="y-input" type="number" value={value ?? ''} onChange={(e) => onChange(e.target.value === '' ? '' : Number(e.target.value))} /></Field>;
    default: return <Field label={label} hint={f.hint}><input className="y-input" value={value ?? ''} placeholder={f.kind === 'link' ? '#about · /register · https://…' : undefined} onChange={(e) => onChange(e.target.value)} /></Field>;
  }
}

/** Renders one described field, in both languages when it is bilingual. */
export function FieldInput({ f, draft, onChange, parent }: { f: FieldSpec; draft: any; onChange: (next: any) => void; parent?: any }) {
  if (f.showIf && !f.showIf(draft, parent)) return null;
  if (f.bi) {
    return (
      <div className="adm-bi">
        <One f={f} label={`${f.label} · বাংলা`} value={getPath(draft, `${f.path}Bn`)} onChange={(v) => onChange(setPath(draft, `${f.path}Bn`, v))} />
        <One f={f} label={`${f.label} · English`} value={getPath(draft, `${f.path}En`)} onChange={(v) => onChange(setPath(draft, `${f.path}En`, v))} />
      </div>
    );
  }
  return <One f={f} label={f.label} value={getPath(draft, f.path)} onChange={(v) => onChange(setPath(draft, f.path, v))} />;
}
