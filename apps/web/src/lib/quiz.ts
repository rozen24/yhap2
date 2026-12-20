'use client';
import { useCallback, useState } from 'react';
import type { QuizResultData } from '@/components/learn/QuizResult';
import type { QuizAnswer, QuizAttempt } from '@/components/learn/QuizRunner';
import { api, errorText } from './api';

const toTop = () => {
  for (const id of ['contentArea', 'main']) document.getElementById(id)?.scrollTo?.(0, 0);
  window.scrollTo(0, 0);
};

/** Start a quiz, answer it, see the result. `onSubmitted` runs after a result arrives (to refresh progress). */
export function useQuizFlow(onSubmitted: () => void) {
  const [attempt, setAttempt] = useState<QuizAttempt | null>(null);
  const [result, setResult] = useState<QuizResultData | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const start = useCallback(async (assessmentId: number) => {
    setBusy(true); setError(null); setResult(null);
    try {
      setAttempt(await api<QuizAttempt>(`/assessments/${assessmentId}/start`, { body: {} }));
      toTop();
    } catch (e) {
      setError(errorText(e));
    } finally {
      setBusy(false);
    }
  }, []);

  const submit = useCallback(async (answers: QuizAnswer[]) => {
    if (!attempt) return;
    setBusy(true); setError(null);
    try {
      setResult(await api<QuizResultData>(`/assessments/attempts/${attempt.attemptId}/submit`, { body: { answers } }));
      toTop();
      onSubmitted();
    } catch (e) {
      setError(errorText(e));
    } finally {
      setBusy(false);
    }
  }, [attempt, onSubmitted]);

  const reset = useCallback(() => { setAttempt(null); setResult(null); setError(null); }, []);
  return { attempt, result, busy, error, start, submit, reset };
}
