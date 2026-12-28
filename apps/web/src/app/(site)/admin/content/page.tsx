'use client';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useRef, useState, type CSSProperties, type FormEvent } from 'react';
import { Alert, Badge, Button, Card, Field, Modal, Spinner } from '@/components/ui';
import { ImageField } from '@/components/admin/media';
import { ColorField } from '@/components/admin/fields';
import { api } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { useAction, useApi } from '@/lib/hooks';
import { useLang } from '@/lib/i18n';

type Status = 'DRAFT' | 'IN_REVIEW' | 'PUBLISHED' | 'ARCHIVED';
interface Course { id: number; slug: string; titleBn: string; titleEn: string; status: Status; _count: { modules: number; enrollments: number } }
interface TLesson { id: number; position: number; titleBn: string; titleEn: string; status: Status; version: number; publishedVersion: number | null; widgets: string[] }
interface TModule { id: number; position: number; icon: string | null; titleBn: string; titleEn: string; descriptionBn: string | null; descriptionEn: string | null; heroImageUrl: string | null; heroImageUrlEn: string | null; heroMode: 'BACKGROUND' | 'BANNER'; heroOverlay: number; heroStatShow: boolean; heroStatBg: string; heroStatColor: string; heroStatX: number; heroStatY: number; status: Status; lessons: TLesson[]; assessments?: { id: number; status: Status; _count: { questions: number; attempts: number } }[] }
interface Tree { id: number; slug: string; titleBn: string; titleEn: string; descriptionBn: string | null; descriptionEn: string | null; status: Status; passMarkPercent: number; validityMonths: number; modules: TModule[] }

