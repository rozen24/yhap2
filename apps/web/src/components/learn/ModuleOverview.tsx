import type { CSSProperties } from 'react';
import type { ModuleState, OutlineModule } from '@/lib/types';
import { MODULE_QUIZ_PASS_PERCENT, numberFor, type Lang } from './format';

const safeImage = (u: string | null | undefined) => (u && /^(\/(?!\/)|https:\/\/)[^\s"'()<>\\]+$/.test(u) ? u : null);

interface Props {
  module: OutlineModule;
  index: number;
  count: number;
  status: Record<string, string>;
  /** The lesson the learner opened last (shown as "Continue"). */
  currentLessonId: number | null;
  lang: Lang;
  onOpenLesson: (id: number) => void;
  /** Lock and quiz information for this module (absent while it loads). */
  state?: ModuleState;
  /** The module whose quiz has to be passed first, when this module is locked. */
  blocker?: { index: number; quizId: number | null } | null;
  onOpenQuiz?: (quizId: number) => void;
  /** Where "continue" leads once the quiz is passed: the next module, or the final assessment. */
  continueLabel?: string;
  onContinue?: () => void;
}

/** The page shown when a module is clicked: hero with counts, a card per lesson, and the module quiz (same look as the old dashboard). */
export function ModuleOverview({ module: m, index, count, status, currentLessonId, lang, onOpenLesson, state, blocker, onOpenQuiz, continueLabel, onContinue }: Props) {
  const N = numberFor(lang);
  const T = (bn: string, en: string) => (lang === 'bn' ? bn : en);
  const total = m.lessons.length;
  const done = m.lessons.filter((l) => status[String(l.id)] === 'COMPLETED').length;
  const pct = total ? Math.round((done / total) * 100) : 0;
  const desc = lang === 'bn' ? m.descriptionBn : m.descriptionEn;
  const locked = !!state?.locked;
  const quiz = state?.quiz ?? null;
  const heroImage = safeImage(lang === 'en' ? m.heroImageUrlEn || m.heroImageUrl : m.heroImageUrl || m.heroImageUrlEn);
  const banner = !!heroImage && m.heroMode === 'BANNER';
  const title = T(m.titleBn, m.titleEn);
  const tag = (
    <div className="module-tag">
      <span className="module-tag__dot" aria-hidden="true" />
      <span className={lang}>{T(`মডিউল ${N(index + 1)} / ${N(count)}`, `Module ${N(index + 1)} of ${N(count)}`)}</span>
    </div>
  );
  const stats = (
    <div className="module-hero__stats">
      <div className="stat"><div className="stat__num">{N(total)}</div><div className={`stat__label ${lang}`}>{T('মোট পাঠ', 'Lessons')}</div></div>
      <div className="stat"><div className="stat__num">{N(done)}</div><div className={`stat__label ${lang}`}>{T('সম্পন্ন', 'Done')}</div></div>
      <div className="stat"><div className="stat__num">{N(pct)}%</div><div className={`stat__label ${lang}`}>{T('অগ্রগতি', 'Progress')}</div></div>
    </div>
  );
  const lessonsLeft = state ? state.lessonsTotal - state.lessonsDone : 0;
  const quizState = !quiz ? null : locked || lessonsLeft > 0 ? 'locked' : quiz.passed ? 'passed' : quiz.attemptsUsed > 0 ? 'retry' : 'todo';

  return (
    <section>
      {banner ? (
        <div className="module-banner">
          <h1 className="module-banner__sr">{title}</h1>
          {desc ? <p className="module-banner__sr">{desc}</p> : null}
          <img className="module-banner__img" src={heroImage!} alt="" />
          {m.heroStatShow ? (
            <ul
              className="module-stats"
              aria-label={T('মডিউলের তথ্য', 'Module summary')}
              style={{ left: `${m.heroStatX}%`, top: `${m.heroStatY}%`, '--stat-bg': m.heroStatBg, '--stat-fg': m.heroStatColor } as CSSProperties}
            >
              <li><b>{N(total)}</b><span>{T('মোট পাঠ', 'Lessons')}</span></li>
              <li><b>{N(done)}</b><span>{T('সম্পন্ন', 'Done')}</span></li>
              <li><b>{N(pct)}%</b><span>{T('অগ্রগতি', 'Progress')}</span></li>
            </ul>
          ) : null}
        </div>
      ) : (
        <div
          className={`module-hero${heroImage ? ' has-image' : ''}`}
          style={heroImage ? ({ '--hero-image': `url("${heroImage}")`, '--hero-overlay': (m.heroOverlay ?? 55) / 100 } as CSSProperties) : undefined}
        >
          <div className="module-hero__inner">
            {tag}
            <h1 className={`module-hero__title ${lang}`}>{title}</h1>
            {desc ? <p className={`module-hero__desc ${lang}`}>{desc}</p> : null}
            {stats}
          </div>
          <div className="module-hero__deco" aria-hidden="true">{m.icon}</div>
        </div>
      )}
      <div className="module-lessons">
        {locked ? (
          <div className="module-lock" role="status">
            <span className="module-lock__icon" aria-hidden="true">🔒</span>
            <p>
              {T(
                `এই মডিউলটি এখনো বন্ধ। খুলতে মডিউল ${N((blocker?.index ?? 0) + 1)}-এর কুইজে কমপক্ষে ${N(MODULE_QUIZ_PASS_PERCENT)}% নম্বর পেতে হবে।`,
                `This module is locked. Score at least ${MODULE_QUIZ_PASS_PERCENT}% on the Module ${(blocker?.index ?? 0) + 1} quiz to unlock it.`,
              )}
            </p>
            {blocker?.quizId && onOpenQuiz ? (
              <button type="button" className="lx-btn lx-btn--primary" onClick={() => onOpenQuiz(blocker.quizId!)}>
                {T(`মডিউল ${N(blocker.index + 1)} কুইজে যান`, `Go to the Module ${blocker.index + 1} quiz`)} →
              </button>
            ) : null}
          </div>
        ) : null}
        <h2 className="section-heading"><span className={lang}>{T('সকল পাঠ', 'All Lessons')}</span></h2>
        <div className="lesson-grid">
          {m.lessons.map((l, i) => {
            const isDone = status[String(l.id)] === 'COMPLETED';
            const isActive = l.id === currentLessonId;
            const cardState = isDone ? 'done' : isActive ? 'active' : '';
            const action = locked ? T('বন্ধ', 'Locked') : isDone ? T('পুনরায়', 'Review') : isActive ? T('চালিয়ে যান', 'Continue') : T('শুরু করুন', 'Start');
            return (
              <article key={l.id} className={`lesson-card${isDone ? ' is-done' : ''}${isActive ? ' is-active' : ''}${locked ? ' is-locked' : ''}`}>
                <div className="card-header">
                  <span className="card-num">{String(i + 1).padStart(2, '0')}</span>
                  <span className="card-status" data-state={cardState} aria-hidden="true">{isDone ? '✓' : isActive ? '●' : ''}</span>
                </div>
                <h3 className={`card-title ${lang}`}>{T(l.titleBn, l.titleEn)}</h3>
                <div className="card-footer">
                  <span className="card-meta">
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true"><circle cx="12" cy="12" r="10" /><path d="M12 6v6l4 2" /></svg>
                    <span className={lang}>{T(`পাঠ ${N(i + 1)}`, `Lesson ${N(i + 1)}`)}</span>
                  </span>
                  <button className={`card-cta${isDone ? ' is-done' : ''}`} type="button" disabled={locked} onClick={() => onOpenLesson(l.id)} aria-label={l.titleEn}>
                    <span className={lang}>{action}</span>
                    <span aria-hidden="true">{locked ? '🔒' : '→'}</span>
                  </button>
                </div>
              </article>
            );
          })}
        </div>

        {quiz && quizState ? (
          <section className="module-quiz" data-state={quizState} aria-label={T('মডিউল কুইজ', 'Module quiz')}>
            <div className="module-quiz__icon" aria-hidden="true">{quizState === 'passed' ? '🏅' : quizState === 'locked' ? '🔒' : '📝'}</div>
            <div className="module-quiz__body">
              <h2>{T('মডিউল কুইজ', 'Module quiz')}</h2>
              {quizState === 'locked' && !locked ? (
                <>
                  <div className="module-quiz__bar" role="progressbar" aria-valuemin={0} aria-valuemax={state!.lessonsTotal} aria-valuenow={state!.lessonsDone}><i style={{ width: `${state!.lessonsTotal ? (state!.lessonsDone / state!.lessonsTotal) * 100 : 0}%` }} /></div>
                  <p>{T(`কুইজ খুলতে সব পাঠ শেষ করুন (${N(state!.lessonsDone)}/${N(state!.lessonsTotal)})।`, `Finish every lesson to unlock the quiz (${state!.lessonsDone}/${state!.lessonsTotal} done).`)}</p>
                </>
              ) : null}
              {quizState === 'locked' && locked ? <p>{T('আগের মডিউলের কুইজ পাস করলে এটি খুলবে।', 'Unlocks after you pass the quiz of the previous module.')}</p> : null}
              {quizState === 'todo' ? <p>{T(`যা শিখেছেন তা যাচাই করুন। পরের ধাপে যেতে ${N(MODULE_QUIZ_PASS_PERCENT)}% সঠিক উত্তর লাগবে।`, `Check what you learned. You need ${MODULE_QUIZ_PASS_PERCENT}% correct answers to move on.`)}</p> : null}
              {quizState === 'retry' ? <p>{T(`সেরা স্কোর ${N(Math.round(quiz.bestScore ?? 0))}%। এগোতে ${N(MODULE_QUIZ_PASS_PERCENT)}% লাগবে। পাঠগুলো দেখে যতবার খুশি আবার চেষ্টা করুন।`, `Best score ${Math.round(quiz.bestScore ?? 0)}%. You need ${MODULE_QUIZ_PASS_PERCENT}% to continue. Review the lessons and retake it as often as you like.`)}</p> : null}
              {quizState === 'passed' ? <p>{T(`উত্তীর্ণ! সেরা স্কোর ${N(Math.round(quiz.bestScore ?? 0))}%।`, `Passed! Best score ${Math.round(quiz.bestScore ?? 0)}%.`)}</p> : null}
              <ul className="module-quiz__facts">
                <li>{T(`${N(quiz.questionCount)}টি প্রশ্ন`, `${quiz.questionCount} questions`)}</li>
                <li>{T(`পাস নম্বর ${N(MODULE_QUIZ_PASS_PERCENT)}%`, `Pass mark ${MODULE_QUIZ_PASS_PERCENT}%`)}</li>
                <li>{T('আবার দেওয়া যাবে', 'Unlimited retakes')}</li>
                {quiz.attemptsUsed > 0 ? <li>{T(`${N(quiz.attemptsUsed)} বার দেওয়া হয়েছে`, `${quiz.attemptsUsed} ${quiz.attemptsUsed === 1 ? 'attempt' : 'attempts'}`)}</li> : null}
              </ul>
            </div>
            <div className="module-quiz__action">
              {quizState === 'passed' && onContinue ? (
                <button type="button" className="lx-btn lx-btn--primary" onClick={onContinue}>{continueLabel ?? T('এগিয়ে যান', 'Continue')} →</button>
              ) : null}
              <button type="button" className={`lx-btn${quizState === 'passed' ? '' : ' lx-btn--primary'}`} disabled={quizState === 'locked'} onClick={() => onOpenQuiz?.(quiz.id)}>
                {quizState === 'passed' ? T('স্কোর বাড়াতে আবার দিন', 'Retake to improve') : quizState === 'retry' ? T('আবার কুইজ দিন', 'Retake quiz') : quiz.inProgressAttemptId ? T('কুইজ চালিয়ে যান', 'Resume quiz') : T('কুইজ শুরু করুন', 'Start quiz')}
              </button>
            </div>
          </section>
        ) : null}
      </div>
    </section>
  );
}
