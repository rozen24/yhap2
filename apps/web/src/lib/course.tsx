'use client';
import { createContext, useContext } from 'react';
import type { Outline, Overview } from './types';

/** What the lesson page tells the shell so the bottom bar can complete the lesson and move on. */
export interface LessonNav {
  completed: boolean;
  busy: boolean;
  /** Marks the lesson complete. Resolves true when it worked. */
  complete: () => Promise<boolean>;
}
export interface CourseState {
  outline: Outline | null;
  overview: Overview | null;
  refresh: () => void;
  setNav: (n: LessonNav | null) => void;
}
export const CourseCtx = createContext<CourseState | null>(null);
export function useCourse() {
  const v = useContext(CourseCtx);
  if (!v) throw new Error('useCourse must be used inside the learner shell');
  return v;
}
