'use client';
/* eslint-disable @typescript-eslint/no-explicit-any */
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { FieldInput, RowsEditor, type FieldSpec } from '@/components/admin/fields';
import { SPECS, newItemBody } from '@/components/admin/home-spec';
import { PublishBar, type PublishStatus } from '@/components/admin/PublishBar';
import { Alert, Badge, Button, Card, Field, Spinner } from '@/components/ui';
import { api } from '@/lib/api';
import type { HomeItem, HomeSectionData } from '@/lib/home';
import { useAction, useApi } from '@/lib/hooks';
import { useLang } from '@/lib/i18n';

interface AdminHome { sections: HomeSectionData[]; footer: HomeSectionData[]; status: PublishStatus }

const SECTION_KEYS = ['labelBn', 'labelEn', 'titleBn', 'titleEn', 'bodyBn', 'bodyEn', 'imageUrl', 'imageUrlEn', 'imageAltBn', 'imageAltEn', 'anchor'] as const;
const ITEM_KEYS = ['icon', 'imageUrl', 'imageAlt', 'titleBn', 'titleEn', 'bodyBn', 'bodyEn', 'url', 'accent', 'accent2'] as const;
const pickKeys = (o: any, keys: readonly string[]) => Object.fromEntries(keys.map((k) => [k, o[k] ?? '']));

/** The "kind" decides which fields a dashboard item shows. */
const DASH: Record<string, FieldSpec[]> = {
  kpi: [
    { path: 'icon', kind: 'icon', label: 'Icon' }, { path: 'title', kind: 'text', label: 'Label', bi: true },
    { path: 'data.color', kind: 'select', label: 'Card colour', options: [['blue', 'Blue'], ['green', 'Green'], ['pink', 'Pink'], ['purple', 'Purple'], ['amber', 'Amber']] },
    { path: 'data.source', kind: 'select', label: 'Where the number comes from', options: [['manual', 'I type it'], ['live', 'Counted live from the LMS']] },
    { path: 'data.value', kind: 'text', label: 'The number or word', showIf: (d) => d.data?.source !== 'live' },
    { path: 'data.sub', kind: 'text', label: 'Small text under it (optional)', showIf: (d) => d.data?.source !== 'live' },
    { path: 'data.metric', kind: 'select', label: 'Live number', options: [['registered', 'Registered ambassadors'], ['verified', 'Verified ambassadors'], ['started', 'Started learning'], ['completed', 'Completed the course'], ['passed', 'Passed the final assessment'], ['certified', 'Certified ambassadors'], ['male', 'Male'], ['female', 'Female'], ['topDivision', 'Top division (name and count)']], showIf: (d) => d.data?.source === 'live' },
  ],
  chart: [
    { path: 'title', kind: 'text', label: 'Chart title', bi: true },
    { path: 'data.chart', kind: 'select', label: 'Chart', options: [['division', 'By division (bars)'], ['gender', 'By gender (ring)'], ['age', 'By age group (ring)'], ['trend', 'Month by month (line)']] },
    { path: 'data.source', kind: 'select', label: 'Where the numbers come from', options: [['manual', 'I type them'], ['live', 'Counted live from the LMS']] },
    { path: 'data.xTitle', kind: 'text', label: 'Horizontal axis title (optional)' }, { path: 'data.yTitle', kind: 'text', label: 'Vertical axis title (optional)' },
    { path: 'data.note', kind: 'text', label: 'Note under the chart (optional)', bi: true },
  ],
  highlights: [
    { path: 'title', kind: 'text', label: 'Card title', bi: true },
    { path: 'data.source', kind: 'select', label: 'Where the lists come from', options: [['manual', 'I type them'], ['live', 'Top and lowest divisions, counted live']] },
    { path: 'data.topTitle', kind: 'text', label: 'First list title', bi: true, showIf: (d) => d.data?.source !== 'live' },
    { path: 'data.bottomTitle', kind: 'text', label: 'Second list title', bi: true, showIf: (d) => d.data?.source !== 'live' },
  ],
};

