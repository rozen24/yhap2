import assert from 'node:assert/strict';
import { test } from 'node:test';
import { JSDOM } from 'jsdom';
import { renderToStaticMarkup } from 'react-dom/server';
import { ModuleOverview } from '../src/components/learn/ModuleOverview';
import { QuizResult, ScoreRing } from '../src/components/learn/QuizResult';
import { QuizRunner, type QuizAttempt } from '../src/components/learn/QuizRunner';
import { SidebarModules } from '../src/components/learn/SidebarModules';
import { TopProgress } from '../src/components/learn/TopProgress';
import { fromServerQuestion, toQuestionBody } from '../src/components/admin/quiz-payload';
import type { ModuleState } from '../src/lib/types';

const text = (el: Element | null | undefined) => (el?.textContent ?? '').replace(/\s+/g, ' ').trim();
const doc = (html: string) => new JSDOM(`<body>${html}</body>`).window.document;

const lessons = (id: number, n: number) => Array.from({ length: n }, (_, i) => ({ id: id * 100 + i + 1, position: i + 1, titleBn: `পাঠ ${i + 1}`, titleEn: `Lesson ${i + 1}`, estimatedMinutes: 5, interactive: false }));
const mod = (id: number, n: number) => ({ id, position: n, icon: '🌍', titleBn: `মডিউল-${n}`, titleEn: `Module-${n}`, descriptionBn: 'বিবরণ', descriptionEn: 'About it', heroImageUrl: null, heroImageUrlEn: null, heroMode: 'BACKGROUND' as const, heroOverlay: 55, heroStatShow: true, heroStatBg: '#8FCBFF', heroStatColor: '#0B1B2B', heroStatX: 7, heroStatY: 72, heroTitleBn: `মডিউল-${n}`, heroTitleEn: `Module-${n}`, heroDescBn: 'বিবরণ', heroDescEn: 'About it', heroLayout: null, lessons: lessons(id, id === 1 ? 11 : 2) });
const modules = [mod(1, 1), mod(2, 2)];
const state = (over: Partial<ModuleState> & { moduleId: number }): ModuleState => ({
  position: over.moduleId, lessonsTotal: 11, lessonsDone: 11, quiz: { id: 7, questionCount: 10, attemptsUsed: 0, bestScore: null, passed: false, inProgressAttemptId: null },
  cleared: false, locked: false, lockedByModuleId: null, ...over,
});
const overview = (s: ModuleState, props: Partial<Parameters<typeof ModuleOverview>[0]> = {}) =>
  doc(renderToStaticMarkup(<ModuleOverview module={modules[0]} index={0} count={24} status={{}} currentLessonId={null} lang="en" onOpenLesson={() => {}} state={s} onOpenQuiz={() => {}} continueLabel="Continue to Module 2" onContinue={() => {}} {...props} />));

test('quiz payload strips server-owned question and option fields before saving', () => {
  const question = fromServerQuestion({
    id: 21, assessmentId: 3, position: 2, type: 'SINGLE_CHOICE', textBn: 'প্রশ্ন', textEn: 'Question',
    explanationBn: null, explanationEn: null, points: 2,
    options: [{ id: 9, questionId: 21, textBn: 'উত্তর', textEn: 'Answer', isCorrect: true }],
  });
  const body = toQuestionBody(question);
  assert.equal('id' in body, false);
  assert.equal(body.explanationBn, undefined);
  assert.equal(body.explanationEn, undefined);
  assert.equal('id' in body.options[0], false);
  assert.deepEqual(body.options[0], { textBn: 'উত্তর', textEn: 'Answer', isCorrect: true });
});

test('module overview: the quiz stays locked until every lesson is done and shows how far along you are', () => {
  const d = overview(state({ moduleId: 1, lessonsDone: 3 }));
  const card = d.querySelector('.module-quiz')!;
  assert.equal(card.getAttribute('data-state'), 'locked');
  assert.match(text(card), /Finish every lesson to unlock the quiz \(3\/11 done\)/);
  assert.equal(d.querySelector('.module-quiz__bar')!.getAttribute('aria-valuenow'), '3');
  assert.ok((d.querySelector('.module-quiz__action button') as HTMLButtonElement).disabled);
});

