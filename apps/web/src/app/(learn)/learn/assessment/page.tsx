'use client';
import { useRouter } from 'next/navigation';
import { MODULE_QUIZ_PASS_PERCENT, numberFor } from '@/components/learn/format';
import { QuizResult } from '@/components/learn/QuizResult';
import { QuizRunner } from '@/components/learn/QuizRunner';
import { COURSE_SLUG } from '@/lib/api';
import { useCourse } from '@/lib/course';
import { useApi } from '@/lib/hooks';
import { useLang } from '@/lib/i18n';
import { useQuizFlow } from '@/lib/quiz';
import type { AssessmentSummary } from '@/lib/types';

/** The final assessment, plus one place to see every module quiz and where you stand. */
export default function AssessmentPage() {
  const { t, lang } = useLang();
  const N = numberFor(lang);
  const router = useRouter();
  const { outline, overview, refresh } = useCourse();
  const list = useApi<AssessmentSummary[]>(`/assessments/course/${COURSE_SLUG}`);
  const flow = useQuizFlow(() => { refresh(); list.reload(); });
  const final = list.data?.find((a) => a.type === 'FINAL');
  const states = overview?.moduleStates.filter((s) => s.quiz) ?? [];

  if (flow.attempt && flow.result) {
    const { result } = flow;
    return (
      <QuizResult
        result={result}
        questions={flow.attempt.questions}
        lang={lang}
        note={result.passed ? t('এবার শপথ নিয়ে চূড়ান্ত সনদ নিন।', 'Next: take the oath and receive your final certificate.') : t('পাঠগুলো আবার দেখে আবার চেষ্টা করুন।', 'Review the lessons and try again.')}
        actions={result.passed ? (
          <button type="button" className="lx-btn lx-btn--primary" onClick={() => router.push('/learn/certificates')}>{t('শপথ ও সনদে যান', 'Go to oath & certificate')} →</button>
        ) : (
          <>
            {final && !(final.maxAttempts && final.attemptsUsed + 1 >= final.maxAttempts) ? <button type="button" className="lx-btn lx-btn--primary" disabled={flow.busy} onClick={() => void flow.start(final.id)}>{t('আবার চেষ্টা করুন', 'Try again')}</button> : null}
            <button type="button" className="lx-btn" onClick={flow.reset}>{t('তালিকায় ফিরুন', 'Back to the list')}</button>
          </>
        )}
      />
    );
  }
  if (flow.attempt) return <QuizRunner key={flow.attempt.attemptId} attempt={flow.attempt} lang={lang} busy={flow.busy} error={flow.error} onSubmit={(a) => void flow.submit(a)} />;

  const title = (a: { titleBn: string; titleEn: string }) => (lang === 'bn' ? a.titleBn : a.titleEn);
  const pending = states.filter((s) => !s.quiz!.passed);
  const finalText: Record<string, string> = {
    LESSONS_INCOMPLETE: t('আগে সব পাঠ শেষ করুন।', 'Finish all lessons first.'),
    QUIZZES_INCOMPLETE: t(`আগে সব মডিউল কুইজে ${N(MODULE_QUIZ_PASS_PERCENT)}% পেতে হবে (${N(pending.length)}টি বাকি)।`, `Pass every module quiz with ${MODULE_QUIZ_PASS_PERCENT}% first (${pending.length} to go).`),
    ALREADY_PASSED: t('আপনি উত্তীর্ণ হয়েছেন ✓', 'You have passed ✓'),
    NO_ATTEMPTS_LEFT: t('আর কোনো সুযোগ নেই।', 'No attempts left.'),
    IDENTITY_REQUIRED: t('আগে পরিচয় যাচাই করতে হবে।', 'Verify your identity first.'),
  };

  return (
    <div className="lx-page">
      <h1>{t('কুইজ ও চূড়ান্ত মূল্যায়ন', 'Quizzes & final assessment')}</h1>
      <p className="lx-sub">{t(`প্রতিটি মডিউলের সব পাঠ শেষ করলে তার কুইজ খোলে। পরের মডিউলে যেতে ${N(MODULE_QUIZ_PASS_PERCENT)}% নম্বর লাগে। সব কুইজে উত্তীর্ণ হলে চূড়ান্ত মূল্যায়ন খোলে।`, `A module's quiz opens when you finish its lessons. You need ${MODULE_QUIZ_PASS_PERCENT}% to move to the next module. Pass them all to open the final assessment.`)}</p>

      {final ? (
        <section className="module-quiz" data-state={final.locked ? 'locked' : final.passed ? 'passed' : 'todo'}>
          <div className="module-quiz__icon" aria-hidden="true">{final.locked === 'ALREADY_PASSED' ? '🏅' : final.locked ? '🔒' : '🎓'}</div>
          <div className="module-quiz__body">
            <h2>{title(final)}</h2>
            <p>{final.locked ? finalText[final.locked] ?? final.locked : (lang === 'bn' ? final.instructionsBn : final.instructionsEn) || t('উত্তীর্ণ হলে আপনার সনদ তৈরি হবে।', 'Pass it and your certificate is issued.')}</p>
            <ul className="module-quiz__facts">
              <li>{t(`${N(final.questionCount)}টি প্রশ্ন`, `${final.questionCount} questions`)}</li>
              <li>{t(`পাস নম্বর ${N(final.passMarkPercent)}%`, `Pass mark ${final.passMarkPercent}%`)}</li>
              {final.timeLimitMinutes ? <li>⏱ {t(`${N(final.timeLimitMinutes)} মিনিট`, `${final.timeLimitMinutes} min`)}</li> : null}
              {final.maxAttempts ? <li>{t(`চেষ্টা ${N(final.attemptsUsed)}/${N(final.maxAttempts)}`, `attempt ${final.attemptsUsed}/${final.maxAttempts}`)}</li> : null}
            </ul>
            {flow.error ? <p className="lx-error">{flow.error}</p> : null}
          </div>
          <div className="module-quiz__action">
            {final.locked === 'IDENTITY_REQUIRED' ? (
              <button type="button" className="lx-btn lx-btn--primary" onClick={() => router.push('/learn/identity')}>🪪 {t('পরিচয় যাচাই করুন', 'Verify identity')} →</button>
            ) : (
              <button type="button" className="lx-btn lx-btn--primary" disabled={!!final.locked || flow.busy} onClick={() => void flow.start(final.id)}>{final.inProgressAttemptId ? t('চালিয়ে যান', 'Resume') : t('শুরু করুন', 'Start')}</button>
            )}
          </div>
        </section>
      ) : list.data ? <div className="lx-card"><p>{t('চূড়ান্ত মূল্যায়ন এখনও প্রকাশিত হয়নি।', 'The final assessment has not been published yet.')}</p></div> : null}

      <h2 className="section-heading" style={{ marginTop: 28 }}>{t('মডিউল কুইজ', 'Module quizzes')}</h2>
      {!states.length && list.data ? <div className="lx-card"><p>{t('এখনও কোনো মডিউল কুইজ প্রকাশিত হয়নি।', 'No module quizzes have been published yet.')}</p></div> : null}
      <div className="lx-card" style={{ padding: 0 }}>
        {states.map((s) => {
          const mod = outline?.modules.find((m) => m.id === s.moduleId);
          const idx = outline?.modules.findIndex((m) => m.id === s.moduleId) ?? 0;
          const q = s.quiz!;
          const locked = s.locked || s.lessonsDone < s.lessonsTotal;
          return (
            <div key={s.moduleId} className="lx-between" style={{ padding: '14px 20px', borderTop: '1px solid var(--border)' }}>
              <div>
                <b>{t(`মডিউল ${N(idx + 1)}`, `Module ${idx + 1}`)}: {mod ? title(mod) : ''}</b>
                <div className="lx-muted">
                  {q.passed ? t(`উত্তীর্ণ · সেরা স্কোর ${N(Math.round(q.bestScore ?? 0))}%`, `Passed · best score ${Math.round(q.bestScore ?? 0)}%`)
                    : s.locked ? t('আগের মডিউলের কুইজ বাকি', 'Previous module quiz still to pass')
                    : s.lessonsDone < s.lessonsTotal ? t(`পাঠ ${N(s.lessonsDone)}/${N(s.lessonsTotal)} শেষ`, `${s.lessonsDone}/${s.lessonsTotal} lessons done`)
                    : q.attemptsUsed ? t(`সেরা স্কোর ${N(Math.round(q.bestScore ?? 0))}% · ${N(MODULE_QUIZ_PASS_PERCENT)}% লাগবে`, `Best score ${Math.round(q.bestScore ?? 0)}% · needs ${MODULE_QUIZ_PASS_PERCENT}%`)
                    : t('শুরু করার জন্য প্রস্তুত', 'Ready to start')}
                </div>
              </div>
              <button type="button" className={`lx-btn${q.passed || locked ? '' : ' lx-btn--primary'}`} onClick={() => router.push(`/learn/quiz/${q.id}`)}>
                {q.passed ? '✓' : locked ? '🔒' : '📝'} {q.passed ? t('আবার দিন', 'Retake') : locked ? t('দেখুন', 'View') : q.attemptsUsed ? t('আবার দিন', 'Retake') : t('শুরু করুন', 'Start')}
              </button>
            </div>
          );
        })}
      </div>
    </div>
  );
}