function DashboardFields({ draft, setDraft }: { draft: any; setDraft: (d: any) => void }) {
  const { t } = useLang();
  const d = draft.data ?? {};
  const kind = d.kind ?? 'kpi';
  const set = (patch: any) => setDraft({ ...draft, data: { ...d, ...patch } });
  return (
    <>
      <Field label={t('ধরন', 'Kind of item')}>
        <select className="y-input" value={kind} onChange={(e) => set({ kind: e.target.value })}>
          <option value="kpi">{t('সংখ্যার কার্ড', 'Number card')}</option><option value="chart">{t('চার্ট', 'Chart')}</option><option value="highlights">{t('শীর্ষ ও সর্বনিম্ন তালিকা', 'Top / lowest list')}</option>
        </select>
      </Field>
      {DASH[kind].map((f) => <FieldInput key={f.path} f={f} draft={draft} onChange={setDraft} />)}
      {kind === 'chart' && d.source !== 'live' ? (
        <Field label={t('সংখ্যাগুলো', 'The numbers')}><RowsEditor rows={d.rows ?? []} onChange={(rows) => set({ rows })} labelText={t('নাম', 'Name')} valueText={t('সংখ্যা', 'Number')} /></Field>
      ) : null}
      {kind === 'highlights' && d.source !== 'live' ? (
        <div className="adm-bi">
          <Field label={t('প্রথম তালিকা', 'First list')}><RowsEditor rows={d.top ?? []} onChange={(top) => set({ top })} labelText={t('নাম', 'Name')} valueText={t('সংখ্যা', 'Number')} /></Field>
          <Field label={t('দ্বিতীয় তালিকা', 'Second list')}><RowsEditor rows={d.bottom ?? []} onChange={(bottom) => set({ bottom })} labelText={t('নাম', 'Name')} valueText={t('সংখ্যা', 'Number')} /></Field>
        </div>
      ) : null}
    </>
  );
}

function ItemCard({ section, item, index, count, open, onToggle, onChanged, onMove }: { section: HomeSectionData; item: HomeItem; index: number; count: number; open: boolean; onToggle: () => void; onChanged: () => void; onMove: (dir: -1 | 1) => void }) {
  const { t, lang } = useLang();
  const spec = SPECS[section.type];
  const [draft, setDraft] = useState<any>(item);
  const act = useAction();
  useEffect(() => setDraft(item), [item]);
  const dirty = JSON.stringify(draft) !== JSON.stringify(item);
  const save = async () => { if ((await act.run(async () => { await api(`/admin/home/items/${item.id}`, { method: 'PATCH', body: { ...pickKeys(draft, ITEM_KEYS), data: draft.data ?? {} } }); return true; })) !== undefined) onChanged(); };
  const toggle = async () => { if ((await act.run(async () => { await api(`/admin/home/items/${item.id}`, { method: 'PATCH', body: { isVisible: !item.isVisible } }); return true; })) !== undefined) onChanged(); };
  const remove = async () => { if (!window.confirm(t('এই আইটেমটি মুছবেন?', 'Delete this item?'))) return; if ((await act.run(async () => { await api(`/admin/home/items/${item.id}`, { method: 'DELETE' }); return true; })) !== undefined) onChanged(); };

  const title = (lang === 'bn' ? item.titleBn : item.titleEn) || item.titleEn || item.titleBn || (lang === 'bn' ? item.bodyBn : item.bodyEn) || item.bodyEn || item.imageAlt || t('(শিরোনামহীন)', '(untitled)');
  const kind = item.data?.kind;
  return (
    <div className={`hm-item${item.isVisible === false ? ' is-hidden' : ''}${open ? ' is-open' : ''}`}>
      <div className="hm-item__head">
        <button type="button" className="hm-item__title" onClick={onToggle} aria-expanded={open}>
          <span className="hm-item__thumb">{item.imageUrl ? <img src={item.imageUrl} alt="" /> : (item.icon || index + 1)}</span>
          <span>{String(title).slice(0, 90)}</span>
          {kind ? <Badge tone="blue">{kind}</Badge> : null}
          {item.isVisible === false ? <Badge tone="gray">{t('লুকানো', 'Hidden')}</Badge> : null}
        </button>
        <div className="hm-item__tools">
          <button type="button" className="hm-icon" disabled={index === 0} onClick={() => onMove(-1)} aria-label="Move up">↑</button>
          <button type="button" className="hm-icon" disabled={index === count - 1} onClick={() => onMove(1)} aria-label="Move down">↓</button>
          <label className="hm-switch" title={t('দেখানো/লুকানো', 'Show on the page')}><input type="checkbox" checked={item.isVisible !== false} onChange={() => void toggle()} /><span /></label>
          <button type="button" className="hm-icon hm-icon--danger" onClick={() => void remove()} aria-label="Delete">🗑</button>
        </div>
      </div>
      {open ? (
        <div className="hm-item__body">
          <Alert>{act.error}</Alert>
          {section.type === 'DASHBOARD' ? <DashboardFields draft={draft} setDraft={setDraft} /> : (spec.item ?? []).map((f) => <FieldInput key={f.path} f={f} draft={draft} parent={section} onChange={setDraft} />)}
          <div className="y-row"><Button busy={act.busy} disabled={!dirty} onClick={() => void save()}>{t('সংরক্ষণ', 'Save')}</Button>{dirty ? <Badge tone="yellow">{t('অসংরক্ষিত পরিবর্তন', 'Unsaved changes')}</Badge> : null}</div>
        </div>
      ) : null}
    </div>
  );
}