test('module overview: ready, failed-so-far and passed states of the quiz card', () => {
  const todo = overview(state({ moduleId: 1 }));
  assert.equal(todo.querySelector('.module-quiz')!.getAttribute('data-state'), 'todo');
  assert.match(text(todo.querySelector('.module-quiz__facts')), /10 questions.*Pass mark 80%.*Unlimited retakes/);
  assert.equal(text(todo.querySelector('.module-quiz__action button')), 'Start quiz');

  const retry = overview(state({ moduleId: 1, quiz: { id: 7, questionCount: 10, attemptsUsed: 2, bestScore: 60, passed: false, inProgressAttemptId: null } }));
  assert.equal(retry.querySelector('.module-quiz')!.getAttribute('data-state'), 'retry');
  assert.match(text(retry.querySelector('.module-quiz__body')), /Best score 60%.*need 80%.*retake it as often as you like/);
  assert.equal(text(retry.querySelector('.module-quiz__action button')), 'Retake quiz');

  const passed = overview(state({ moduleId: 1, cleared: true, quiz: { id: 7, questionCount: 10, attemptsUsed: 3, bestScore: 90, passed: true, inProgressAttemptId: null } }));
  assert.equal(passed.querySelector('.module-quiz')!.getAttribute('data-state'), 'passed');
  const buttons = [...passed.querySelectorAll('.module-quiz__action button')].map((b) => text(b));
  assert.deepEqual(buttons, ['Continue to Module 2 →', 'Retake to improve']);
});

test('module overview: a locked module explains why and disables its lessons', () => {
  const d = overview(state({ moduleId: 2, locked: true, lockedByModuleId: 1 }), { blocker: { index: 0, quizId: 7 } });
  assert.match(text(d.querySelector('.module-lock')), /locked.*at least 80% on the Module 1 quiz/);
  assert.match(text(d.querySelector('.module-lock button')), /Go to the Module 1 quiz/);
  const cards = [...d.querySelectorAll('.lesson-card')];
  assert.ok(cards.every((c) => c.classList.contains('is-locked')));
  assert.ok([...d.querySelectorAll('.card-cta')].every((b) => (b as HTMLButtonElement).disabled && text(b).startsWith('Locked')));
  assert.equal(d.querySelector('.module-quiz')!.getAttribute('data-state'), 'locked');
});

test('sidebar: lock icons, disabled lessons of a locked module and a quiz row per module', () => {
  const states = [
    state({ moduleId: 1, cleared: true, quiz: { id: 7, questionCount: 10, attemptsUsed: 1, bestScore: 90, passed: true, inProgressAttemptId: null } }),
    state({ moduleId: 2, locked: true, lockedByModuleId: 1, lessonsTotal: 2, lessonsDone: 0, quiz: { id: 8, questionCount: 5, attemptsUsed: 0, bestScore: null, passed: false, inProgressAttemptId: null } }),
  ];
  const opened: number[] = [];
  const d = doc(renderToStaticMarkup(<SidebarModules modules={modules} status={{}} activeModuleId={1} activeLessonId={null} openModuleId={1} lang="en" moduleStates={states} activeQuizId={null} onToggleModule={() => {}} onOpenLesson={() => {}} onOpenQuiz={(id) => opened.push(id)} />));
  const triggers = [...d.querySelectorAll('.module-trigger')];
  assert.equal(text(triggers[1].querySelector('.module-status')), '🔒');
  assert.equal(triggers[1].querySelector('.module-status')!.getAttribute('data-state'), 'locked');
  assert.ok([...d.querySelectorAll('#modPanel-2 .lesson-btn')].every((b) => (b as HTMLButtonElement).disabled));
  const q1 = d.querySelector('#modPanel-1 .lesson-btn--quiz')!;
  assert.equal(text(q1.querySelector('.lesson-dot')), '✓');
  assert.match(text(q1), /Module quiz.*90%/);
  assert.ok(!(q1 as HTMLButtonElement).disabled);
  const q2 = d.querySelector('#modPanel-2 .lesson-btn--quiz') as HTMLButtonElement;
  assert.ok(q2.disabled);
  assert.equal(text(q2.querySelector('.lesson-dot')), '🔒');
});

test('top bar shows "Module 1/24 · Quiz" on a quiz page', () => {
  const d = doc(renderToStaticMarkup(<TopProgress module={{ index: 0, count: 24, lessonIndex: null, lessonCount: 11, pct: 100, kind: 'quiz' }} overall={{ done: 11, total: 131, pct: 8 }} />));
  assert.equal(text(d.querySelector('.progress-label.en')), 'Module 1/24 · Quiz');
  assert.equal(text(d.querySelector('.progress-label.bn')), 'মডিউল ১/২৪ · কুইজ');
});

