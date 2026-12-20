'use client';
import { lazy, Suspense, type ReactNode } from 'react';

// Charts load only when a lesson needs them (Chart.js is large).
const Pyramid = lazy(() => import('./PopulationPyramid'));
const Marriage = lazy(() => import('./ChildMarriageChart'));

/** data-widget="..." value in a lesson → component. Keys come from the old canvas ids. */
const WIDGETS: Record<string, () => ReactNode> = {
  populationPyramid: () => <Pyramid lang="bn" />,
  populationPyramidEN: () => <Pyramid lang="en" />,
  cmFigure4Chart: () => <Marriage />,
};

export const hasWidget = (key: string) => key in WIDGETS;

export function Widget({ id }: { id: string }) {
  const render = WIDGETS[id];
  return render ? <Suspense fallback={<p style={{ textAlign: 'center', opacity: 0.6 }}>…</p>}>{render()}</Suspense> : null;
}