function ButtonsEditor({ value, onChange }: { value: any[]; onChange: (v: any[]) => void }) {
  const { t } = useLang();
  const set = (i: number, patch: any) => onChange(value.map((b, k) => (k === i ? { ...b, ...patch } : b)));
  return (
    <Card title={t('বাটন (ঐচ্ছিক)', 'Buttons (optional)')}>
      {value.map((b, i) => (
        <div className="adm-q" key={i}>
          <div className="adm-bi">
            <Field label="বাটনের লেখা · বাংলা"><input className="y-input" value={b.labelBn ?? ''} onChange={(e) => set(i, { labelBn: e.target.value })} /></Field>
            <Field label="Button text · English"><input className="y-input" value={b.labelEn ?? ''} onChange={(e) => set(i, { labelEn: e.target.value })} /></Field>
          </div>
          <div className="adm-bi">
            <Field label={t('লিংক', 'Link')}><input className="y-input" value={b.url ?? ''} placeholder="/register" onChange={(e) => set(i, { url: e.target.value })} /></Field>
            <Field label={t('ধরন', 'Style')}><select className="y-input" value={b.style ?? 'primary'} onChange={(e) => set(i, { style: e.target.value })}><option value="primary">{t('হলুদ', 'Yellow')}</option><option value="outline">{t('আউটলাইন', 'Outlined')}</option></select></Field>
          </div>
          <Button type="button" variant="danger" className="y-btn--sm" onClick={() => onChange(value.filter((_, k) => k !== i))}>{t('মুছুন', 'Remove')}</Button>
        </div>
      ))}
      {value.length < 3 ? <Button type="button" variant="soft" className="y-btn--sm" onClick={() => onChange([...value, { labelBn: '', labelEn: '', url: '/register', style: 'primary' }])}>+ {t('বাটন যোগ', 'Add button')}</Button> : null}
    </Card>
  );
}