test('score ring: the arc follows the score and a tick marks the pass mark', () => {
  const pass = doc(renderToStaticMarkup(<ScoreRing percent={90} passMark={80} passed label="Score 90%" />));
  assert.ok(pass.querySelector('.qz-ring')!.classList.contains('is-pass'));
  const circumference = 2 * Math.PI * 54;
  assert.ok(Math.abs(Number(pass.querySelector('.qz-ring__value')!.getAttribute('stroke-dashoffset')) - circumference * 0.1) < 0.01);
  assert.equal(pass.querySelector('.qz-ring__mark')!.getAttribute('transform'), 'rotate(288 70 70)');
  assert.equal(text(pass.querySelector('.qz-ring__text')), '90%');
  const fail = doc(renderToStaticMarkup(<ScoreRing percent={40} passMark={80} passed={false} label="Score 40%" />));
  assert.ok(fail.querySelector('.qz-ring')!.classList.contains('is-fail'));
});

// ── interactive behaviour, in a real DOM ──
const attempt = (over: Partial<QuizAttempt> = {}): QuizAttempt => ({
  attemptId: 'a1', expiresAt: null, assessment: { id: 7, type: 'MODULE_QUIZ', titleBn: 'কুইজ', titleEn: 'Module 1 quiz', passMarkPercent: 80 },
  questions: [
    { id: 1, type: 'SINGLE_CHOICE', textBn: 'প্রশ্ন ১', textEn: 'First?', points: 1, options: [{ id: 11, textBn: 'ক', textEn: 'Yes' }, { id: 12, textBn: 'খ', textEn: 'No' }, { id: 13, textBn: 'গ', textEn: 'Maybe' }] },
    { id: 2, type: 'MULTI_CHOICE', textBn: 'প্রশ্ন ২', textEn: 'Second?', points: 1, options: [{ id: 21, textBn: 'ক', textEn: 'A' }, { id: 22, textBn: 'খ', textEn: 'B' }, { id: 23, textBn: 'গ', textEn: 'C' }] },
    { id: 3, type: 'TRUE_FALSE', textBn: 'প্রশ্ন ৩', textEn: 'Third?', points: 1, options: [{ id: 31, textBn: 'সত্য', textEn: 'True' }, { id: 32, textBn: 'মিথ্যা', textEn: 'False' }] },
  ],
  ...over,
});

async function browser() {
  const dom = new JSDOM('<body><div id="root"></div></body>', { pretendToBeVisual: true });
  Object.assign(globalThis, { window: dom.window, document: dom.window.document, HTMLElement: dom.window.HTMLElement, KeyboardEvent: dom.window.KeyboardEvent });
  (globalThis as Record<string, unknown>).IS_REACT_ACT_ENVIRONMENT = true;
  const { act } = await import('react');
  const { createRoot } = await import('react-dom/client');
  const root = createRoot(document.getElementById('root')!);
  const click = (el: Element | null) => act(async () => { el!.dispatchEvent(new dom.window.MouseEvent('click', { bubbles: true })); });
  const press = (key: string) => act(async () => { dom.window.dispatchEvent(new dom.window.KeyboardEvent('keydown', { key, bubbles: true })); });
  return { dom, act, root, click, press, q: (s: string) => document.querySelector(s), all: (s: string) => [...document.querySelectorAll(s)] };
}
const button = (label: string) => [...document.querySelectorAll('button')].find((b) => text(b).includes(label)) ?? null;

