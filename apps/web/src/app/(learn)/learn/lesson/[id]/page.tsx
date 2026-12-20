'use client';
import { useParams, useRouter } from 'next/navigation';
import { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { api, errorText } from '@/lib/api';
import { useCourse } from '@/lib/course';
import { useApi } from '@/lib/hooks';
import { useFmt, useLang } from '@/lib/i18n';
import type { LessonData } from '@/lib/types';
import { attachConnectors } from '@/widgets/connectors';
import { hasWidget, Widget } from '@/widgets/registry';

const scrollContentToTop = () => {
  for (const id of ['contentArea', 'main']) document.getElementById(id)?.scrollTo?.(0, 0);
  window.scrollTo(0, 0);
};

export default function LessonPage() {
  const { id } = useParams<{ id: string }>();
  const lessonId = Number(id);
  const { lang, t } = useLang();
  const f = useFmt();
  const router = useRouter();
  const { outline, overview, refresh, setNav } = useCourse();
  // Editors open /learn/lesson/ID?preview=1 to see the working copy exactly as learners will.
  const preview = typeof window !== 'undefined' && new URLSearchParams(window.location.search).get('preview') === '1';
  // A module opens only after the quiz of the module before it is passed: skip the request and explain why.
  const ownModule = outline?.modules.find((m) => m.lessons.some((l) => l.id === lessonId));
  const ownState = overview?.moduleStates.find((s) => s.moduleId === ownModule?.id);
  const lockedBy = !preview && ownState?.locked ? overview?.moduleStates.find((s) => s.moduleId === ownState.lockedByModuleId) : undefined;
  const lesson = useApi<LessonData>(lockedBy ? null : `/lessons/${lessonId}`, { query: { lang: 'both', preview: preview ? 1 : undefined } }, [lessonId, !!lockedBy]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const data = lesson.data;
  const completed = overview?.lessons[String(lessonId)] === 'COMPLETED';

  // Remember where the learner is and start their clock on the first lesson.
  useEffect(() => {
    if (!lessonId || preview) return;
    api(`/learning/lessons/${lessonId}/open`, { body: {} }).then(() => refresh()).catch(() => undefined);
    scrollContentToTop();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lessonId]);

  /** Marks the lesson complete; the bottom bar then moves on to whatever comes next. */
  const complete = async (): Promise<boolean> => {
    setBusy(true); setError(null);
    try {
      await api(`/learning/lessons/${lessonId}/complete`, { body: {} });
      refresh();
      return true;
    } catch (e) {
      setError(errorText(e));
      return false;
    } finally {
      setBusy(false);
    }
  };

  const title = data ? (lang === 'bn' ? data.titleBn : data.titleEn) : '';
  useEffect(() => {
    if (!data) return;
    setNav({ completed, busy: busy || preview, complete });
    return () => setNav(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [data, completed, busy, preview]);

  const html = useMemo(() => {
    const body = (lang === 'bn' ? data?.bodyBn : data?.bodyEn) || data?.bodyBn || data?.bodyEn || '';
    return body.replace(/<img /g, '<img loading="lazy" ');
  }, [data, lang]);

  // Interactive parts of a lesson: chart slots (<div data-widget="...">) become React components, and the
  // communication diagrams get their connector arrows. The lesson HTML itself stays plain, editable markup.
  const body = useRef<HTMLDivElement>(null);
  const [slots, setSlots] = useState<{ el: HTMLElement; key: string }[]>([]);
  useEffect(() => {
    const root = body.current;
    if (!root) return;
    const found = [...root.querySelectorAll<HTMLElement>('[data-widget]')].map((el) => ({ el, key: el.dataset.widget ?? '' }));
    for (const { el, key } of found) {
      if (hasWidget(key)) { el.textContent = ''; el.className = 'widget-slot'; }
      else { el.className = 'widget-slot lx-widget-note'; el.textContent = t('এই ইন্টারঅ্যাকটিভ অংশটি শীঘ্রই যুক্ত হবে।', 'This interactive part is coming soon.'); }
    }
    setSlots(found.filter((f) => hasWidget(f.key)));
    const stop = attachConnectors(root);
    return () => { stop(); setSlots([]); };
  }, [html, t, data]);

  if (lockedBy) {
    const n = (outline?.modules.findIndex((m) => m.id === lockedBy.moduleId) ?? 0) + 1;
    return (
      <div className="lx-page">
        <div className="module-lock" role="status">
          <span className="module-lock__icon" aria-hidden="true">🔒</span>
          <p>{t(`এই পাঠটি বন্ধ। খুলতে মডিউল ${n}-এর কুইজে কমপক্ষে ৮০% নম্বর পেতে হবে।`, `This lesson is locked. Score at least 80% on the Module ${n} quiz to unlock it.`)}</p>
          {lockedBy.quiz ? <button type="button" className="lx-btn lx-btn--primary" onClick={() => router.push(`/learn/quiz/${lockedBy.quiz!.id}`)}>{t(`মডিউল ${n} কুইজে যান`, `Go to the Module ${n} quiz`)} →</button> : null}
        </div>
      </div>
    );
  }
  if (lesson.loading) return <div className="lx-page"><p>…</p></div>;
  if (lesson.error || !data) return <div className="lx-page"><div className="lx-card"><h2>{t('পাঠটি পাওয়া যায়নি', 'Lesson not found')}</h2><p>{lesson.error}</p></div></div>;

  // Same structure as the old page (<article><div class="lesson-body"> heading, meta, then the lesson's own markup),
  // so the original CSS applies to it unchanged.
  const moduleTitle = lang === 'bn' ? data.moduleTitleBn : data.moduleTitleEn;
  const dot = '<span class="lesson-meta__dot" aria-hidden="true"></span>';
  const meta =
    `<span class="${lang}">${esc(moduleTitle)}</span>` +
    (data.estimatedMinutes ? `${dot}<span class="${lang}">${esc(t(`প্রায় ${f.n(data.estimatedMinutes)} মিনিট`, `About ${data.estimatedMinutes} min`))}</span>` : '') +
    (completed ? `${dot}<span class="${lang}">✓ ${esc(t('সম্পন্ন', 'Completed'))}</span>` : '');
  const note = data.preview ? `<p class="lx-widget-note">${esc(t('প্রিভিউ: এটি খসড়া কপি, শিক্ষার্থীরা এটি দেখছে না।', 'Preview: this is the working copy, learners do not see it yet.'))}</p>` : '';
  const inner = `${note}<h1 class="lesson-heading ${lang}">${esc(title)}</h1><div class="lesson-meta">${meta}</div>${html}`;

  return (
    <article>
      <div className="lesson-body" ref={body} dangerouslySetInnerHTML={{ __html: inner }} />
      {slots.map(({ el, key }, i) => createPortal(<Widget id={key} />, el, `${key}-${i}`))}
      {error ? <p className="lx-error">{error}</p> : null}
    </article>
  );
}

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