export default function SectionEditor() {
  const { id } = useParams<{ id: string }>();
  const sectionId = Number(id);
  const router = useRouter();
  const { t } = useLang();
  const home = useApi<AdminHome>('/admin/home');
  const section = [...(home.data?.sections ?? []), ...(home.data?.footer ?? [])].find((s) => s.id === sectionId);
  const [draft, setDraft] = useState<any>(null);
  const [openItem, setOpenItem] = useState<number | null>(null);
  const act = useAction();
  const [saved, setSaved] = useState(false);

  useEffect(() => { if (section) setDraft({ ...section, settings: section.settings ?? {} }); }, [section?.id, section?.updatedAt]); // eslint-disable-line react-hooks/exhaustive-deps

  if (home.loading && !home.data) return <Spinner />;
  if (!section || !draft) return <><Alert>{home.error}</Alert><Card><p>{t('সেকশনটি পাওয়া যায়নি।', 'Section not found.')}</p><Link href="/admin/home" className="y-btn y-btn--soft">← {t('ফিরে যান', 'Back')}</Link></Card></>;

  const spec = SPECS[section.type];
  const dirty = JSON.stringify({ ...pickKeys(draft, SECTION_KEYS), s: draft.settings }) !== JSON.stringify({ ...pickKeys(section, SECTION_KEYS), s: section.settings });
  const save = async () => {
    const r = await act.run(() => api<HomeSectionData>(`/admin/home/sections/${sectionId}`, { method: 'PATCH', body: { ...pickKeys(draft, SECTION_KEYS), settings: draft.settings } }));
    if (r) { setSaved(true); setTimeout(() => setSaved(false), 2500); home.reload(); }
  };
  const toggle = async () => { if ((await act.run(async () => { await api(`/admin/home/sections/${sectionId}`, { method: 'PATCH', body: { isVisible: !section.isVisible } }); return true; })) !== undefined) home.reload(); };
  const remove = async () => {
    if (!window.confirm(t('পুরো সেকশন ও তার সব আইটেম মুছবেন?', 'Delete this whole section and all of its items?'))) return;
    if ((await act.run(async () => { await api(`/admin/home/sections/${sectionId}`, { method: 'DELETE' }); return true; })) !== undefined) router.push(section.area === 'FOOTER' ? '/admin/home#footer' : '/admin/home');
  };
  const addItem = async () => {
    const r = await act.run(() => api<HomeItem>(`/admin/home/sections/${sectionId}/items`, { body: newItemBody(section.type) }));
    if (r) { setOpenItem(r.id); home.reload(); }
  };
  const move = async (index: number, dir: -1 | 1) => {
    const ids = section.items.map((i) => i.id);
    [ids[index], ids[index + dir]] = [ids[index + dir], ids[index]];
    if ((await act.run(async () => { await api(`/admin/home/sections/${sectionId}/items/reorder`, { body: { ids } }); return true; })) !== undefined) home.reload();
  };

  return (
    <>
      <p className="y-muted"><Link href={section.area === 'FOOTER' ? '/admin/home#footer' : '/admin/home'}>← {t('হোম পেজ', 'Home page')}</Link></p>
      <div className="y-row" style={{ justifyContent: 'space-between' }}>
        <h1>{spec.icon} {spec.name} {section.isVisible === false ? <Badge tone="gray">{t('লুকানো', 'Hidden')}</Badge> : <Badge tone="green">{t('দেখানো হচ্ছে', 'Live')}</Badge>}</h1>
        <div className="y-row">
          {section.anchor ? <a className="y-btn y-btn--ghost y-btn--sm" href={`/?preview=1#${section.anchor}`} target="_blank" rel="noreferrer">{t('প্রিভিউতে দেখুন', 'View in preview')} ↗</a> : null}
          <label className="hm-switch hm-switch--label"><input type="checkbox" checked={section.isVisible !== false} onChange={() => void toggle()} /><span /> {t('দেখানো', 'Show')}</label>
          <Button variant="danger" className="y-btn--sm" onClick={() => void remove()}>{t('সেকশন মুছুন', 'Delete section')}</Button>
        </div>
      </div>
      <p className="sub">{spec.help}</p>
      {home.data ? <PublishBar status={home.data.status} onChanged={home.reload} /> : null}
      <Alert>{act.error}</Alert>

      <Card title={t('সেকশনের তথ্য', 'Section details')} actions={<div className="y-row">{saved ? <Badge tone="green">{t('সংরক্ষিত ✓', 'Saved ✓')}</Badge> : dirty ? <Badge tone="yellow">{t('অসংরক্ষিত', 'Unsaved')}</Badge> : null}<Button busy={act.busy} disabled={!dirty} onClick={() => void save()}>{t('সংরক্ষণ', 'Save')}</Button></div>}>
        <div className="y-stack">
          {spec.section.map((f) => <FieldInput key={f.path} f={f} draft={draft} parent={section} onChange={setDraft} />)}
          {spec.special === 'callout' ? (
            <div className="adm-q">
              <h3 style={{ margin: '0 0 10px' }}>{t('যোগ্যতার বক্স', 'Highlighted box (e.g. eligibility)')}</h3>
              {([
                { path: 'settings.callout.icon', kind: 'icon', label: 'Icon' }, { path: 'settings.callout.label', kind: 'text', label: 'Heading', bi: true },
                { path: 'settings.callout.text', kind: 'area', label: 'Text', bi: true, hint: '[link text](https://…) makes a link.' },
              ] as FieldSpec[]).map((f) => <FieldInput key={f.path} f={f} draft={draft} onChange={setDraft} />)}
            </div>
          ) : null}
        </div>
      </Card>

      {spec.special === 'buttons' ? <div style={{ marginTop: 14 }}><ButtonsEditor value={draft.settings.buttons ?? []} onChange={(buttons) => setDraft({ ...draft, settings: { ...draft.settings, buttons } })} /></div> : null}

      {spec.itemName ? (
        <div style={{ marginTop: 14 }}>
          <Card title={`${spec.itemName}s (${section.items.length})`} actions={<Button variant="soft" busy={act.busy} onClick={() => void addItem()}>+ {t('যোগ করুন', 'Add')} {spec.itemName.toLowerCase()}</Button>}>
            {!section.items.length ? <p className="y-muted">{t('এখনও কিছু নেই। যোগ করুন বোতামে ক্লিক করুন।', 'Nothing here yet. Use the Add button.')}</p> : null}
            <div className="hm-items">
              {section.items.map((it, i) => (
                <ItemCard key={it.id} section={section} item={it} index={i} count={section.items.length} open={openItem === it.id} onToggle={() => setOpenItem(openItem === it.id ? null : it.id)} onChanged={() => home.reload()} onMove={(d) => void move(i, d)} />
              ))}
            </div>
          </Card>
        </div>
      ) : null}
    </>
  );
}