export default function ContentPage() {
  const { t, lang } = useLang();
  const { can } = useAuth();
  const router = useRouter();
  const courses = useApi<Course[]>('/admin/courses');
  const [picked, setPicked] = useState<number | null>(null);
  const courseId = picked ?? courses.data?.[0]?.id ?? null;
  const tree = useApi<Tree>(courseId ? `/admin/courses/${courseId}/tree` : null, {}, [courseId]);
  const act = useAction();
  const [modal, setModal] = useState<null | { kind: 'module'; edit?: TModule } | { kind: 'lesson'; module: TModule } | { kind: 'course' }>(null);
  const canEdit = can('content.manage');
  const publisher = can('lesson.publish');
  const name = (x: { titleBn: string; titleEn: string }) => (lang === 'bn' ? x.titleBn : x.titleEn);
  const run = async (fn: () => Promise<unknown>) => { if ((await act.run(async () => { await fn(); return true; })) !== undefined) tree.reload(); };
  const move = (list: { id: number }[], i: number, dir: -1 | 1, url: string) => {
    const ids = list.map((x) => x.id);
    [ids[i], ids[i + dir]] = [ids[i + dir], ids[i]];
    void run(() => api(url, { body: { ids } }));
  };
  const tone = (s: Status) => (s === 'PUBLISHED' ? 'green' : s === 'IN_REVIEW' ? 'yellow' : s === 'ARCHIVED' ? 'gray' : 'blue');
  const label = (s: Status) => ({ PUBLISHED: t('প্রকাশিত', 'Published'), IN_REVIEW: t('রিভিউতে', 'In review'), DRAFT: t('খসড়া', 'Draft'), ARCHIVED: t('আর্কাইভ', 'Archived') })[s];
  const tr = tree.data;

  return (
    <>
      <h1>{t('কোর্স কনটেন্ট', 'Course content')}</h1>
      <p className="sub">{t('মডিউল ও পাঠ সম্পাদনা করুন। সম্পাদকের পরিবর্তন প্রকাশকের অনুমোদনের আগে শিক্ষার্থীরা দেখে না।', 'Edit modules and lessons. Learners do not see an editor’s changes until a publisher approves them.')}</p>
      <Alert>{act.error}</Alert>
      {!tr ? <Spinner /> : (
        <>
          <Card
            title={<>{name(tr)} <Badge tone={tone(tr.status)}>{label(tr.status)}</Badge></>}
            actions={<>
              {courses.data && courses.data.length > 1 ? <select className="y-input" value={courseId ?? ''} onChange={(e) => setPicked(Number(e.target.value))}>{courses.data.map((c) => <option key={c.id} value={c.id}>{name(c)}</option>)}</select> : null}
              {canEdit ? <Button variant="ghost" className="y-btn--sm" onClick={() => setModal({ kind: 'course' })}>{t('কোর্স তথ্য', 'Course settings')}</Button> : null}
              {publisher ? <Button variant={tr.status === 'PUBLISHED' ? 'danger' : 'primary'} className="y-btn--sm" onClick={() => void run(() => api(`/admin/courses/${tr.id}`, { method: 'PATCH', body: { status: tr.status === 'PUBLISHED' ? 'DRAFT' : 'PUBLISHED' } }))}>{tr.status === 'PUBLISHED' ? t('অপ্রকাশিত করুন', 'Unpublish course') : t('কোর্স প্রকাশ করুন', 'Publish course')}</Button> : null}
              {canEdit ? <Button className="y-btn--sm" onClick={() => setModal({ kind: 'module' })}>+ {t('মডিউল', 'Module')}</Button> : null}
            </>}>
            <p className="y-muted" style={{ margin: 0 }}>{t(`পাস নম্বর ${tr.passMarkPercent}% · সনদের মেয়াদ ${tr.validityMonths} মাস · ${tr.modules.length}টি মডিউল`, `Pass mark ${tr.passMarkPercent}% · certificate valid ${tr.validityMonths} months · ${tr.modules.length} modules`)}</p>
          </Card>
          <div className="adm-tree" style={{ marginTop: 14 }}>
            {tr.modules.map((m, mi) => (
              <details key={m.id} open={mi === 0}>
                <summary>
                  <span>{m.icon ?? '📘'} {t('মডিউল', 'Module')} {m.position}: {name(m)}</span>
                  <Badge tone={tone(m.status)}>{label(m.status)}</Badge>
                  <span className="y-muted" style={{ fontWeight: 400 }}>{m.lessons.length} {t('পাঠ', 'lessons')}</span>
                  {m.assessments?.[0] ? <Badge tone={m.assessments[0].status === 'PUBLISHED' ? 'green' : 'yellow'}>📝 {t('কুইজ', 'Quiz')}: {m.assessments[0]._count.questions}</Badge> : <Badge tone="gray">{t('কুইজ নেই', 'No quiz')}</Badge>}
                  <span style={{ marginRight: 'auto' }} />
                  <span className="y-row" style={{ flexWrap: 'nowrap' }} onClick={(e) => e.preventDefault()}>
                    {canEdit ? <>
                      <Button variant="ghost" className="y-btn--sm" disabled={mi === 0} onClick={() => move(tr.modules, mi, -1, `/admin/courses/${tr.id}/modules/reorder`)}>▲</Button>
                      <Button variant="ghost" className="y-btn--sm" disabled={mi === tr.modules.length - 1} onClick={() => move(tr.modules, mi, 1, `/admin/courses/${tr.id}/modules/reorder`)}>▼</Button>
                      <Button variant="ghost" className="y-btn--sm" onClick={() => setModal({ kind: 'module', edit: m })}>{t('সম্পাদনা', 'Edit')}</Button>
                      <Button variant="soft" className="y-btn--sm" onClick={() => setModal({ kind: 'lesson', module: m })}>+ {t('পাঠ', 'Lesson')}</Button>
                      <Link className="y-btn y-btn--soft y-btn--sm" href={`/admin/assessments?module=${m.id}`}>📝 {m.assessments?.[0] ? t('কুইজ সম্পাদনা', 'Edit quiz') : t('কুইজ যোগ', 'Add quiz')}</Link>
                    </> : null}
                    {publisher ? <Button variant={m.status === 'PUBLISHED' ? 'danger' : 'primary'} className="y-btn--sm" onClick={() => void run(() => api(`/admin/modules/${m.id}`, { method: 'PATCH', body: { status: m.status === 'PUBLISHED' ? 'DRAFT' : 'PUBLISHED' } }))}>{m.status === 'PUBLISHED' ? t('অপ্রকাশিত', 'Unpublish') : t('প্রকাশ', 'Publish')}</Button> : null}
                  </span>
                </summary>
                <div className="adm-tree__lessons">
                  {m.lessons.map((l, li) => (
                    <div className="adm-tree__lesson" key={l.id}>
                      <span className="y-muted">{l.position}.</span>
                      <span className="t"><Link href={`/admin/content/lesson/${l.id}`}>{name(l)}</Link></span>
                      {l.publishedVersion ? <Badge tone="green">{t('লাইভ', 'Live')} v{l.publishedVersion}</Badge> : null}
                      {l.status === 'IN_REVIEW' ? <Badge tone="yellow">{t('রিভিউতে', 'In review')}</Badge> : l.publishedVersion && l.status !== 'PUBLISHED' ? <Badge tone="yellow">{t('নতুন খসড়া', 'Newer draft')}</Badge> : !l.publishedVersion ? <Badge tone="blue">{t('খসড়া', 'Draft')}</Badge> : null}
                      {l.widgets.length ? <Badge tone="gray">{t('ইন্টারঅ্যাকটিভ', 'interactive')}</Badge> : null}
                      <span className="y-row" style={{ flexWrap: 'nowrap' }}>
                        {canEdit ? <>
                          <Button variant="ghost" className="y-btn--sm" disabled={li === 0} onClick={() => move(m.lessons, li, -1, `/admin/modules/${m.id}/lessons/reorder`)}>▲</Button>
                          <Button variant="ghost" className="y-btn--sm" disabled={li === m.lessons.length - 1} onClick={() => move(m.lessons, li, 1, `/admin/modules/${m.id}/lessons/reorder`)}>▼</Button>
                        </> : null}
                        <Link className="y-btn y-btn--soft y-btn--sm" href={`/admin/content/lesson/${l.id}`}>{t('সম্পাদনা', 'Edit')}</Link>
                        {can('lesson.submit') && !publisher && l.status === 'DRAFT' ? <Button variant="ghost" className="y-btn--sm" onClick={() => void run(() => api(`/admin/lessons/${l.id}/submit`, { body: {} }))}>{t('রিভিউয়ে পাঠান', 'Submit')}</Button> : null}
                        {publisher && l.status !== 'PUBLISHED' ? <Button className="y-btn--sm" onClick={() => void run(() => api(`/admin/lessons/${l.id}/publish`, { body: {} }))}>{t('প্রকাশ', 'Publish')}</Button> : null}
                        {publisher && l.publishedVersion ? <Button variant="danger" className="y-btn--sm" onClick={() => void run(() => api(`/admin/lessons/${l.id}/unpublish`, { body: {} }))}>{t('নামান', 'Unpublish')}</Button> : null}
                      </span>
                    </div>
                  ))}
                  {!m.lessons.length ? <p className="y-empty">{t('এই মডিউলে এখনও পাঠ নেই।', 'No lessons in this module yet.')}</p> : null}
                </div>
              </details>
            ))}
          </div>
        </>
      )}
      {modal?.kind === 'module' && tr ? <ModuleModal courseId={tr.id} edit={modal.edit} onClose={() => setModal(null)} onDone={() => { setModal(null); tree.reload(); }} /> : null}
      {modal?.kind === 'lesson' ? <LessonModal module={modal.module} onClose={() => setModal(null)} onCreated={(id) => router.push(`/admin/content/lesson/${id}`)} /> : null}
      {modal?.kind === 'course' && tr ? <CourseModal course={tr} onClose={() => setModal(null)} onDone={() => { setModal(null); tree.reload(); }} /> : null}
    </>
  );
}

