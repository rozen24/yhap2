'use client';
/* eslint-disable @typescript-eslint/no-explicit-any */
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { ImageField } from '@/components/admin/media';
import { PublishBar, type PublishStatus } from '@/components/admin/PublishBar';
import { SECTION_ORDER, SPECS } from '@/components/admin/home-spec';
import { Alert, Badge, Button, Card, Empty, Field, Modal, Spinner } from '@/components/ui';
import { api } from '@/lib/api';
import type { HomeSectionData, MenuNode, SiteSettings } from '@/lib/home';
import { useAction, useApi } from '@/lib/hooks';
import { useLang } from '@/lib/i18n';

interface AdminHome { site: SiteSettings; menu: { header: MenuNode[]; footer: MenuNode[] }; sections: HomeSectionData[]; footer: HomeSectionData[]; status: PublishStatus }
type Tab = 'sections' | 'menu' | 'site' | 'footer' | 'reset';

// ── sections (body or footer) ──
function SectionRows({ area, sections, reload }: { area: 'BODY' | 'FOOTER'; sections: HomeSectionData[]; reload: () => void }) {
  const { t, lang } = useLang();
  const router = useRouter();
  const act = useAction();
  const [adding, setAdding] = useState(false);
  const run = async (fn: () => Promise<unknown>) => { if ((await act.run(async () => { await fn(); return true; })) !== undefined) reload(); };
  const move = (i: number, dir: -1 | 1) => {
    const ids = sections.map((s) => s.id);
    [ids[i], ids[i + dir]] = [ids[i + dir], ids[i]];
    return run(() => api('/admin/home/sections/reorder', { body: { area, ids } }));
  };
  const create = async (type: string) => {
    const spec = SPECS[type as keyof typeof SPECS];
    const r = await act.run(() => api<{ id: number }>('/admin/home/sections', { body: { type, area, ...(area === 'BODY' ? { titleEn: `New ${spec.name.toLowerCase()}`, titleBn: `নতুন ${spec.nameBn}` } : {}) } }));
    if (r) router.push(`/admin/home/section/${r.id}`);
  };
  return (
    <>
      <Alert>{act.error}</Alert>
      {!sections.length ? <Empty>{t('এখনও কোনো সেকশন নেই।', 'No sections yet.')}</Empty> : null}
      <div className="hm-list">
        {sections.map((s, i) => {
          const spec = SPECS[s.type];
          const title = (lang === 'bn' ? s.titleBn : s.titleEn) || s.titleEn || s.titleBn || s.labelEn || t('(শিরোনামহীন)', '(no title)');
          return (
            <div className={`hm-row${s.isVisible === false ? ' is-hidden' : ''}`} key={s.id}>
              <span className="hm-row__icon" aria-hidden>{spec.icon}</span>
              <div className="hm-row__main">
                <b>{String(title).replace(/\*\*/g, '')}</b>
                <small>
                  {spec.name}{spec.itemName ? ` · ${s.items.length} ${spec.itemName.toLowerCase()}${s.items.length === 1 ? '' : 's'}` : ''}
                  {s.anchor ? <> · <code>#{s.anchor}</code></> : null}
                  {s.isVisible === false ? <> · <Badge tone="gray">{t('লুকানো', 'Hidden')}</Badge></> : null}
                </small>
              </div>
              <div className="hm-row__tools">
                <button type="button" className="hm-icon" disabled={i === 0} onClick={() => void move(i, -1)} aria-label="Move up">↑</button>
                <button type="button" className="hm-icon" disabled={i === sections.length - 1} onClick={() => void move(i, 1)} aria-label="Move down">↓</button>
                <label className="hm-switch" title={t('পাতায় দেখানো', 'Show on the page')}><input type="checkbox" checked={s.isVisible !== false} onChange={() => void run(() => api(`/admin/home/sections/${s.id}`, { method: 'PATCH', body: { isVisible: s.isVisible === false } }))} /><span /></label>
                <Link className="y-btn y-btn--soft y-btn--sm" href={`/admin/home/section/${s.id}`}>{t('সম্পাদনা', 'Edit')}</Link>
              </div>
            </div>
          );
        })}
      </div>
      <div style={{ marginTop: 14 }}><Button onClick={() => setAdding(true)}>+ {area === 'BODY' ? t('সেকশন যোগ করুন', 'Add a section') : t('ফুটার ব্লক যোগ করুন', 'Add a footer block')}</Button></div>
      <Modal open={adding} onClose={() => setAdding(false)} wide title={t('কী যোগ করবেন?', 'What do you want to add?')}>
        <div className="hm-types">
          {SECTION_ORDER.filter((ty) => SPECS[ty].areas.includes(area)).map((ty) => (
            <button type="button" key={ty} className="hm-type" onClick={() => void create(ty)} disabled={act.busy}>
              <span aria-hidden>{SPECS[ty].icon}</span><b>{SPECS[ty].name}</b><small>{SPECS[ty].help}</small>
            </button>
          ))}
        </div>
      </Modal>
    </>
  );
}

// ── menu ──
interface MenuForm { id?: number; location: 'HEADER' | 'FOOTER'; parentId: number | null; labelBn: string; labelEn: string; url: string; newTab: boolean; isVisible: boolean }

function MenuTab({ menu, sections, reload }: { menu: AdminHome['menu']; sections: HomeSectionData[]; reload: () => void }) {
  const { t } = useLang();
  const act = useAction();
  const [loc, setLoc] = useState<'HEADER' | 'FOOTER'>('HEADER');
  const [form, setForm] = useState<MenuForm | null>(null);
  const rows = loc === 'HEADER' ? menu.header : menu.footer;
  const anchors = sections.filter((s) => s.anchor).map((s) => `#${s.anchor}`);
  const run = async (fn: () => Promise<unknown>) => { if ((await act.run(async () => { await fn(); return true; })) !== undefined) reload(); };
  const move = (list: MenuNode[], i: number, dir: -1 | 1, parentId: number | null) => {
    const ids = list.map((m) => m.id);
    [ids[i], ids[i + dir]] = [ids[i + dir], ids[i]];
    return run(() => api('/admin/home/menu/reorder', { body: { location: loc, parentId, ids } }));
  };
  const save = async () => {
    if (!form) return;
    const body = { labelBn: form.labelBn, labelEn: form.labelEn, url: form.url, newTab: form.newTab, isVisible: form.isVisible };
    const ok = await act.run(async () => {
      if (form.id) await api(`/admin/home/menu/${form.id}`, { method: 'PATCH', body });
      else await api('/admin/home/menu', { body: { ...body, location: form.location, parentId: form.parentId } });
      return true;
    });
    if (ok) { setForm(null); reload(); }
  };
  const blank = (parentId: number | null): MenuForm => ({ location: loc, parentId, labelBn: '', labelEn: '', url: '#', newTab: false, isVisible: true });
  const line = (m: MenuNode, i: number, list: MenuNode[], parentId: number | null) => (
    <div className={`hm-row${m.isVisible === false ? ' is-hidden' : ''}${parentId ? ' hm-row--child' : ''}`} key={m.id}>
      <span className="hm-row__icon" aria-hidden>{parentId ? '↳' : '🔗'}</span>
      <div className="hm-row__main"><b>{m.labelEn} <span className="y-muted">· {m.labelBn}</span></b><small><code>{m.url}</code>{m.newTab ? <> · {t('নতুন ট্যাব', 'new tab')}</> : null}{m.isVisible === false ? <> · <Badge tone="gray">{t('লুকানো', 'Hidden')}</Badge></> : null}</small></div>
      <div className="hm-row__tools">
        <button type="button" className="hm-icon" disabled={i === 0} onClick={() => void move(list, i, -1, parentId)} aria-label="Move up">↑</button>
        <button type="button" className="hm-icon" disabled={i === list.length - 1} onClick={() => void move(list, i, 1, parentId)} aria-label="Move down">↓</button>
        <label className="hm-switch"><input type="checkbox" checked={m.isVisible !== false} onChange={() => void run(() => api(`/admin/home/menu/${m.id}`, { method: 'PATCH', body: { isVisible: m.isVisible === false } }))} /><span /></label>
        {!parentId ? <Button variant="ghost" className="y-btn--sm" onClick={() => setForm(blank(m.id))}>+ {t('সাব-লিংক', 'Sub-link')}</Button> : null}
        <Button variant="soft" className="y-btn--sm" onClick={() => setForm({ id: m.id, location: loc, parentId, labelBn: m.labelBn, labelEn: m.labelEn, url: m.url, newTab: m.newTab, isVisible: m.isVisible !== false })}>{t('সম্পাদনা', 'Edit')}</Button>
        <button type="button" className="hm-icon hm-icon--danger" aria-label="Delete" onClick={() => { if (window.confirm(t('লিংকটি মুছবেন?', `Delete "${m.labelEn}"${m.children.length ? ' and its sub-links' : ''}?`))) void run(() => api(`/admin/home/menu/${m.id}`, { method: 'DELETE' })); }}>🗑</button>
      </div>
    </div>
  );
  return (
    <>
      <div className="y-row" style={{ marginBottom: 12 }}>
        <div className="hm-seg"><button type="button" className={loc === 'HEADER' ? 'is-on' : ''} onClick={() => setLoc('HEADER')}>{t('হেডার মেনু', 'Header menu')}</button><button type="button" className={loc === 'FOOTER' ? 'is-on' : ''} onClick={() => setLoc('FOOTER')}>{t('ফুটার লিংক', 'Footer links')}</button></div>
        <span className="y-muted">{loc === 'HEADER' ? t('সাব-লিংক ড্রপডাউনে ও মোবাইল মেনুতে দেখায়।', 'Sub-links show in a drop-down and in the mobile menu.') : t('ফুটারের প্রথম ব্লকের নিচে দেখায়।', 'Shown under the first footer block.')}</span>
      </div>
      <Alert>{act.error}</Alert>
      {!rows.length ? <Empty>{t('এই মেনুতে কোনো লিংক নেই।', 'No links in this menu yet.')}</Empty> : null}
      <div className="hm-list">{rows.map((m, i) => (<div key={m.id}>{line(m, i, rows, null)}{m.children.map((c, k) => line(c, k, m.children, m.id))}</div>))}</div>
      <div style={{ marginTop: 14 }}><Button onClick={() => setForm(blank(null))}>+ {t('লিংক যোগ করুন', 'Add a link')}</Button></div>
      <Modal open={!!form} onClose={() => setForm(null)} title={form?.id ? t('লিংক সম্পাদনা', 'Edit link') : form?.parentId ? t('সাব-লিংক যোগ', 'Add a sub-link') : t('লিংক যোগ', 'Add a link')}>
        {form ? (
          <div className="y-stack">
            <div className="adm-bi">
              <Field label="লেবেল · বাংলা"><input className="y-input" value={form.labelBn} onChange={(e) => setForm({ ...form, labelBn: e.target.value })} /></Field>
              <Field label="Label · English"><input className="y-input" value={form.labelEn} onChange={(e) => setForm({ ...form, labelEn: e.target.value })} /></Field>
            </div>
            <Field label={t('গন্তব্য', 'Where it goes')} hint={t('যেমন #about (এই পাতার সেকশন), /login, https://…, mailto:…', 'For example #about (a section on this page), /login, https://… or mailto:…')}>
              <input className="y-input" list="hm-anchors" value={form.url} onChange={(e) => setForm({ ...form, url: e.target.value })} />
              <datalist id="hm-anchors">{[...anchors, '/', '/login', '/register'].map((a) => <option key={a} value={a} />)}</datalist>
            </Field>
            <label className="y-check"><input type="checkbox" checked={form.newTab} onChange={(e) => setForm({ ...form, newTab: e.target.checked })} /><span>{t('নতুন ট্যাবে খুলুন', 'Open in a new tab')}</span></label>
            <label className="y-check"><input type="checkbox" checked={form.isVisible} onChange={(e) => setForm({ ...form, isVisible: e.target.checked })} /><span>{t('মেনুতে দেখান', 'Show in the menu')}</span></label>
            <Alert>{act.error}</Alert>
            <div className="y-row"><Button busy={act.busy} onClick={() => void save()}>{t('সংরক্ষণ', 'Save')}</Button><Button variant="ghost" onClick={() => setForm(null)}>{t('বাতিল', 'Cancel')}</Button></div>
          </div>
        ) : null}
      </Modal>
    </>
  );
}

// ── header and search results ──
function SiteTab({ site, reload }: { site: SiteSettings; reload: () => void }) {
  const { t } = useLang();
  const act = useAction();
  const [f, setF] = useState<SiteSettings>(site);
  const [saved, setSaved] = useState(false);
  useEffect(() => setF(site), [site]);
  const set = <K extends keyof SiteSettings>(k: K, v: SiteSettings[K]) => setF({ ...f, [k]: v });
  const dirty = JSON.stringify(f) !== JSON.stringify(site);
  const save = async () => {
    const r = await act.run(() => api<SiteSettings>('/admin/home/site', { method: 'PUT', body: f }));
    if (r) { setSaved(true); setTimeout(() => setSaved(false), 2500); reload(); }
  };
  return (
    <div className="y-stack">
      <Alert>{act.error}</Alert>
      <Card title={t('ব্র্যান্ড ও হেডার', 'Brand and header')} actions={<div className="y-row">{saved ? <Badge tone="green">{t('সংরক্ষিত ✓', 'Saved ✓')}</Badge> : dirty ? <Badge tone="yellow">{t('অসংরক্ষিত', 'Unsaved')}</Badge> : null}<Button busy={act.busy} disabled={!dirty} onClick={() => void save()}>{t('সংরক্ষণ', 'Save')}</Button></div>}>
        <div className="y-stack">
          <div className="adm-bi">
            <Field label="সাইটের নাম · বাংলা"><input className="y-input" value={f.brandTitleBn} onChange={(e) => set('brandTitleBn', e.target.value)} /></Field>
            <Field label="Site name · English"><input className="y-input" value={f.brandTitleEn} onChange={(e) => set('brandTitleEn', e.target.value)} /></Field>
          </div>
          <Field label={t('নামের নিচের ছোট লেখা', 'Small text under the name')}><input className="y-input" value={f.brandSubtitle} onChange={(e) => set('brandSubtitle', e.target.value)} /></Field>
          <ImageField label={t('লোগো (ঐচ্ছিক)', 'Logo (optional)')} value={f.logoUrl} onChange={(v) => set('logoUrl', v)} hint={t('নামের পাশে দেখায়।', 'Shown next to the name in the header.')} />
          <div className="adm-bi">
            <Field label="লগইন বাটন · বাংলা"><input className="y-input" value={f.loginLabelBn} onChange={(e) => set('loginLabelBn', e.target.value)} /></Field>
            <Field label="Login button · English"><input className="y-input" value={f.loginLabelEn} onChange={(e) => set('loginLabelEn', e.target.value)} /></Field>
          </div>
          <label className="y-check"><input type="checkbox" checked={f.showLanguageToggle} onChange={(e) => set('showLanguageToggle', e.target.checked)} /><span>{t('ভাষা বদলের বাটন দেখান', 'Show the language switch')}</span></label>
          <label className="y-check"><input type="checkbox" checked={f.showThemeToggle} onChange={(e) => set('showThemeToggle', e.target.checked)} /><span>{t('ডার্ক/লাইট বাটন দেখান', 'Show the dark / light switch')}</span></label>
          <Field label={t('ডিফল্ট ভাষা', 'Default language')} hint={t('যে দর্শক ভাষা বাছেননি তার জন্য।', 'For visitors who have not picked a language yet.')}><select className="y-input" value={f.defaultLanguage} onChange={(e) => set('defaultLanguage', e.target.value as 'bn' | 'en')}><option value="bn">বাংলা</option><option value="en">English</option></select></Field>
        </div>
      </Card>
      <Card title={t('সার্চ ইঞ্জিন ও ব্রাউজার ট্যাব', 'Search engines and the browser tab')}>
        <div className="y-stack">
          <div className="adm-bi">
            <Field label="পাতার শিরোনাম · বাংলা"><input className="y-input" value={f.metaTitleBn} onChange={(e) => set('metaTitleBn', e.target.value)} /></Field>
            <Field label="Page title · English"><input className="y-input" value={f.metaTitleEn} onChange={(e) => set('metaTitleEn', e.target.value)} /></Field>
          </div>
          <div className="adm-bi">
            <Field label="বিবরণ · বাংলা"><textarea className="y-input" rows={3} value={f.metaDescriptionBn} onChange={(e) => set('metaDescriptionBn', e.target.value)} /></Field>
            <Field label="Description · English"><textarea className="y-input" rows={3} value={f.metaDescriptionEn} onChange={(e) => set('metaDescriptionEn', e.target.value)} /></Field>
          </div>
        </div>
      </Card>
    </div>
  );
}

function ResetTab({ reload }: { reload: () => void }) {
  const { t } = useLang();
  const act = useAction();
  const [word, setWord] = useState('');
  const [done, setDone] = useState(false);
  const reset = async () => { if ((await act.run(async () => { await api('/admin/home/reset', { body: { confirm: 'RESET' } }); return true; })) !== undefined) { setDone(true); setWord(''); reload(); } };
  return (
    <Card title={t('মূল হোম পেজ ফিরিয়ে আনুন', 'Restore the original home page')}>
      <p>{t('আপনার খসড়ার সব মেনু, সেকশন, ফুটার ও হেডার সেটিং বদলে মূল index.html-এর কনটেন্ট বসবে। দর্শকরা এটি দেখবেন প্রকাশ করার পর। প্রকাশিত পাতা অক্ষত থাকে।', 'This replaces the menu, every section, the footer and the header settings of your draft with the content from your original index.html. The live page is not touched: preview it, then publish.')}</p>
      <Alert>{act.error}</Alert>
      {done ? <Alert kind="success">{t('মূল হোম পেজ এখন আপনার খসড়া। প্রিভিউ দেখে প্রকাশ করুন।', 'The original home page is now your draft. Preview it, then publish.')}</Alert> : null}
      <div className="y-row">
        <input className="y-input" style={{ width: 180 }} placeholder={t('RESET লিখুন', 'Type RESET')} value={word} onChange={(e) => setWord(e.target.value)} />
        <Button variant="danger" disabled={word !== 'RESET'} busy={act.busy} onClick={() => void reset()}>{t('সব বদলে ফেলুন', 'Replace everything')}</Button>
      </div>
    </Card>
  );
}

export default function HomeManager() {
  const { t } = useLang();
  const home = useApi<AdminHome>('/admin/home');
  const [tab, setTab] = useState<Tab>('sections');
  useEffect(() => {
    const h = window.location.hash.replace('#', '');
    if (['sections', 'menu', 'site', 'footer', 'reset'].includes(h)) setTab(h as Tab);
  }, []);
  const go = (next: Tab) => { setTab(next); window.history.replaceState(null, '', `#${next}`); };
  const d = home.data;
  const tabs: Array<[Tab, string, number | null]> = [
    ['sections', t('সেকশন', 'Sections'), d?.sections.length ?? null],
    ['menu', t('মেনু', 'Menu'), d ? d.menu.header.length + d.menu.footer.length : null],
    ['footer', t('ফুটার', 'Footer'), d?.footer.length ?? null],
    ['site', t('হেডার ও SEO', 'Header & SEO'), null],
    ['reset', t('মূল অবস্থায় ফেরা', 'Restore original'), null],
  ];
  return (
    <>
      <div className="y-row" style={{ justifyContent: 'space-between' }}>
        <h1>{t('হোম পেজ', 'Home page')}</h1>
        <a className="y-btn y-btn--soft" href="/" target="_blank" rel="noreferrer">{t('সাইট দেখুন', 'View the site')} ↗</a>
      </div>
      <p className="sub">{t('মেনু, হেডার, সেকশন, আইটেম, ছবি, আইকন ও ফুটার এখান থেকে বদলান। পরিবর্তন খসড়া হিসেবে থাকে; প্রিভিউ দেখে "প্রকাশ করুন" চাপলে সাইটে যাবে।', 'Change the menu, header, sections, items, images, icons and footer here. Your changes stay a draft: preview them, then press Publish to put them on the site.')}</p>
      <div className="hm-tabs" role="tablist">
        {tabs.map(([k, label, n]) => <button key={k} type="button" role="tab" aria-selected={tab === k} className={tab === k ? 'is-on' : ''} onClick={() => go(k)}>{label}{n !== null ? <span>{n}</span> : null}</button>)}
      </div>
      <Alert>{home.error}</Alert>
      {d ? <PublishBar status={d.status} onChanged={home.reload} /> : null}
      {!d ? <Spinner /> : (
        <>
          {tab === 'sections' ? <SectionRows area="BODY" sections={d.sections} reload={home.reload} /> : null}
          {tab === 'menu' ? <MenuTab menu={d.menu} sections={d.sections} reload={home.reload} /> : null}
          {tab === 'footer' ? <SectionRows area="FOOTER" sections={d.footer} reload={home.reload} /> : null}
          {tab === 'site' ? <SiteTab site={d.site} reload={home.reload} /> : null}
          {tab === 'reset' ? <ResetTab reload={home.reload} /> : null}
        </>
      )}
    </>
  );
}
