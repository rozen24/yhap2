'use client';
import { useState, type ReactNode } from 'react';
import { numberFor, type Lang } from './format';
import type { QuizQuestion } from './QuizRunner';

export interface QuizResultData {
  scorePercent: number;
  passed: boolean;
  passMarkPercent: number;
  type: 'MODULE_QUIZ' | 'FINAL';
  review: { questionId: number; correct: boolean; selectedOptionIds: number[]; correctOptionIds?: number[]; explanationBn?: string | null; explanationEn?: string | null }[];
}

const R = 54;
const C = 2 * Math.PI * R;

/** Circular score with a tick where the pass mark sits. */
export function ScoreRing({ percent, passMark, passed, label }: { percent: number; passMark: number; passed: boolean; label: string }) {
  const clamped = Math.max(0, Math.min(100, percent));
  return (
    <div className={`qz-ring ${passed ? 'is-pass' : 'is-fail'}`} role="img" aria-label={label}>
      <svg viewBox="0 0 140 140" width="168" height="168" aria-hidden="true">
        <circle className="qz-ring__track" cx="70" cy="70" r={R} fill="none" strokeWidth="12" />
        <circle className="qz-ring__value" cx="70" cy="70" r={R} fill="none" strokeWidth="12" strokeLinecap="round" strokeDasharray={C} strokeDashoffset={C * (1 - clamped / 100)} transform="rotate(-90 70 70)" />
        <line className="qz-ring__mark" x1="70" y1={70 - R - 10} x2="70" y2={70 - R + 10} strokeWidth="3" strokeLinecap="round" transform={`rotate(${passMark * 3.6} 70 70)`} />
      </svg>
      <div className="qz-ring__text"><strong>{Math.round(clamped)}%</strong></div>
    </div>
  );
}

interface Props {
  result: QuizResultData;
  questions: QuizQuestion[];
  lang: Lang;
  /** One line under the headline, e.g. which module this unlocks. */
  note: ReactNode;
  /** Buttons chosen by the page. */
  actions: ReactNode;
}

export function QuizResult({ result, questions, lang, note, actions }: Props) {
  const N = numberFor(lang);
  const T = (bn: string, en: string) => (lang === 'bn' ? bn : en);
  const [showReview, setShowReview] = useState(false);
  const right = result.review.filter((r) => r.correct).length;
  const score = Math.round(result.scorePercent);
  return (
    <section className="qz qz-result">
      <div className={`qz-result__hero ${result.passed ? 'is-pass' : 'is-fail'}`}>
        <ScoreRing percent={result.scorePercent} passMark={result.passMarkPercent} passed={result.passed} label={T(`স্কোর ${N(score)}%`, `Score ${score}%`)} />
        <div className="qz-result__copy">
          <h1>{result.passed ? T('অভিনন্দন, আপনি উত্তীর্ণ!', 'You passed!') : T('এবার হয়নি, আবার চেষ্টা করুন', 'Not quite yet. Try again')}</h1>
          <p className="qz-result__facts">
            {T(`${N(right)} / ${N(result.review.length)}টি সঠিক`, `${right} of ${result.review.length} correct`)} · {T(`পাস নম্বর ${N(result.passMarkPercent)}%`, `pass mark ${result.passMarkPercent}%`)}
          </p>
          <p className="qz-result__note">{note}</p>
          <div className="lx-row qz-result__actions">{actions}</div>
        </div>
      </div>

      <button type="button" className="qz-toggle" aria-expanded={showReview} onClick={() => setShowReview((v) => !v)}>
        {showReview ? T('উত্তর পর্যালোচনা লুকান', 'Hide answer review') : T('উত্তর পর্যালোচনা দেখুন', 'Review your answers')}
      </button>
      {showReview ? (
        <div className="qz-review">
          {questions.map((q, i) => {
            const r = result.review.find((x) => x.questionId === q.id);
            return (
              <article className="qz-card qz-card--review" key={q.id}>
                <div className="lx-between">
                  <p className="qz-kicker">{T(`প্রশ্ন ${N(i + 1)}`, `Question ${N(i + 1)}`)}</p>
                  <span className={`qz-pill ${r?.correct ? 'is-right' : 'is-wrong'}`}>{r?.correct ? T('সঠিক', 'Correct') : T('ভুল', 'Incorrect')}</span>
                </div>
                <h2 className="qz-question">{T(q.textBn, q.textEn)}</h2>
                {q.options.map((o) => {
                  const chosen = r?.selectedOptionIds.includes(o.id);
                  const correct = r?.correctOptionIds?.includes(o.id);
                  return (
                    <div key={o.id} className={`qz-option qz-option--static${correct ? ' is-right' : chosen ? ' is-wrong' : ''}`}>
                      <span className="qz-option__key" aria-hidden="true">{correct ? '✓' : chosen ? '✕' : ''}</span>
                      <span className="qz-option__text">{T(o.textBn, o.textEn)}</span>
                      {chosen ? <span className="qz-option__you">{T('আপনার উত্তর', 'Your answer')}</span> : null}
                    </div>
                  );
                })}
                {(lang === 'bn' ? r?.explanationBn : r?.explanationEn) ? <p className="qz-explain">💡 {lang === 'bn' ? r?.explanationBn : r?.explanationEn}</p> : null}
              </article>
            );
          })}
        </div>
      ) : null}
    </section>
  );
}
