'use client';
import { useEffect, useState, type FormEvent } from 'react';
import { Alert, Badge, Button, Card, Empty, Field, Modal, Spinner } from '@/components/ui';
import { api } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { useAction, useApi } from '@/lib/hooks';
import { useLang } from '@/lib/i18n';

type QType = 'SINGLE_CHOICE' | 'MULTI_CHOICE' | 'TRUE_FALSE';
interface Opt { textBn: string; textEn: string; isCorrect: boolean }
interface Q { type: QType; textBn: string; textEn: string; explanationBn: string; explanationEn: string; points: number; options: Opt[] }
interface QuizRef { id: number; status: string; _count: { questions: number; attempts: number } }
interface TModule { id: number; position: number; titleBn: string; titleEn: string; status: string; lessons: { id: number }[]; assessments: QuizRef[] }
interface Tree { id: number; modules: TModule[] }
interface Row { id: number; type: 'MODULE_QUIZ' | 'FINAL'; titleBn: string; titleEn: string; status: string; passMarkPercent: number; _count: { questions: number; attempts: number } }
interface Full extends Row {
  moduleId: number | null; instructionsBn: string | null; instructionsEn: string | null; timeLimitMinutes: number | null; maxAttempts: number | null; questionsPerAttempt: number | null; shuffleOptions: boolean;
  questions: (Omit<Q, 'explanationBn' | 'explanationEn'> & { explanationBn: string | null; explanationEn: string | null })[];
}
type Target = { id?: number; type: 'MODULE_QUIZ' | 'FINAL'; moduleId?: number };

const blankQ = (): Q => ({ type: 'SINGLE_CHOICE', textBn: '', textEn: '', explanationBn: '', explanationEn: '', points: 1, options: [0, 1, 2].map((i) => ({ textBn: '', textEn: '', isCorrect: i === 0 })) });
const TF: Opt[] = [{ textBn: 'সত্য', textEn: 'True', isCorrect: true }, { textBn: 'মিথ্যা', textEn: 'False', isCorrect: false }];
const LETTERS = 'ABCDEFGH';

