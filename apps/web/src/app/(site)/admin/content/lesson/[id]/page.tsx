'use client';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Alert, Badge, Button, Card, Field, Modal, Spinner } from '@/components/ui';
import { api } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { useAction, useApi } from '@/lib/hooks';
import { useFmt, useLang } from '@/lib/i18n';

interface Lesson {
  id: number; titleBn: string; titleEn: string; summaryBn: string | null; summaryEn: string | null; bodyBn: string; bodyEn: string; status: 'DRAFT' | 'IN_REVIEW' | 'PUBLISHED' | 'ARCHIVED';
  version: number; publishedVersion: number | null; estimatedMinutes: number | null; widgets: string[]; module: { id: number; titleBn: string; titleEn: string; courseId: number };
}
interface Revision { id: number; version: number; titleBn: string; titleEn: string; note: string | null; createdAt: string }

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;');

export default function LessonEditor() {
  const { id } = useParams<{ id: string }>();
  const lessonId = Number(id);
  const { t, lang } = useLang();
  const f = useFmt();
  const { can } = useAuth();
  const lesson = useApi<Lesson>(`/admin/lessons/${lessonId}`);
  const [form, setForm] = useState({ titleBn: '', titleEn: '', bodyBn: '', bodyEn: '', estimatedMinutes: '' });
  const [tab, setTab] = useState<'bn' | 'en'>('bn');
  const [revs, setRevs] = useState<Revision[] | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const act = useAction();
  const bn = useRef<HTMLTextAreaElement>(null);
  const en = useRef<HTMLTextAreaElement>(null);
  const file = useRef<HTMLInputElement>(null);
  const l = lesson.data;

  useEffect(() => {
    if (l) setForm({ titleBn: l.titleBn, titleEn: l.titleEn, bodyBn: l.bodyBn, bodyEn: l.bodyEn, estimatedMinutes: l.estimatedMinutes ? String(l.estimatedMinutes) : '' });
  }, [l]);
  const dirty = !!l && (form.titleBn !== l.titleBn || form.titleEn !== l.titleEn || form.bodyBn !== l.bodyBn || form.bodyEn !== l.bodyEn || form.estimatedMinutes !== (l.estimatedMinutes ? String(l.estimatedMinutes) : ''));
  const canEdit = can('content.manage');

  useEffect(() => {
    if (!dirty) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [dirty]);

  const save = async () => {
    const r = await act.run(() => api<Lesson>(`/admin/lessons/${lessonId}`, { method: 'PATCH', body: { titleBn: form.titleBn, titleEn: form.titleEn, bodyBn: form.bodyBn, bodyEn: form.bodyEn, ...(form.estimatedMinutes ? { estimatedMinutes: Number(form.estimatedMinutes) } : {}) } }));
    if (r) { lesson.setData({ ...(l as Lesson), ...r }); setMsg(t('সংরক্ষিত হয়েছে।', 'Saved.')); setTimeout(() => setMsg(null), 2500); }
    return !!r;
  };
  const flow = async (action: 'submit' | 'publish' | 'unpublish') => {
    if (dirty && !(await save())) return;
    if ((await act.run(async () => { await api(`/admin/lessons/${lessonId}/${action}`, { body: {} }); return true; })) !== undefined) lesson.reload();
  };
  const insertImage = async (files: FileList | null) => {
    if (!files?.[0]) return;
    const fd = new FormData();
    fd.append('file', files[0]);
    const r = await act.run(() => api<{ url: string }>('/admin/media', { form: fd }));
    if (!r) return;
    const el = tab === 'bn' ? bn.current : en.current;
    const tag = `<img src="${r.url}" alt="" style="max-width:100%">`;
    const key = tab === 'bn' ? 'bodyBn' : 'bodyEn';
    const pos = el?.selectionStart ?? form[key].length;
    setForm((x) => ({ ...x, [key]: x[key].slice(0, pos) + tag + x[key].slice(pos) }));
    if (file.current) file.current.value = '';
  };

  // The same CSS learners get, inside a script-free sandbox, so editors see the real result.
  const preview = useMemo(() => `<!doctype html><html data-lang="${tab}"><head><meta charset="utf-8">
<link rel="stylesheet" href="/legacy/dashboard.css"><link rel="stylesheet" href="/legacy/lesson-extra.css">
<style>html,body{background:#fff!important;height:auto!important;overflow:auto!important}.content-area{position:static!important;padding:20px!important;display:block!important}</style></head>
<body><div class="content-area"><article class="lesson-page"><div class="lesson-body"><h1 class="lesson-heading">${esc(tab === 'bn' ? form.titleBn : form.titleEn)}</h1>${(tab === 'bn' ? form.bodyBn : form.bodyEn).replace(/<script[\s\S]*?<\/script>/gi, '')}</div></article></div></body></html>`, [tab, form]);

  if (!l) return lesson.error ? <Alert>{lesson.error}</Alert> : <Spinner />;
  const tone = l.status === 'PUBLISHED' ? 'green' : l.status === 'IN_REVIEW' ? 'yellow' : 'blue';

  return (
    <>
      <p style={{ margin: '0 0 8px' }}><Link href="/admin/content">← {t('কনটেন্ট তালিকা', 'Content list')}</Link> · {lang === 'bn' ? l.module.titleBn : l.module.titleEn}</p>
      <div className="y-row" style={{ marginBottom: 14 }}>
        <h1 style={{ marginRight: 'auto' }}>{t('পাঠ সম্পাদনা', 'Edit lesson')} <Badge tone={tone}>{l.status}</Badge> <Badge tone="gray">v{l.version}</Badge>{l.publishedVersion ? <> <Badge tone="green">{t('লাইভ', 'Live')} v{l.publishedVersion}</Badge></> : null}</h1>
        {msg ? <span className="y-muted">{msg}</span> : null}
        <Button variant="ghost" onClick={async () => setRevs(await api<Revision[]>(`/admin/lessons/${lessonId}/revisions`))}>{t('ইতিহাস', 'History')}</Button>
        <a className="y-btn y-btn--ghost" href={`/learn/lesson/${lessonId}?preview=1`} target="_blank" rel="noreferrer" title="Learner view (published copy)">{t('শিক্ষার্থী ভিউ', 'Learner view')}</a>
        {canEdit ? <Button busy={act.busy} disabled={!dirty} onClick={() => void save()}>{t('সংরক্ষণ', 'Save')}</Button> : null}
        {can('lesson.submit') && !can('lesson.publish') && l.status === 'DRAFT' ? <Button variant="soft" busy={act.busy} onClick={() => void flow('submit')}>{t('রিভিউয়ে পাঠান', 'Submit for review')}</Button> : null}
        {can('lesson.publish') ? <Button variant="soft" busy={act.busy} onClick={() => void flow('publish')}>{l.publishedVersion && l.status === 'PUBLISHED' && !dirty ? t('আবার প্রকাশ', 'Re-publish') : t('প্রকাশ করুন', 'Publish')}</Button> : null}
        {can('lesson.publish') && l.publishedVersion ? <Button variant="danger" busy={act.busy} onClick={() => void flow('unpublish')}>{t('নামান', 'Unpublish')}</Button> : null}
      </div>
      <Alert>{act.error}</Alert>
      {l.widgets.length ? <Alert kind="warn">{t(`এই পাঠে ইন্টারঅ্যাকটিভ অংশ আছে (${l.widgets.join(', ')}). HTML-এর data-widget ব্লক এবং ডায়াগ্রামের মোড়ক (comm-process-shell) মুছবেন না; প্রিভিউতে এগুলো দেখা যায় না, শিক্ষার্থীর পাতায় দেখা যাবে।`, `This lesson has interactive parts (${l.widgets.join(', ')}). Keep the data-widget blocks and the diagram wrapper (comm-process-shell) in the HTML. They do not run in this preview, but they do for learners.`)}</Alert> : null}
      <div className="y-grid y-grid--2" style={{ marginBottom: 14 }}>
        <Field label="শিরোনাম (বাংলা)"><input className="y-input" value={form.titleBn} disabled={!canEdit} onChange={(e) => setForm({ ...form, titleBn: e.target.value })} /></Field>
        <Field label="Title (English)"><input className="y-input" value={form.titleEn} disabled={!canEdit} onChange={(e) => setForm({ ...form, titleEn: e.target.value })} /></Field>
      </div>
      <div className="y-row" style={{ marginBottom: 10 }}>
        <div className="y-seg"><button aria-pressed={tab === 'bn'} onClick={() => setTab('bn')}>বাংলা</button><button aria-pressed={tab === 'en'} onClick={() => setTab('en')}>English</button></div>
        {can('media.upload') ? <><input ref={file} type="file" accept="image/png,image/jpeg,image/gif,image/webp" hidden onChange={(e) => void insertImage(e.target.files)} /><Button variant="ghost" className="y-btn--sm" onClick={() => file.current?.click()}>🖼 {t('ছবি যোগ করুন', 'Insert image')}</Button></> : null}
        <label className="y-row" style={{ marginLeft: 'auto' }}><span className="y-muted">{t('আনুমানিক মিনিট', 'Minutes')}</span><input className="y-input" style={{ width: 80 }} type="number" min={1} max={600} value={form.estimatedMinutes} disabled={!canEdit} onChange={(e) => setForm({ ...form, estimatedMinutes: e.target.value })} /></label>
      </div>
      <div className="adm-editor">
        <Card title="HTML">
          <textarea ref={tab === 'bn' ? bn : en} className="y-input" style={{ minHeight: 640 }} spellCheck={false} disabled={!canEdit} value={tab === 'bn' ? form.bodyBn : form.bodyEn} onChange={(e) => setForm({ ...form, [tab === 'bn' ? 'bodyBn' : 'bodyEn']: e.target.value })} />
          <p className="y-muted" style={{ marginBottom: 0 }}>{t('স্ক্রিপ্ট, ইভেন্ট হ্যান্ডলার ও ফ্রেম সংরক্ষণের সময় স্বয়ংক্রিয়ভাবে বাদ যায়।', 'Scripts, event handlers and frames are removed automatically when you save.')}</p>
        </Card>
        <Card title={t('প্রিভিউ', 'Preview')}><iframe className="adm-preview" title="preview" sandbox="" srcDoc={preview} /></Card>
      </div>
      <Modal open={!!revs} wide title={t('সংস্করণ ইতিহাস', 'Version history')} onClose={() => setRevs(null)}>
        <table className="y-table"><thead><tr><th>v</th><th>{t('সময়', 'When')}</th><th>{t('শিরোনাম', 'Title')}</th><th>{t('নোট', 'Note')}</th><th /></tr></thead>
          <tbody>{revs?.map((r) => <tr key={r.id}><td>{r.version}{r.version === l.publishedVersion ? ' ✓' : ''}</td><td>{f.dateTime(r.createdAt)}</td><td>{lang === 'bn' ? r.titleBn : r.titleEn}</td><td>{r.note}</td>
            <td>{canEdit && r.version !== l.version ? <Button variant="ghost" className="y-btn--sm" onClick={async () => { if (confirm(t('এই সংস্করণ ফিরিয়ে আনবেন?', 'Restore this version?'))) { await api(`/admin/lessons/${lessonId}/revisions/${r.version}/restore`, { body: {} }); setRevs(null); lesson.reload(); } }}>{t('ফিরিয়ে আনুন', 'Restore')}</Button> : null}</td></tr>)}</tbody></table>
      </Modal>
    </>
  );
}