test('quiz runner: answer, move between questions, confirm unanswered ones and submit', async () => {
  const b = await browser();
  const sent: unknown[] = [];
  await b.act(async () => b.root.render(<QuizRunner attempt={attempt()} lang="en" busy={false} error={null} onSubmit={(a) => sent.push(a)} />));
  assert.equal(text(b.q('.qz-head__title')), 'Module 1 quiz');
  assert.equal(text(b.q('.qz-chip')), 'Pass mark 80%');
  assert.equal(text(b.q('.qz-head__sub')), 'Question 1 of 3 · 0 answered');
  assert.equal(b.q('.qz-options')!.getAttribute('role'), 'radiogroup');

  await b.click(b.all('.qz-option')[1]);
  assert.ok(b.all('.qz-option')[1].classList.contains('is-selected'));
  assert.equal(b.all('.qz-option')[1].getAttribute('aria-checked'), 'true');
  await b.click(b.all('.qz-option')[2]); // single answer: picking another replaces it
  assert.deepEqual(b.all('.qz-option.is-selected').map((o) => text(o.querySelector('.qz-option__text'))), ['Maybe']);
  assert.equal(text(b.q('.qz-head__sub')), 'Question 1 of 3 · 1 answered');

  await b.click(button('Next'));
  assert.equal(text(b.q('.qz-question')), 'Second?');
  assert.equal(b.q('.qz-options')!.getAttribute('role'), 'group');
  await b.click(b.all('.qz-option')[0]);
  await b.click(b.all('.qz-option')[2]);
  assert.equal(b.all('.qz-option.is-selected').length, 2, 'multiple answers can be ticked');
  await b.click(b.all('.qz-option')[0]);
  assert.equal(b.all('.qz-option.is-selected').length, 1, 'and ticked again to remove');
  await b.click(b.all('.qz-option')[0]);

  await b.press('ArrowRight');
  assert.equal(text(b.q('.qz-question')), 'Third?');
  await b.click(button('Submit answers'));
  assert.match(text(b.q('.qz-confirm')), /1 question is unanswered and will count as wrong/);
  assert.equal(sent.length, 0, 'nothing is sent until the learner confirms');
  await b.press('2'); // keyboard: choose the second answer
  assert.equal(b.q('.qz-confirm'), null, 'answering clears the warning');
  await b.click(button('Submit answers'));
  assert.deepEqual(sent, [[{ questionId: 1, optionIds: [13] }, { questionId: 2, optionIds: [23, 21] }, { questionId: 3, optionIds: [32] }]]);
  await b.act(async () => b.root.unmount());
});

test('quiz runner: "Submit anyway" sends the blanks, and a timed quiz submits itself when time is up', async () => {
  const b = await browser();
  const sent: Array<Array<{ questionId: number; optionIds: number[] }>> = [];
  await b.act(async () => b.root.render(<QuizRunner attempt={attempt()} lang="en" busy={false} error={null} onSubmit={(a) => sent.push(a)} />));
  await b.click(b.all('.qz-dot')[2]);
  await b.click(button('Submit answers'));
  await b.click(button('Submit anyway'));
  assert.deepEqual(sent[0].map((a) => a.optionIds), [[], [], []]);
  await b.act(async () => b.root.unmount());

  const b2 = await browser();
  const auto: unknown[] = [];
  await b2.act(async () => b2.root.render(<QuizRunner attempt={attempt({ expiresAt: new Date(Date.now() - 5000).toISOString() })} lang="en" busy={false} error={null} onSubmit={(a) => auto.push(a)} />));
  assert.equal(auto.length, 1, 'time is up, so it is sent once');
  assert.equal(text(b2.q('.qz-chip--time')), '⏱ 0:00');
  await b2.act(async () => b2.root.unmount());
});

test('quiz result: shows the verdict, what to do next, and the answer review on demand', async () => {
  const b = await browser();
  const questions = attempt().questions;
  const result = {
    scorePercent: 66.7, passed: false, passMarkPercent: 80, type: 'MODULE_QUIZ' as const,
    review: [
      { questionId: 1, correct: true, selectedOptionIds: [11], correctOptionIds: [11], explanationEn: 'Because.' },
      { questionId: 2, correct: false, selectedOptionIds: [22], correctOptionIds: [21, 23] },
      { questionId: 3, correct: true, selectedOptionIds: [31], correctOptionIds: [31] },
    ],
  };
  await b.act(async () => b.root.render(<QuizResult result={result} questions={questions} lang="en" note="You need at least 80% to unlock Module 2." actions={<button>Retake quiz</button>} />));
  assert.equal(text(b.q('.qz-result__copy h1')), 'Not quite yet. Try again');
  assert.equal(text(b.q('.qz-result__facts')), '2 of 3 correct · pass mark 80%');
  assert.equal(text(b.q('.qz-ring__text')), '67%');
  assert.ok(b.q('.qz-result__hero')!.classList.contains('is-fail'));
  assert.equal(b.q('.qz-review'), null);
  await b.click(b.q('.qz-toggle'));
  assert.deepEqual(b.all('.qz-pill').map(text), ['Correct', 'Incorrect', 'Correct']);
  assert.equal(b.all('.qz-option--static.is-right').length, 4, 'every correct answer is marked');
  assert.equal(b.all('.qz-option--static.is-wrong').length, 1, 'the wrong choice is marked');
  assert.equal(text(b.q('.qz-explain')), '💡 Because.');
  await b.act(async () => b.root.unmount());
});