const safeImage = (u: string) => (/^(\/(?!\/)|https:\/\/)[^\s"'()<>\\]+$/.test(u) ? u : '');

const clamp95 = (v: number) => Math.max(0, Math.min(95, Math.round(v)));

function ModuleModal({ courseId, edit, onClose, onDone }: { courseId: number; edit?: TModule; onClose: () => void; onDone: () => void }) {
  const { t } = useLang();
  const act = useAction();
  const stageRef = useRef<HTMLDivElement>(null);
  const [f, setF] = useState({
    titleBn: edit?.titleBn ?? '', titleEn: edit?.titleEn ?? '', descriptionBn: edit?.descriptionBn ?? '', descriptionEn: edit?.descriptionEn ?? '', icon: edit?.icon ?? '',
    heroImageUrl: edit?.heroImageUrl ?? '', heroImageUrlEn: edit?.heroImageUrlEn ?? '',
    heroMode: (edit?.heroMode ?? 'BACKGROUND') as 'BACKGROUND' | 'BANNER', heroOverlay: edit?.heroOverlay ?? 55,
    heroStatShow: edit?.heroStatShow ?? true, heroStatBg: edit?.heroStatBg ?? '#8FCBFF', heroStatColor: edit?.heroStatColor ?? '#0B1B2B',
    heroStatX: edit?.heroStatX ?? 7, heroStatY: edit?.heroStatY ?? 72,
  });
  const preview = safeImage(f.heroImageUrl) || safeImage(f.heroImageUrlEn);

  const startDrag = (e: React.PointerEvent<HTMLUListElement>) => {
    const box = stageRef.current?.getBoundingClientRect();
    if (!box) return;
    const sx = e.clientX, sy = e.clientY, x0 = f.heroStatX, y0 = f.heroStatY;
    const move = (ev: PointerEvent) => setF((s) => ({
      ...s,
      heroStatX: clamp95(x0 + ((ev.clientX - sx) / box.width) * 100),
      heroStatY: clamp95(y0 + ((ev.clientY - sy) / box.height) * 100),
    }));
    const up = () => { window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', up); };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
  };

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const body = {
      ...f, icon: f.icon || undefined, descriptionBn: f.descriptionBn || undefined, descriptionEn: f.descriptionEn || undefined,
      heroOverlay: Number(f.heroOverlay), heroStatX: Number(f.heroStatX), heroStatY: Number(f.heroStatY),
    };
    if (await act.run(() => (edit ? api(`/admin/modules/${edit.id}`, { method: 'PATCH', body }) : api('/admin/modules', { body: { courseId, ...body } })))) onDone();
  };

  return (
    <Modal open wide title={edit ? t('মডিউল সম্পাদনা', 'Edit module') : t('নতুন মডিউল', 'New module')} onClose={onClose}>
      <form className="y-stack" onSubmit={submit}>
        <Field label="শিরোনাম (বাংলা)"><input className="y-input" value={f.titleBn} onChange={(e) => setF({ ...f, titleBn: e.target.value })} required /></Field>
        <Field label="Title (English)"><input className="y-input" value={f.titleEn} onChange={(e) => setF({ ...f, titleEn: e.target.value })} required /></Field>
        <Field label="বিবরণ (বাংলা)"><textarea className="y-input" value={f.descriptionBn} onChange={(e) => setF({ ...f, descriptionBn: e.target.value })} /></Field>
        <Field label="Description (English)"><textarea className="y-input" value={f.descriptionEn} onChange={(e) => setF({ ...f, descriptionEn: e.target.value })} /></Field>
        <Field label={t('আইকন (ইমোজি)', 'Icon (emoji)')}><input className="y-input" value={f.icon} maxLength={8} onChange={(e) => setF({ ...f, icon: e.target.value })} /></Field>

        <ImageField label={t('ব্যানার ছবি (বাংলা পাতার জন্য)', 'Banner picture (Bengali page)')} value={f.heroImageUrl} onChange={(v) => setF({ ...f, heroImageUrl: v })} hint={t('প্রস্তাবিত মাপ ১৬০০×৭৩০ পিক্সেল।', 'Suggested size 1600×730 px.')} />
        <ImageField label={t('ইংরেজি পাতার জন্য ছবি (ঐচ্ছিক)', 'Picture for the English page (optional)')} value={f.heroImageUrlEn} onChange={(v) => setF({ ...f, heroImageUrlEn: v })} hint={t('না দিলে বাংলা ছবিই দেখাবে।', 'If empty, the Bengali picture is used.')} />

        {preview ? (
          <>
            <Field label={t('ছবি কীভাবে দেখাবে', 'How the picture is used')}>
              <div className="y-stack">
                <label className="y-check"><input type="radio" name="heroMode" checked={f.heroMode === 'BANNER'} onChange={() => setF({ ...f, heroMode: 'BANNER' })} /><span>{t('পুরো ব্যানার ছবি: ছবিতে শিরোনাম ও লেখা আছে, ছবিটি সম্পূর্ণ দেখান', 'Full banner picture: the picture already contains the title and text, show it whole')}</span></label>
                <label className="y-check"><input type="radio" name="heroMode" checked={f.heroMode === 'BACKGROUND'} onChange={() => setF({ ...f, heroMode: 'BACKGROUND' })} /><span>{t('ব্যাকগ্রাউন্ড: ছবির উপরে মডিউলের শিরোনাম ও বিবরণ দেখান', 'Background: show the module title and description on top of the picture')}</span></label>
              </div>
            </Field>

            {f.heroMode === 'BACKGROUND' ? (
              <>
                <Field label={`${t('ওভারলে গাঢ়ত্ব', 'Overlay darkness')}: ${f.heroOverlay}%`} hint={t('লেখা পড়া কঠিন হলে বাড়ান।', 'Raise it if the title is hard to read.')}>
                  <input type="range" min={0} max={90} step={5} value={f.heroOverlay} onChange={(e) => setF({ ...f, heroOverlay: Number(e.target.value) })} />
                </Field>
                <div className="mhero-preview" style={{ '--hero-image': `url("${preview}")`, '--hero-overlay': f.heroOverlay / 100 } as CSSProperties}>
                  {f.titleBn || f.titleEn || t('মডিউলের শিরোনাম', 'Module title')}
                </div>
              </>
            ) : (
              <>
                <label className="y-check"><input type="checkbox" checked={f.heroStatShow} onChange={(e) => setF({ ...f, heroStatShow: e.target.checked })} /><span>{t('ছবির উপরে মোট পাঠ, সম্পন্ন ও অগ্রগতি দেখান', 'Show lessons, done and progress on the picture')}</span></label>
                {f.heroStatShow ? (
                  <>
                    <div className="adm-bi">
                      <ColorField label={t('ব্যাকগ্রাউন্ড রঙ', 'Background colour')} value={f.heroStatBg} onChange={(v) => setF({ ...f, heroStatBg: v })} />
                      <ColorField label={t('লেখার রঙ', 'Text colour')} value={f.heroStatColor} onChange={(v) => setF({ ...f, heroStatColor: v })} />
                    </div>
                    <div className="adm-bi">
                      <Field label={`${t('বাম থেকে দূরত্ব', 'From the left')}: ${f.heroStatX}%`}><input type="range" min={0} max={95} value={f.heroStatX} onChange={(e) => setF({ ...f, heroStatX: Number(e.target.value) })} /></Field>
                      <Field label={`${t('উপর থেকে দূরত্ব', 'From the top')}: ${f.heroStatY}%`}><input type="range" min={0} max={95} value={f.heroStatY} onChange={(e) => setF({ ...f, heroStatY: Number(e.target.value) })} /></Field>
                    </div>
                  </>
                ) : null}
                <p className="y-muted">{t('সংখ্যাগুলো টেনে ছবির ফাঁকা জায়গায় বসান।', 'Drag the numbers to the empty space in your picture.')}</p>
                <div className="mhero-stage" ref={stageRef}>
                  <img src={preview} alt="" draggable={false} />
                  {f.heroStatShow ? (
                    <ul className="mhero-stats" onPointerDown={startDrag} style={{ left: `${f.heroStatX}%`, top: `${f.heroStatY}%`, '--stat-bg': f.heroStatBg, '--stat-fg': f.heroStatColor } as CSSProperties}>
                      {[['11', t('মোট পাঠ', 'Lessons')], ['1', t('সম্পন্ন', 'Done')], ['9%', t('অগ্রগতি', 'Progress')]].map(([n, l]) => <li key={l}><b>{n}</b><span>{l}</span></li>)}
                    </ul>
                  ) : null}
                </div>
              </>
            )}
          </>
        ) : null}

        <Alert>{act.error}</Alert>
        <Button type="submit" busy={act.busy}>{t('সংরক্ষণ', 'Save')}</Button>
      </form>
    </Modal>
  );
}

function LessonModal({ module: m, onClose, onCreated }: { module: TModule; onClose: () => void; onCreated: (id: number) => void }) {
  const { t, lang } = useLang();
  const act = useAction();
  const [f, setF] = useState({ titleBn: '', titleEn: '' });
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const r = await act.run(() => api<{ id: number }>('/admin/lessons', { body: { moduleId: m.id, ...f } }));
    if (r) onCreated(r.id);
  };
  return (
    <Modal open title={t('নতুন পাঠ', 'New lesson') + ` · ${lang === 'bn' ? m.titleBn : m.titleEn}`} onClose={onClose}>
      <form className="y-stack" onSubmit={submit}>
        <Field label="শিরোনাম (বাংলা)"><input className="y-input" value={f.titleBn} onChange={(e) => setF({ ...f, titleBn: e.target.value })} required /></Field>
        <Field label="Title (English)"><input className="y-input" value={f.titleEn} onChange={(e) => setF({ ...f, titleEn: e.target.value })} required /></Field>
        <Alert>{act.error}</Alert>
        <Button type="submit" busy={act.busy}>{t('তৈরি করে সম্পাদনা শুরু করুন', 'Create and start editing')}</Button>
      </form>
    </Modal>
  );
}

function CourseModal({ course, onClose, onDone }: { course: Tree; onClose: () => void; onDone: () => void }) {
  const { t } = useLang();
  const act = useAction();
  const [f, setF] = useState({ titleBn: course.titleBn, titleEn: course.titleEn, descriptionBn: course.descriptionBn ?? '', descriptionEn: course.descriptionEn ?? '', passMarkPercent: course.passMarkPercent, validityMonths: course.validityMonths });
  const submit = async (e: FormEvent) => { e.preventDefault(); if (await act.run(() => api(`/admin/courses/${course.id}`, { method: 'PATCH', body: f }))) onDone(); };
  return (
    <Modal open title={t('কোর্স তথ্য', 'Course settings')} onClose={onClose}>
      <form className="y-stack" onSubmit={submit}>
        <Field label="শিরোনাম (বাংলা)"><input className="y-input" value={f.titleBn} onChange={(e) => setF({ ...f, titleBn: e.target.value })} required /></Field>
        <Field label="Title (English)"><input className="y-input" value={f.titleEn} onChange={(e) => setF({ ...f, titleEn: e.target.value })} required /></Field>
        <Field label="বিবরণ (বাংলা)"><textarea className="y-input" value={f.descriptionBn} onChange={(e) => setF({ ...f, descriptionBn: e.target.value })} /></Field>
        <Field label="Description (English)"><textarea className="y-input" value={f.descriptionEn} onChange={(e) => setF({ ...f, descriptionEn: e.target.value })} /></Field>
        <div className="y-grid y-grid--2">
          <Field label={t('পাস নম্বর (%)', 'Pass mark (%)')}><input className="y-input" type="number" min={1} max={100} value={f.passMarkPercent} onChange={(e) => setF({ ...f, passMarkPercent: Number(e.target.value) })} /></Field>
          <Field label={t('সনদের মেয়াদ (মাস)', 'Certificate validity (months)')}><input className="y-input" type="number" min={1} max={120} value={f.validityMonths} onChange={(e) => setF({ ...f, validityMonths: Number(e.target.value) })} /></Field>
        </div>
        <Alert>{act.error}</Alert>
        <Button type="submit" busy={act.busy}>{t('সংরক্ষণ', 'Save')}</Button>
      </form>
    </Modal>
  );
}
