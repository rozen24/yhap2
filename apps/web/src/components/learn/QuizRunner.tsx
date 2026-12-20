'use client';
import { useEffect, useRef, useState } from 'react';
import { numberFor, type Lang } from './format';

export interface QuizQuestion {
  id: number;
  type: 'SINGLE_CHOICE' | 'MULTI_CHOICE' | 'TRUE_FALSE';
  textBn: string;
  textEn: string;
  points: number;
  options: { id: number; textBn: string; textEn: string }[];
}
export interface QuizAttempt {
  attemptId: string;
  expiresAt: string | null;
  assessment: { id: number; type: 'MODULE_QUIZ' | 'FINAL'; titleBn: string; titleEn: string; passMarkPercent: number };
  questions: QuizQuestion[];
}
export type QuizAnswer = { questionId: number; optionIds: number[] };

const LETTERS = { en: 'ABCDEFGH', bn: 'কখগঘঙচছজ' };

interface Props {
  attempt: QuizAttempt;
  lang: Lang;
  busy: boolean;
  error: string | null;
  onSubmit: (answers: QuizAnswer[]) => void;
}

/** One question at a time with big answer cards, a progress bar and numbered dots. Does no fetching: the page does that. */
export function QuizRunner({ attempt, lang, busy, error, onSubmit }: Props) {
  const N = numberFor(lang);
  const T = (bn: string, en: string) => (lang === 'bn' ? bn : en);
  const qs = attempt.questions;
  const [index, setIndex] = useState(0);
  const [answers, setAnswers] = useState<Record<number, number[]>>({});
  const [confirming, setConfirming] = useState(false);
  const [left, setLeft] = useState<number | null>(null);
  const q = qs[index];
  const answered = qs.filter((x) => (answers[x.id] ?? []).length > 0).length;
  const unanswered = qs.length - answered;

  const latest = useRef({ answers, qs, busy });
  latest.current = { answers, qs, busy };
  const send = () => onSubmit(qs.map((x) => ({ questionId: x.id, optionIds: answers[x.id] ?? [] })));
  const trySubmit = () => (unanswered > 0 ? setConfirming(true) : send());
  const pick = (optionId: number) => {
    if (!q || busy) return;
    setConfirming(false);
    setAnswers((a) => {
      const cur = a[q.id] ?? [];
      return { ...a, [q.id]: q.type === 'MULTI_CHOICE' ? (cur.includes(optionId) ? cur.filter((x) => x !== optionId) : [...cur, optionId]) : [optionId] };
    });
  };

  // Timed quizzes send whatever has been answered when the time is up.
  useEffect(() => {
    if (!attempt.expiresAt) return;
    let sent = false;
    const tick = () => {
      const s = Math.max(0, Math.round((new Date(attempt.expiresAt!).getTime() - Date.now()) / 1000));
      setLeft(s);
      if (s === 0 && !sent && !latest.current.busy) {
        sent = true;
        const { answers: a, qs: all } = latest.current;
        onSubmit(all.map((x) => ({ questionId: x.id, optionIds: a[x.id] ?? [] })));
      }
    };
    tick();
    const id = setInterval(tick, 1000);
    return () => clearInterval(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [attempt.expiresAt]);

  // Keyboard: ← → move between questions, 1-9 choose an answer.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement | null;
      if (t && ['INPUT', 'TEXTAREA', 'SELECT'].includes(t.tagName)) return;
      if (e.key === 'ArrowRight') setIndex((i) => Math.min(qs.length - 1, i + 1));
      else if (e.key === 'ArrowLeft') setIndex((i) => Math.max(0, i - 1));
      else if (/^[1-9]$/.test(e.key) && q?.options[Number(e.key) - 1]) pick(q.options[Number(e.key) - 1].id);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [q?.id, qs.length, busy]);

  if (!q) return null;
  const mm = (s: number) => `${N(Math.floor(s / 60))}:${String(s % 60).padStart(2, '0').replace(/\d/g, (d) => N(Number(d)))}`;
  const multi = q.type === 'MULTI_CHOICE';

  return (
    <section className="qz" aria-label={T(attempt.assessment.titleBn, attempt.assessment.titleEn)}>
      <header className="qz-head">
        <div className="qz-head__row">
          <h1 className="qz-head__title">{T(attempt.assessment.titleBn, attempt.assessment.titleEn)}</h1>
          <div className="qz-head__chips">
            <span className="qz-chip">{T(`পাস নম্বর ${N(attempt.assessment.passMarkPercent)}%`, `Pass mark ${N(attempt.assessment.passMarkPercent)}%`)}</span>
            {left !== null ? <span className={`qz-chip qz-chip--time${left <= 60 ? ' is-low' : ''}`}>⏱ {mm(left)}</span> : null}
          </div>
        </div>
        <div className="qz-progress" role="progressbar" aria-valuemin={0} aria-valuemax={qs.length} aria-valuenow={answered} aria-label={T('উত্তর দেওয়া হয়েছে', 'Answered')}>
          <div className="qz-progress__bar" style={{ width: `${(answered / qs.length) * 100}%` }} />
        </div>
        <p className="qz-head__sub">
          {T(`প্রশ্ন ${N(index + 1)} / ${N(qs.length)}`, `Question ${N(index + 1)} of ${N(qs.length)}`)} · {T(`${N(answered)}টির উত্তর দেওয়া হয়েছে`, `${N(answered)} answered`)}
        </p>
      </header>

      <article className="qz-card" key={q.id}>
        <p className="qz-kicker">{T(`প্রশ্ন ${N(index + 1)}`, `Question ${N(index + 1)}`)}</p>
        <h2 className="qz-question">{T(q.textBn, q.textEn)}</h2>
        <p className="qz-hint">{multi ? T('একাধিক সঠিক উত্তর হতে পারে', 'Select all that apply') : T('একটি উত্তর বাছাই করুন', 'Choose one answer')}</p>
        <div className="qz-options" role={multi ? 'group' : 'radiogroup'}>
          {q.options.map((o, i) => {
            const on = (answers[q.id] ?? []).includes(o.id);
            return (
              <button key={o.id} type="button" className={`qz-option${on ? ' is-selected' : ''}`} role={multi ? 'checkbox' : 'radio'} aria-checked={on} onClick={() => pick(o.id)} disabled={busy}>
                <span className="qz-option__key" aria-hidden="true">{LETTERS[lang][i] ?? i + 1}</span>
                <span className="qz-option__text">{T(o.textBn, o.textEn)}</span>
                <span className="qz-option__tick" aria-hidden="true">✓</span>
              </button>
            );
          })}
        </div>
      </article>

      <nav className="qz-dots" aria-label={T('প্রশ্নসমূহ', 'Questions')}>
        {qs.map((x, i) => (
          <button key={x.id} type="button" className={`qz-dot${i === index ? ' is-current' : ''}${(answers[x.id] ?? []).length ? ' is-answered' : ''}`} onClick={() => setIndex(i)} aria-label={T(`প্রশ্ন ${N(i + 1)}`, `Question ${N(i + 1)}`)} aria-current={i === index ? 'step' : undefined}>
            {N(i + 1)}
          </button>
        ))}
      </nav>

      {confirming ? (
        <div className="qz-confirm" role="alert">
          <p>{T(`${N(unanswered)}টি প্রশ্নের উত্তর দেওয়া হয়নি। উত্তর না দিলে সেগুলো ভুল ধরা হবে।`, `${unanswered} ${unanswered === 1 ? 'question is' : 'questions are'} unanswered and will count as wrong.`)}</p>
          <div className="lx-row">
            <button type="button" className="lx-btn lx-btn--primary" onClick={send} disabled={busy}>{T('তবুও জমা দিন', 'Submit anyway')}</button>
            <button type="button" className="lx-btn" onClick={() => { setConfirming(false); setIndex(Math.max(0, qs.findIndex((x) => !(answers[x.id] ?? []).length))); }}>{T('উত্তর দিতে ফিরে যান', 'Go back and answer')}</button>
          </div>
        </div>
      ) : null}
      {error ? <p className="lx-error" role="alert">{error}</p> : null}

      <footer className="qz-actions">
        <button type="button" className="lx-btn" disabled={index === 0 || busy} onClick={() => setIndex((i) => i - 1)}>← {T('আগের', 'Previous')}</button>
        {index < qs.length - 1 ? (
          <button type="button" className="lx-btn lx-btn--primary" disabled={busy} onClick={() => setIndex((i) => i + 1)}>{T('পরের', 'Next')} →</button>
        ) : (
          <button type="button" className="lx-btn lx-btn--primary qz-submit" disabled={busy} onClick={trySubmit}>{busy ? '…' : T('উত্তর জমা দিন', 'Submit answers')}</button>
        )}
      </footer>
    </section>
  );
}