export default function QuizzesAdmin() {
  const { t, lang } = useLang();
  const { can } = useAuth();
  const courses = useApi<{ id: number }[]>('/admin/courses');
  const courseId = courses.data?.[0]?.id;
  const tree = useApi<Tree>(courseId ? `/admin/courses/${courseId}/tree` : null, {}, [courseId]);
  const list = useApi<Row[]>(courseId ? '/admin/assessments' : null, { query: { courseId } }, [courseId]);
  const [editing, setEditing] = useState<Target | null>(null);
  const act = useAction();
  const name = (x: { titleBn: string; titleEn: string }) => (lang === 'bn' ? x.titleBn : x.titleEn);
  const reload = () => { tree.reload(); list.reload(); };

  // /admin/assessments?module=12 (the "Quiz" button on the content page) opens that module's quiz.
  useEffect(() => {
    const id = Number(new URLSearchParams(window.location.search).get('module'));
    if (!id || !tree.data) return;
    const m = tree.data.modules.find((x) => x.id === id);
    if (m) setEditing({ type: 'MODULE_QUIZ', moduleId: m.id, id: m.assessments[0]?.id });
  }, [tree.data]);

  const setStatus = async (id: number, status: string) => {
    if ((await act.run(async () => { await api(`/admin/assessments/${id}`, { method: 'PATCH', body: { status } }); return true; })) !== undefined) reload();
  };

  const modules = tree.data?.modules ?? [];
  const published = modules.filter((m) => m.assessments[0]?.status === 'PUBLISHED').length;
  const questions = modules.reduce((n, m) => n + (m.assessments[0]?._count.questions ?? 0), 0);
  const attempts = modules.reduce((n, m) => n + (m.assessments[0]?._count.attempts ?? 0), 0);
  const final = list.data?.find((a) => a.type === 'FINAL' && a.status !== 'ARCHIVED');

  return (
    <>
      <h1>{t('কুইজ ও মূল্যায়ন', 'Quizzes & assessment')}</h1>
      <p className="sub">{t('প্রতিটি মডিউলের জন্য কুইজ ও সঠিক উত্তর যোগ করুন। শিক্ষার্থীরা মডিউলের সব পাঠ শেষ করলে কুইজ দেখবে; পরের মডিউলে যেতে ৮০% সঠিক উত্তর লাগবে, আর যতবার খুশি আবার দিতে পারবে।', 'Add a quiz and its correct answers for every module. Learners see the quiz after finishing the module\'s lessons, need 80% correct answers to reach the next module, and can retake it as often as they like.')}</p>
      <Alert>{act.error ?? tree.error ?? list.error}</Alert>
      {!tree.data ? <Spinner /> : (
        <>
          <div className="adm-tiles">
            <div className="adm-tile"><b>{published} / {modules.length}</b><span>{t('মডিউলে প্রকাশিত কুইজ আছে', 'modules with a published quiz')}</span><div className="adm-cover"><i style={{ width: `${modules.length ? (published / modules.length) * 100 : 0}%` }} /></div></div>
            <div className="adm-tile"><b>{questions}</b><span>{t('মোট প্রশ্ন লেখা হয়েছে', 'questions written')}</span></div>
            <div className="adm-tile"><b>{attempts}</b><span>{t('শিক্ষার্থীদের কুইজ চেষ্টা', 'learner attempts')}</span></div>
          </div>

          <Card title={t('মডিউল কুইজ', 'Module quizzes')}>
            <div className="y-table-wrap"><table className="y-table">
              <thead><tr><th>{t('মডিউল', 'Module')}</th><th className="num">{t('পাঠ', 'Lessons')}</th><th>{t('কুইজ', 'Quiz')}</th><th className="num">{t('প্রশ্ন', 'Questions')}</th><th className="num">{t('চেষ্টা', 'Attempts')}</th><th /></tr></thead>
              <tbody>
                {modules.map((m) => {
                  const q = m.assessments[0];
                  return (
                    <tr key={m.id}>
                      <td><b>{m.position}.</b> {name(m)}{m.status !== 'PUBLISHED' ? <> <Badge tone="gray">{t('মডিউল খসড়া', 'module draft')}</Badge></> : null}</td>
                      <td className="num">{m.lessons.length}</td>
                      <td>{q ? <Badge tone={q.status === 'PUBLISHED' ? 'green' : 'yellow'}>{q.status === 'PUBLISHED' ? t('প্রকাশিত', 'Published') : t('খসড়া', 'Draft')}</Badge> : <Badge tone="gray">{t('কুইজ নেই', 'No quiz')}</Badge>}</td>
                      <td className="num">{q?._count.questions ?? '–'}</td>
                      <td className="num">{q?._count.attempts ?? '–'}</td>
                      <td className="y-row" style={{ flexWrap: 'nowrap', justifyContent: 'flex-end' }}>
                        <Button variant={q ? 'soft' : 'primary'} className="y-btn--sm" onClick={() => setEditing({ type: 'MODULE_QUIZ', moduleId: m.id, id: q?.id })}>{q ? t('সম্পাদনা', 'Edit quiz') : `+ ${t('কুইজ যোগ করুন', 'Add quiz')}`}</Button>
                        {q && can('lesson.publish') ? <Button variant={q.status === 'PUBLISHED' ? 'danger' : 'primary'} className="y-btn--sm" onClick={() => void setStatus(q.id, q.status === 'PUBLISHED' ? 'DRAFT' : 'PUBLISHED')}>{q.status === 'PUBLISHED' ? t('নামান', 'Unpublish') : t('প্রকাশ', 'Publish')}</Button> : null}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table></div>
            {!modules.length ? <Empty>{t('কোনো মডিউল নেই।', 'No modules yet.')}</Empty> : null}
          </Card>

          <div style={{ marginTop: 14 }}>
            <Card title={t('চূড়ান্ত মূল্যায়ন', 'Final assessment')} actions={!final ? <Button className="y-btn--sm" onClick={() => setEditing({ type: 'FINAL' })}>+ {t('চূড়ান্ত মূল্যায়ন', 'Final assessment')}</Button> : null}>
              {final ? (
                <div className="y-row" style={{ justifyContent: 'space-between' }}>
                  <div><b>{name(final)}</b> <Badge tone={final.status === 'PUBLISHED' ? 'green' : 'yellow'}>{final.status === 'PUBLISHED' ? t('প্রকাশিত', 'Published') : t('খসড়া', 'Draft')}</Badge><div className="y-muted">{t(`${final._count.questions}টি প্রশ্ন · পাস নম্বর ${final.passMarkPercent}% · ${final._count.attempts} চেষ্টা`, `${final._count.questions} questions · pass mark ${final.passMarkPercent}% · ${final._count.attempts} attempts`)}</div></div>
                  <div className="y-row">
                    <Button variant="soft" className="y-btn--sm" onClick={() => setEditing({ type: 'FINAL', id: final.id })}>{t('সম্পাদনা', 'Edit')}</Button>
                    {can('lesson.publish') ? <Button variant={final.status === 'PUBLISHED' ? 'danger' : 'primary'} className="y-btn--sm" onClick={() => void setStatus(final.id, final.status === 'PUBLISHED' ? 'DRAFT' : 'PUBLISHED')}>{final.status === 'PUBLISHED' ? t('নামান', 'Unpublish') : t('প্রকাশ', 'Publish')}</Button> : null}
                  </div>
                </div>
              ) : <p className="y-muted" style={{ margin: 0 }}>{t('সব মডিউল কুইজে উত্তীর্ণ হলে শিক্ষার্থীরা চূড়ান্ত মূল্যায়ন দেবে। উত্তীর্ণ হলে সনদ তৈরি হয়।', 'Learners take the final assessment after passing every module quiz. Passing it issues the certificate.')}</p>}
            </Card>
          </div>
        </>
      )}
      {editing && courseId ? <QuizEditor courseId={courseId} modules={modules} target={editing} onClose={() => setEditing(null)} onSaved={() => { setEditing(null); reload(); }} /> : null}
    </>
  );
}

function QuizEditor({ courseId, modules, target, onClose, onSaved }: { courseId: number; modules: TModule[]; target: Target; onClose: () => void; onSaved: () => void }) {
  const { t, lang } = useLang();
  const isQuiz = target.type === 'MODULE_QUIZ';
  const mod = modules.find((m) => m.id === target.moduleId);
  const existing = useApi<Full>(target.id ? `/admin/assessments/${target.id}` : null);
  const act = useAction();
  const [meta, setMeta] = useState({
    titleBn: mod ? `মডিউল ${mod.position} কুইজ` : '', titleEn: mod ? `Module ${mod.position} quiz` : '', instructionsBn: '', instructionsEn: '',
    passMarkPercent: 60, timeLimitMinutes: '' as number | '', maxAttempts: '' as number | '', questionsPerAttempt: '' as number | '', shuffleOptions: true,
  });
  const [qs, setQs] = useState<Q[]>([blankQ()]);
  const [loaded, setLoaded] = useState(!target.id);
  const a = existing.data;
  if (a && !loaded) {
    setLoaded(true);
    setMeta({ titleBn: a.titleBn, titleEn: a.titleEn, instructionsBn: a.instructionsBn ?? '', instructionsEn: a.instructionsEn ?? '', passMarkPercent: a.passMarkPercent, timeLimitMinutes: a.timeLimitMinutes ?? '', maxAttempts: a.maxAttempts ?? '', questionsPerAttempt: a.questionsPerAttempt ?? '', shuffleOptions: a.shuffleOptions });
    if (a.questions.length) setQs(a.questions.map((q) => ({ ...q, explanationBn: q.explanationBn ?? '', explanationEn: q.explanationEn ?? '' })));
  }
  const locked = !!a && !isQuiz && a._count.attempts > 0; // a final assessment cannot change once learners have answered it
  const num = (v: number | '') => (v === '' ? undefined : Number(v));
  const setQ = (i: number, patch: Partial<Q>) => setQs((l) => l.map((q, j) => (j === i ? { ...q, ...patch } : q)));
  const setOpt = (i: number, k: number, patch: Partial<Opt>) =>
    setQs((l) => l.map((q, j) => (j !== i ? q : { ...q, options: q.options.map((o, m) => (m === k ? { ...o, ...patch } : q.type === 'MULTI_CHOICE' ? o : patch.isCorrect ? { ...o, isCorrect: false } : o)) })));
  const changeType = (i: number, type: QType) =>
    setQ(i, { type, options: type === 'TRUE_FALSE' ? TF.map((o) => ({ ...o })) : qs[i].type === 'TRUE_FALSE' ? blankQ().options : type === 'SINGLE_CHOICE' ? qs[i].options.map((o, k) => ({ ...o, isCorrect: k === Math.max(0, qs[i].options.findIndex((x) => x.isCorrect)) })) : qs[i].options });
  const problem = (q: Q) => {
    const correct = q.options.filter((o) => o.isCorrect).length;
    return correct === 0 ? t('সঠিক উত্তর চিহ্নিত করুন', 'Mark the correct answer') : q.type !== 'MULTI_CHOICE' && correct > 1 ? t('একটিই সঠিক উত্তর রাখুন', 'Only one answer can be correct') : null;
  };
  const invalid = qs.filter((q) => problem(q)).length;

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const clean = qs.map((q) => ({ ...q, explanationBn: q.explanationBn || undefined, explanationEn: q.explanationEn || undefined }));
    const body = {
      titleBn: meta.titleBn, titleEn: meta.titleEn, instructionsBn: meta.instructionsBn || undefined, instructionsEn: meta.instructionsEn || undefined,
      timeLimitMinutes: num(meta.timeLimitMinutes), questionsPerAttempt: num(meta.questionsPerAttempt), shuffleOptions: meta.shuffleOptions,
      ...(isQuiz ? {} : { passMarkPercent: Number(meta.passMarkPercent), maxAttempts: num(meta.maxAttempts) }),
    };
    const ok = await act.run(async () => {
      if (target.id) {
        await api(`/admin/assessments/${target.id}`, { method: 'PATCH', body });
        if (!locked) await api(`/admin/assessments/${target.id}/questions`, { method: 'PUT', body: { questions: clean } });
      } else {
        await api('/admin/assessments', { body: { courseId, type: target.type, ...(isQuiz ? { moduleId: target.moduleId } : {}), ...body, questions: clean } });
      }
      return true;
    });
    if (ok) onSaved();
  };

  return (
    <Modal open wide title={isQuiz ? `${t('মডিউল কুইজ', 'Module quiz')}${mod ? ` · ${mod.position}. ${lang === 'bn' ? mod.titleBn : mod.titleEn}` : ''}` : t('চূড়ান্ত মূল্যায়ন', 'Final assessment')} onClose={onClose}>
      {!loaded ? <Spinner /> : (
        <form className="y-stack" onSubmit={submit}>
          {isQuiz ? (
            <div className="adm-rule">
              <Badge tone="blue">{t('পাস নম্বর ৮০%', 'Pass mark 80%')}</Badge>
              <Badge tone="blue">{t('যতবার খুশি আবার দেওয়া যাবে', 'Unlimited retakes')}</Badge>
              <Badge tone="blue">{t('সব পাঠ শেষ হলে দেখা যাবে', 'Shown after all lessons')}</Badge>
              <Badge tone="yellow">{t('না পেলে পরের মডিউল বন্ধ থাকবে', 'Next module stays locked until passed')}</Badge>
            </div>
          ) : null}
          <div className="y-grid y-grid--2">
            <Field label="শিরোনাম (বাংলা)"><input className="y-input" required value={meta.titleBn} onChange={(e) => setMeta({ ...meta, titleBn: e.target.value })} /></Field>
            <Field label="Title (English)"><input className="y-input" required value={meta.titleEn} onChange={(e) => setMeta({ ...meta, titleEn: e.target.value })} /></Field>
            <Field label="নির্দেশনা (বাংলা, ঐচ্ছিক)"><textarea className="y-input" value={meta.instructionsBn} onChange={(e) => setMeta({ ...meta, instructionsBn: e.target.value })} /></Field>
            <Field label="Instructions (English, optional)"><textarea className="y-input" value={meta.instructionsEn} onChange={(e) => setMeta({ ...meta, instructionsEn: e.target.value })} /></Field>
          </div>
          <details>
            <summary style={{ cursor: 'pointer', fontWeight: 600 }}>{t('আরও অপশন', 'More options')}</summary>
            <div className="y-grid y-grid--3" style={{ marginTop: 10 }}>
              {!isQuiz ? <Field label={t('পাস নম্বর (%)', 'Pass mark (%)')}><input className="y-input" type="number" min={1} max={100} value={meta.passMarkPercent} onChange={(e) => setMeta({ ...meta, passMarkPercent: Number(e.target.value) })} /></Field> : null}
              {!isQuiz ? <Field label={t('সর্বোচ্চ চেষ্টা', 'Max attempts')} hint={t('ফাঁকা = সীমাহীন', 'blank = unlimited')}><input className="y-input" type="number" min={1} value={meta.maxAttempts} onChange={(e) => setMeta({ ...meta, maxAttempts: e.target.value === '' ? '' : Number(e.target.value) })} /></Field> : null}
              <Field label={t('সময় (মিনিট)', 'Time limit (min)')} hint={t('ফাঁকা = সীমাহীন', 'blank = none')}><input className="y-input" type="number" min={1} value={meta.timeLimitMinutes} onChange={(e) => setMeta({ ...meta, timeLimitMinutes: e.target.value === '' ? '' : Number(e.target.value) })} /></Field>
              <Field label={t('প্রতি চেষ্টায় প্রশ্ন', 'Questions per attempt')} hint={t('বড় প্রশ্নভান্ডার থেকে এলোমেলো বাছাই। ফাঁকা = সব', 'random pick from a bigger bank; blank = all')}><input className="y-input" type="number" min={1} value={meta.questionsPerAttempt} onChange={(e) => setMeta({ ...meta, questionsPerAttempt: e.target.value === '' ? '' : Number(e.target.value) })} /></Field>
            </div>
            <label className="y-check" style={{ marginTop: 10 }}><input type="checkbox" checked={meta.shuffleOptions} onChange={(e) => setMeta({ ...meta, shuffleOptions: e.target.checked })} /><span>{t('অপশনের ক্রম এলোমেলো করুন', 'Shuffle the order of answers')}</span></label>
          </details>
          {locked ? <Alert kind="warn">{t('শিক্ষার্থীরা এই মূল্যায়ন দিয়েছে, তাই প্রশ্ন বদলানো যাবে না।', 'Learners have already taken this assessment, so its questions are locked.')}</Alert> : null}
          {isQuiz && a && a._count.attempts > 0 ? <Alert kind="info">{t('শিক্ষার্থীরা এই কুইজ দিয়েছে। প্রশ্ন বদলালে যারা অর্ধেক করেছে তাদের চেষ্টা বাতিল হবে; আগের পাস/ফল বহাল থাকবে।', 'Learners have taken this quiz. Changing questions ends attempts that are in progress; earlier passes and scores stay.')}</Alert> : null}

          {qs.map((q, i) => {
            const warn = problem(q);
            return (
              <div className={`adm-q${warn ? ' is-invalid' : ''}`} key={i}>
                <div className="adm-qhead">
                  <span className="adm-qnum">{i + 1}</span>
                  <select className="y-input" style={{ width: 'auto' }} disabled={locked} value={q.type} onChange={(e) => changeType(i, e.target.value as QType)}><option value="SINGLE_CHOICE">{t('একটি সঠিক উত্তর', 'Single answer')}</option><option value="MULTI_CHOICE">{t('একাধিক সঠিক উত্তর', 'Multiple answers')}</option><option value="TRUE_FALSE">{t('সত্য / মিথ্যা', 'True / False')}</option></select>
                  <label className="y-row"><span className="y-muted">{t('নম্বর', 'Points')}</span><input className="y-input" style={{ width: 70 }} type="number" min={1} max={20} disabled={locked} value={q.points} onChange={(e) => setQ(i, { points: Number(e.target.value) })} /></label>
                  {warn ? <span className="adm-q__warn">⚠ {warn}</span> : null}
                  {!locked && qs.length > 1 ? <Button type="button" variant="danger" className="y-btn--sm" style={warn ? undefined : { marginLeft: 'auto' }} onClick={() => setQs((l) => l.filter((_, j) => j !== i))}>{t('মুছুন', 'Remove')}</Button> : null}
                </div>
                <div className="y-grid y-grid--2">
                  <input className="y-input" placeholder="প্রশ্ন (বাংলা)" required disabled={locked} value={q.textBn} onChange={(e) => setQ(i, { textBn: e.target.value })} />
                  <input className="y-input" placeholder="Question (English)" required disabled={locked} value={q.textEn} onChange={(e) => setQ(i, { textEn: e.target.value })} />
                </div>
                {q.options.map((o, k) => (
                  <div className={`adm-opt${o.isCorrect ? ' is-correct' : ''}`} key={k}>
                    <input type={q.type === 'MULTI_CHOICE' ? 'checkbox' : 'radio'} name={`q${i}`} title={t('সঠিক উত্তর', 'Correct answer')} aria-label={t('সঠিক উত্তর', 'Correct answer')} disabled={locked} checked={o.isCorrect} onChange={(e) => setOpt(i, k, { isCorrect: e.target.checked })} />
                    <input className="y-input" placeholder={`${LETTERS[k]}. অপশন (বাংলা)`} required disabled={locked || q.type === 'TRUE_FALSE'} value={o.textBn} onChange={(e) => setOpt(i, k, { textBn: e.target.value })} />
                    <input className="y-input" placeholder={`${LETTERS[k]}. Option (English)`} required disabled={locked || q.type === 'TRUE_FALSE'} value={o.textEn} onChange={(e) => setOpt(i, k, { textEn: e.target.value })} />
                    {!locked && q.type !== 'TRUE_FALSE' && q.options.length > 2 ? <button type="button" className="y-modal__x" aria-label="Remove option" onClick={() => setQ(i, { options: q.options.filter((_, m) => m !== k) })}>×</button> : <span className="adm-opt__tag">{o.isCorrect ? '✓' : ''}</span>}
                  </div>
                ))}
                {!locked && q.type !== 'TRUE_FALSE' && q.options.length < 8 ? <Button type="button" variant="ghost" className="y-btn--sm" style={{ marginTop: 8 }} onClick={() => setQ(i, { options: [...q.options, { textBn: '', textEn: '', isCorrect: false }] })}>+ {t('অপশন', 'Option')}</Button> : null}
                <div className="y-grid y-grid--2" style={{ marginTop: 10 }}>
                  <input className="y-input" placeholder="ব্যাখ্যা (বাংলা, ঐচ্ছিক)" disabled={locked} value={q.explanationBn} onChange={(e) => setQ(i, { explanationBn: e.target.value })} />
                  <input className="y-input" placeholder="Explanation (English, optional): shown after the quiz" disabled={locked} value={q.explanationEn} onChange={(e) => setQ(i, { explanationEn: e.target.value })} />
                </div>
              </div>
            );
          })}
          <Alert>{act.error}</Alert>
          <div className="adm-sticky">
            <div className="y-row">
              {!locked ? <Button type="button" variant="soft" onClick={() => setQs((l) => [...l, blankQ()])}>+ {t('প্রশ্ন যোগ করুন', 'Add question')}</Button> : null}
              <span className="y-muted">{t(`${qs.length}টি প্রশ্ন`, `${qs.length} questions`)}{invalid ? ` · ⚠ ${invalid}` : ''}</span>
            </div>
            <Button type="submit" busy={act.busy} disabled={invalid > 0}>{t('সংরক্ষণ', 'Save')}</Button>
          </div>
        </form>
      )}
    </Modal>
  );
}
