'use client';
import { useParams, useRouter } from 'next/navigation';
import { useEffect } from 'react';
import { numberFor } from '@/components/learn/format';
import { ModuleOverview } from '@/components/learn/ModuleOverview';
import { useCourse } from '@/lib/course';
import { useLang } from '@/lib/i18n';

export default function ModulePage() {
  const { id } = useParams<{ id: string }>();
  const moduleId = Number(id);
  const { outline, overview } = useCourse();
  const { lang, t } = useLang();
  const router = useRouter();
  const N = numberFor(lang);

  useEffect(() => {
    for (const el of ['contentArea', 'main']) document.getElementById(el)?.scrollTo?.(0, 0);
    window.scrollTo(0, 0);
  }, [moduleId]);

  if (!outline) return <div className="lx-page"><p>…</p></div>;
  const index = outline.modules.findIndex((m) => m.id === moduleId);
  if (index < 0) return <div className="lx-page"><div className="lx-card"><h2>{t('মডিউলটি পাওয়া যায়নি', 'Module not found')}</h2></div></div>;

  const states = overview?.moduleStates ?? [];
  const state = states.find((s) => s.moduleId === moduleId);
  const blockerState = state?.lockedByModuleId ? states.find((s) => s.moduleId === state.lockedByModuleId) : undefined;
  const blocker = blockerState ? { index: outline.modules.findIndex((m) => m.id === blockerState.moduleId), quizId: blockerState.quiz?.id ?? null } : null;
  const next = outline.modules[index + 1];

  return (
    <ModuleOverview
      module={outline.modules[index]}
      index={index}
      count={outline.modules.length}
      status={overview?.lessons ?? {}}
      currentLessonId={overview?.enrollment?.lastLessonId ?? null}
      lang={lang}
      state={state}
      blocker={blocker}
      onOpenLesson={(lessonId) => router.push(`/learn/lesson/${lessonId}`)}
      onOpenQuiz={(quizId) => router.push(`/learn/quiz/${quizId}`)}
      continueLabel={next ? t(`মডিউল ${N(index + 2)}-এ যান`, `Continue to Module ${index + 2}`) : t('চূড়ান্ত মূল্যায়নে যান', 'Go to the final assessment')}
      onContinue={() => router.push(next ? `/learn/module/${next.id}` : '/learn/assessment')}
    />
  );
}
