'use client';
import { useCallback, useEffect, useLayoutEffect, useRef, type ReactNode } from 'react';
import type { ModuleState, OutlineModule } from '@/lib/types';
import { numberFor, type Lang } from './format';

/** One module's lessons. The original stylesheet opens a list through an inline max-height, so it is measured here. */
function LessonList({ id, open, version, children }: { id: string; open: boolean; version: string; children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  const fit = useCallback(() => {
    const el = ref.current;
    if (el) el.style.maxHeight = open ? `${el.scrollHeight}px` : '0px';
  }, [open]);
  useLayoutEffect(fit, [fit, version]);
  useEffect(() => {
    if (!open) return;
    window.addEventListener('resize', fit);
    void document.fonts?.ready.then(fit); // web fonts arriving late change the text height
    return () => window.removeEventListener('resize', fit);
  }, [open, fit]);
  return (
    <div className="lesson-list" id={id} role="list" data-open={open} ref={ref}>
      {children}
    </div>
  );
}

interface Props {
  modules: OutlineModule[];
  status: Record<string, string>;
  activeModuleId: number | null;
  activeLessonId: number | null;
  openModuleId: number | null;
  lang: Lang;
  onToggleModule: (id: number, wasOpen: boolean) => void;
  onOpenLesson: (id: number) => void;
  /** Lock and quiz state per module. Without it the sidebar shows lessons only. */
  moduleStates?: ModuleState[];
  activeQuizId?: number | null;
  onOpenQuiz?: (quizId: number) => void;
}

export function SidebarModules({ modules, status, activeModuleId, activeLessonId, openModuleId, lang, onToggleModule, onOpenLesson, moduleStates = [], activeQuizId = null, onOpenQuiz }: Props) {
  const N = numberFor(lang);
  const T = (bn: string, en: string) => (lang === 'bn' ? bn : en);
  return (
    <>
      {modules.map((m, i) => {
        const doneCount = m.lessons.filter((l) => status[String(l.id)] === 'COMPLETED').length;
        const isDone = m.lessons.length > 0 && doneCount === m.lessons.length;
        const isActive = activeModuleId === m.id;
        const isOpen = openModuleId === m.id;
        const ms = moduleStates.find((s) => s.moduleId === m.id);
        const locked = !!ms?.locked;
        const quiz = ms?.quiz ?? null;
        const quizLocked = locked || (!!ms && ms.lessonsDone < ms.lessonsTotal);
        const quizActive = !!quiz && activeQuizId === quiz.id;
        return (
          <div className="module-group" key={m.id}>
            <button
              type="button"
              className={`module-trigger${isActive ? ' is-active' : ''}`}
              id={`modTrigger-${m.id}`}
              aria-expanded={isOpen}
              aria-controls={`modPanel-${m.id}`}
              onClick={() => onToggleModule(m.id, isOpen)}
            >
              <span className="module-status" data-state={locked ? 'locked' : isDone && (!quiz || quiz.passed) ? 'done' : isActive ? 'active' : undefined} aria-hidden="true">
                {locked ? '🔒' : isDone && (!quiz || quiz.passed) ? '✓' : isActive ? '●' : N(i + 1)}
              </span>
              <span className="module-info">
                <span className={`module-title ${lang}`}>{T(m.titleBn, m.titleEn)}</span>
                {isActive ? <span className={`module-badge ${lang}`}>{T('● এখন শিখছেন', '● Now Learning')}</span> : null}
                <span className="module-progress">
                  <span className="module-progress__track"><span className="module-progress__fill" style={{ width: `${m.lessons.length ? Math.round((doneCount / m.lessons.length) * 100) : 0}%` }} /></span>
                  <span className="module-progress__label">{N(doneCount)}/{N(m.lessons.length)}</span>
                </span>
              </span>
              <svg className="module-chevron" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="m6 9 6 6 6-6" /></svg>
            </button>
            <LessonList id={`modPanel-${m.id}`} open={isOpen} version={`${lang}:${m.lessons.length}:${activeLessonId ?? ''}:${quiz ? 1 : 0}`}>
              {m.lessons.map((l, li) => {
                const done = status[String(l.id)] === 'COMPLETED';
                const active = l.id === activeLessonId;
                return (
                  <button key={l.id} type="button" role="listitem" className={`lesson-btn${active ? ' is-active' : ''}`} aria-current={active ? 'true' : undefined} disabled={locked} onClick={() => onOpenLesson(l.id)}>
                    <span className="lesson-dot" data-state={done ? 'done' : active ? 'active' : undefined} aria-hidden="true">{done ? '✓' : active ? '●' : N(li + 1)}</span>
                    <span className="lesson-text">
                      <span className={`lesson-label ${lang}`}>{T(l.titleBn, l.titleEn)}</span>
                      {active ? <span className={`lesson-current-badge ${lang}`}>{T('বর্তমান', 'Current')}</span> : null}
                    </span>
                  </button>
                );
              })}
              {quiz ? (
                <button type="button" role="listitem" className={`lesson-btn lesson-btn--quiz${quizActive ? ' is-active' : ''}`} aria-current={quizActive ? 'true' : undefined} disabled={quizLocked} onClick={() => onOpenQuiz?.(quiz.id)}>
                  <span className="lesson-dot" data-state={quiz.passed ? 'done' : quizActive ? 'active' : undefined} aria-hidden="true">{quiz.passed ? '✓' : quizLocked ? '🔒' : '📝'}</span>
                  <span className="lesson-text">
                    <span className={`lesson-label ${lang}`}>{T('মডিউল কুইজ', 'Module quiz')}</span>
                    {quiz.passed ? <span className={`lesson-current-badge ${lang}`}>{N(Math.round(quiz.bestScore ?? 0))}%</span> : null}
                  </span>
                </button>
              ) : null}
            </LessonList>
          </div>
        );
      })}
    </>
  );
}
