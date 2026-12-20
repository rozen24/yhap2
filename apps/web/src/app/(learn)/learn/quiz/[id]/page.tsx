'use client';
import { useParams, useRouter } from 'next/navigation';
import { MODULE_QUIZ_PASS_PERCENT, numberFor } from '@/components/learn/format';
import { QuizResult } from '@/components/learn/QuizResult';
import { QuizRunner } from '@/components/learn/QuizRunner';
import { COURSE_SLUG } from '@/lib/api';
import { useCourse } from '@/lib/course';
import { useApi } from '@/lib/hooks';
import { useLang } from '@/lib/i18n';
import { useQuizFlow } from '@/lib/quiz';
import type { AssessmentSummary } from '@/lib/types';

export default function ModuleQuizPage() {
  const { id } = useParams<{ id: string }>();
  const quizId = Number(id);
  const { t, lang } = useLang();
  const N = numberFor(lang);
  const router = useRouter();
  const { outline, overview, refresh } = useCourse();
  const list = useApi<AssessmentSummary[]>(`/assessments/course/${COURSE_SLUG}`);
  const flow = useQuizFlow(() => { refresh(); list.reload(); });
  const quiz = list.data?.find((a) => a.id === quizId);

  if (list.loading && !list.data) return <div className="lx-page"><p>…</p></div>;
  if (!quiz || !outline) return <div className="lx-page"><div className="lx-card"><h2>{t('কুইজটি পাওয়া যায়নি', 'Quiz not found')}</h2><p>{list.error}</p></div></div>;

  const idx = outline.modules.findIndex((m) => m.id === quiz.moduleId);
  const mod = outline.modules[idx];
  const next = outline.modules[idx + 1];
  const title = lang === 'bn' ? quiz.titleBn : quiz.titleEn;
  const toModule = () => router.push(`/learn/module/${quiz.moduleId}`);

  // ── result ──
  if (flow.attempt && flow.result) {
    const { result } = flow;
    return (
      <QuizResult
        result={result}
        questions={flow.attempt.questions}
        lang={lang}
        note={result.passed
          ? next ? t(`মডিউল ${N(idx + 2)} এখন খুলে গেছে।`, `Module ${idx + 2} is now unlocked.`) : t('দারুণ! এবার চূড়ান্ত মূল্যায়ন।', 'Great work! The final assessment is next.')
          : t(`${next ? `মডিউল ${N(idx + 2)}` : 'চূড়ান্ত মূল্যায়ন'} খুলতে কমপক্ষে ${N(MODULE_QUIZ_PASS_PERCENT)}% লাগবে। পাঠগুলো দেখে যতবার খুশি আবার চেষ্টা করুন।`,
              `You need at least ${MODULE_QUIZ_PASS_PERCENT}% to unlock ${next ? `Module ${idx + 2}` : 'the final assessment'}. Review the lessons and retake the quiz as often as you like.`)}
        actions={result.passed ? (
          <>
            <button type="button" className="lx-btn lx-btn--primary" onClick={() => router.push(next ? `/learn/module/${next.id}` : '/learn/assessment')}>
              {next ? t(`মডিউল ${N(idx + 2)}-এ যান`, `Continue to Module ${idx + 2}`) : t('চূড়ান্ত মূল্যায়নে যান', 'Go to the final assessment')} →
            </button>
            <button type="button" className="lx-btn" disabled={flow.busy} onClick={() => void flow.start(quiz.id)}>{t('আবার কুইজ দিন', 'Retake quiz')}</button>
          </>
        ) : (
          <>
            <button type="button" className="lx-btn lx-btn--primary" disabled={flow.busy} onClick={() => void flow.start(quiz.id)}>{t('আবার কুইজ দিন', 'Retake quiz')}</button>
            <button type="button" className="lx-btn" onClick={toModule}>{t('পাঠগুলো দেখুন', 'Review the lessons')}</button>
          </>
        )}
      />
    );
  }

  // ── taking ──
  if (flow.attempt) return <QuizRunner key={flow.attempt.attemptId} attempt={flow.attempt} lang={lang} busy={flow.busy} error={flow.error} onSubmit={(a) => void flow.submit(a)} />;

  // ── intro ──
  const blockerState = quiz.lockedByModuleId ? overview?.moduleStates.find((s) => s.moduleId === quiz.lockedByModuleId) : undefined;
  const blockerIdx = blockerState ? outline.modules.findIndex((m) => m.id === blockerState.moduleId) : -1;
  const state = quiz.locked ? 'locked' : quiz.passed ? 'passed' : quiz.attemptsUsed > 0 ? 'retry' : 'todo';
  const instructions = lang === 'bn' ? quiz.instructionsBn : quiz.instructionsEn;
  return (
    <section>
      <div className="module-hero">
        <div className="module-hero__inner">
          <div className="module-tag"><span className="module-tag__dot" aria-hidden="true" /><span className={lang}>{t(`মডিউল ${N(idx + 1)} · কুইজ`, `Module ${idx + 1} · Quiz`)}</span></div>
          <h1 className={`module-hero__title ${lang}`}>{title}</h1>
          <p className={`module-hero__desc ${lang}`}>{instructions || t(`${mod ? mod.titleBn : ''} মডিউলে যা শিখেছেন তা যাচাই করুন।`, `Check what you learned in ${mod ? mod.titleEn : 'this module'}.`)}</p>
          <div className="module-hero__stats">
            <div className="stat"><div className="stat__num">{N(quiz.questionCount)}</div><div className={`stat__label ${lang}`}>{t('প্রশ্ন', 'Questions')}</div></div>
            <div className="stat"><div className="stat__num">{N(MODULE_QUIZ_PASS_PERCENT)}%</div><div className={`stat__label ${lang}`}>{t('পাস নম্বর', 'Pass mark')}</div></div>
            <div className="stat"><div className="stat__num">{quiz.bestScore === null ? '–' : `${N(Math.round(quiz.bestScore))}%`}</div><div className={`stat__label ${lang}`}>{t('সেরা স্কোর', 'Best score')}</div></div>
          </div>
        </div>
        <div className="module-hero__deco" aria-hidden="true">📝</div>
      </div>
      <div className="module-lessons">
        <section className="module-quiz" data-state={state}>
          <div className="module-quiz__icon" aria-hidden="true">{state === 'passed' ? '🏅' : state === 'locked' ? '🔒' : '📝'}</div>
          <div className="module-quiz__body">
            <h2>{state === 'locked' ? t('কুইজ এখনো বন্ধ', 'This quiz is locked') : state === 'passed' ? t('আপনি এই কুইজে উত্তীর্ণ', 'You passed this quiz') : t('প্রস্তুত?', 'Ready?')}</h2>
            {quiz.locked === 'LESSONS_INCOMPLETE' ? <p>{t(`কুইজ খুলতে এই মডিউলের সব পাঠ শেষ করুন (${N(quiz.lessonsDone ?? 0)}/${N(quiz.lessonsTotal ?? 0)})।`, `Finish every lesson in this module to unlock the quiz (${quiz.lessonsDone ?? 0}/${quiz.lessonsTotal ?? 0} done).`)}</p> : null}
            {quiz.locked === 'MODULE_LOCKED' ? <p>{t(`আগে মডিউল ${N(blockerIdx + 1)}-এর কুইজে ${N(MODULE_QUIZ_PASS_PERCENT)}% পেতে হবে।`, `Pass the Module ${blockerIdx + 1} quiz with ${MODULE_QUIZ_PASS_PERCENT}% first.`)}</p> : null}
            {!quiz.locked && state === 'retry' ? <p>{t(`সেরা স্কোর ${N(Math.round(quiz.bestScore ?? 0))}%। ${N(MODULE_QUIZ_PASS_PERCENT)}% পেলে পরের মডিউল খুলবে। যতবার খুশি আবার দিন।`, `Best score ${Math.round(quiz.bestScore ?? 0)}%. Reach ${MODULE_QUIZ_PASS_PERCENT}% to unlock the next module. Retake it as often as you like.`)}</p> : null}
            {!quiz.locked && state === 'todo' ? <p>{t(`পরের ধাপে যেতে ${N(MODULE_QUIZ_PASS_PERCENT)}% সঠিক উত্তর লাগবে। উত্তর দিতে ক্লিক করুন, ← → কী দিয়ে প্রশ্ন বদলান।`, `You need ${MODULE_QUIZ_PASS_PERCENT}% correct answers to move on. Click an answer, use ← → to switch questions.`)}</p> : null}
            {state === 'passed' ? <p>{t('আবার দিয়ে স্কোর বাড়াতে পারেন।', 'You can retake it to improve your score.')}</p> : null}
            <ul className="module-quiz__facts">
              <li>{t(`${N(quiz.questionCount)}টি প্রশ্ন`, `${quiz.questionCount} questions`)}</li>
              <li>{t(`পাস নম্বর ${N(MODULE_QUIZ_PASS_PERCENT)}%`, `Pass mark ${MODULE_QUIZ_PASS_PERCENT}%`)}</li>
              <li>{t('আবার দেওয়া যাবে', 'Unlimited retakes')}</li>
              {quiz.timeLimitMinutes ? <li>⏱ {t(`${N(quiz.timeLimitMinutes)} মিনিট`, `${quiz.timeLimitMinutes} min`)}</li> : null}
              {quiz.attemptsUsed > 0 ? <li>{t(`${N(quiz.attemptsUsed)} বার দেওয়া হয়েছে`, `${quiz.attemptsUsed} attempts`)}</li> : null}
            </ul>
            {flow.error ? <p className="lx-error">{flow.error}</p> : null}
          </div>
          <div className="module-quiz__action">
            {quiz.locked === 'MODULE_LOCKED' && blockerState?.quiz ? (
              <button type="button" className="lx-btn lx-btn--primary" onClick={() => router.push(`/learn/quiz/${blockerState.quiz!.id}`)}>{t(`মডিউল ${N(blockerIdx + 1)} কুইজে যান`, `Go to the Module ${blockerIdx + 1} quiz`)} →</button>
            ) : (
              <button type="button" className="lx-btn lx-btn--primary" disabled={!!quiz.locked || flow.busy} onClick={() => void flow.start(quiz.id)}>
                {state === 'passed' ? t('স্কোর বাড়াতে আবার দিন', 'Retake to improve') : state === 'retry' ? t('আবার কুইজ দিন', 'Retake quiz') : quiz.inProgressAttemptId ? t('কুইজ চালিয়ে যান', 'Resume quiz') : t('কুইজ শুরু করুন', 'Start quiz')}
              </button>
            )}
            <button type="button" className="lx-btn" onClick={toModule}>{t('মডিউলে ফিরুন', 'Back to the module')}</button>
          </div>
        </section>
      </div>
    </section>
  );
}
