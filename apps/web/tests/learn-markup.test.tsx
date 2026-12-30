import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { JSDOM } from 'jsdom';
import { renderToStaticMarkup } from 'react-dom/server';
import { ModuleOverview } from '../src/components/learn/ModuleOverview';
import { SidebarModules } from '../src/components/learn/SidebarModules';
import { TopProgress } from '../src/components/learn/TopProgress';

const lessons = (id: number, n: number) =>
  Array.from({ length: n }, (_, i) => ({ id: id * 100 + i + 1, position: i + 1, titleBn: `পাঠ ${i + 1}`, titleEn: `Lesson ${i + 1}`, estimatedMinutes: 5, interactive: false }));
const mod = (id: number, n: number) => ({
  id, position: n, icon: '🌍', titleBn: `মডিউল-${n}`, titleEn: `Module-${n}: Global & Bangladesh Context`,
  descriptionBn: 'এই মডিউলে…', descriptionEn: 'This module covers the youth health landscape.', heroImageUrl: null, heroImageUrlEn: null, heroMode: 'BACKGROUND' as const, heroOverlay: 55,
  heroStatShow: true, heroStatBg: '#8FCBFF', heroStatColor: '#0B1B2B', heroStatX: 7, heroStatY: 72, lessons: lessons(id, id === 1 ? 11 : 2),
  heroTitleBn: `মডিউল-${n}`, heroTitleEn: `Module-${n}: Global & Bangladesh Context`,
  heroDescBn: 'এই মডিউলে…', heroDescEn: 'This module covers the youth health landscape.', heroLayout: null,
});
const modules = [mod(1, 1), mod(2, 2), mod(3, 3)];
const status = { '101': 'COMPLETED' };
const doc = (html: string) => new JSDOM(`<body>${html}</body>`).window.document;
const text = (el: Element | null | undefined) => (el?.textContent ?? '').replace(/\s+/g, ' ').trim();

test('module overview page has the hero, three counts and a card per lesson', () => {
  const d = doc(renderToStaticMarkup(<ModuleOverview module={modules[0]} index={0} count={24} status={status} currentLessonId={102} lang="en" onOpenLesson={() => {}} />));
  assert.equal(text(d.querySelector('.module-tag')), 'Module 1 of 24');
  assert.equal(text(d.querySelector('h1.module-hero__title')), 'Module-1: Global & Bangladesh Context');
  assert.equal(text(d.querySelector('.module-hero__desc')), 'This module covers the youth health landscape.');
  assert.deepEqual([...d.querySelectorAll('.stat__num')].map(text), ['11', '1', '9%']);
  assert.deepEqual([...d.querySelectorAll('.stat__label')].map(text), ['Lessons', 'Done', 'Progress']);
  assert.equal(text(d.querySelector('.module-hero__deco')), '🌍');
  assert.equal(text(d.querySelector('.section-heading')), 'All Lessons');

  const cards = [...d.querySelectorAll('.lesson-grid > article.lesson-card')];
  assert.equal(cards.length, 11);
  assert.ok(cards[0].classList.contains('is-done'));
  assert.equal(text(cards[0].querySelector('.card-num')), '01');
  assert.equal(cards[0].querySelector('.card-status')?.getAttribute('data-state'), 'done');
  assert.equal(text(cards[0].querySelector('.card-cta')), 'Review→');
  assert.ok(cards[1].classList.contains('is-active'));
  assert.equal(text(cards[1].querySelector('.card-cta')), 'Continue→');
  assert.equal(text(cards[2].querySelector('.card-cta')), 'Start→');
  assert.equal(text(cards[2].querySelector('.card-title')), 'Lesson 3');
});

test('module overview speaks Bengali with Bengali digits', () => {
  const d = doc(renderToStaticMarkup(<ModuleOverview module={modules[0]} index={0} count={24} status={status} currentLessonId={null} lang="bn" onOpenLesson={() => {}} />));
  assert.equal(text(d.querySelector('.module-tag')), 'মডিউল ১ / ২৪');
  assert.deepEqual([...d.querySelectorAll('.stat__num')].map(text), ['১১', '১', '৯%']);
  assert.equal(text(d.querySelector('.section-heading')), 'সকল পাঠ');
});

test('module overview applies valid hero images and ignores unsafe image addresses', () => {
  const render = (heroImageUrl: string) => doc(renderToStaticMarkup(
    <ModuleOverview module={{ ...modules[0], heroImageUrl }} index={0} count={24} status={status} currentLessonId={null} lang="en" onOpenLesson={() => {}} />,
  ));
  const image = render('https://cdn.example.com/module.jpg');
  const hero = image.querySelector('.module-hero')!;
  assert.ok(hero.classList.contains('has-image'));
  assert.equal(hero.getAttribute('style')?.includes('https://cdn.example.com/module.jpg'), true);

  const unsafe = render('javascript:alert(1)');
  assert.ok(!unsafe.querySelector('.module-hero')!.classList.contains('has-image'));
});

test('module overview shows a full banner without duplicate visible title text', () => {
  const d = doc(renderToStaticMarkup(
    <ModuleOverview
      module={{ ...modules[0], heroImageUrl: '/images/module-bn.jpg', heroImageUrlEn: '/images/module-en.jpg', heroMode: 'BANNER' }}
      index={0}
      count={24}
      status={status}
      currentLessonId={102}
      lang="en"
      onOpenLesson={() => {}}
    />,
  ));
  assert.equal(d.querySelector('img.module-banner__img')?.getAttribute('src'), '/images/module-en.jpg');
  assert.equal(d.querySelectorAll('.module-banner__title').length, 0);
  assert.equal(d.querySelectorAll('.module-banner .module-hero__stats').length, 1);
  assert.equal(d.querySelectorAll('h1.module-banner__sr').length, 1);
});

test('sidebar: the open module shows its lessons, marks the current one and counts progress', () => {
  const d = doc(renderToStaticMarkup(
    <SidebarModules modules={modules} status={status} activeModuleId={1} activeLessonId={102} openModuleId={1} lang="en" onToggleModule={() => {}} onOpenLesson={() => {}} />,
  ));
  assert.equal(d.querySelectorAll('.module-group').length, 3);
  const triggers = [...d.querySelectorAll('.module-trigger')];
  assert.deepEqual(triggers.map((t) => t.getAttribute('aria-expanded')), ['true', 'false', 'false']);
  assert.ok(triggers[0].classList.contains('is-active'));
  assert.deepEqual([...d.querySelectorAll('.lesson-list')].map((l) => l.getAttribute('data-open')), ['true', 'false', 'false']);
  assert.equal(d.querySelectorAll('.module-badge').length, 1);
  assert.equal(text(d.querySelector('.module-badge')), '● Now Learning');
  assert.equal(text(triggers[0].querySelector('.module-progress__label')), '1/11');
  assert.deepEqual(triggers.map((t) => text(t.querySelector('.module-status'))), ['●', '2', '3']);
  const buttons = [...d.querySelectorAll('#modPanel-1 .lesson-btn')];
  assert.equal(buttons.length, 11);
  assert.equal(text(buttons[0].querySelector('.lesson-dot')), '✓');
  assert.equal(buttons[0].querySelector('.lesson-dot')?.getAttribute('data-state'), 'done');
  assert.ok(buttons[1].classList.contains('is-active'));
  assert.equal(text(buttons[1].querySelector('.lesson-text')), 'Lesson 2Current');
  assert.equal(text(buttons[2].querySelector('.lesson-dot')), '3');
  assert.equal(d.querySelectorAll('.lesson-current-badge').length, 1);
});

test('top bar progress reads "Module 1/24 · Lesson 2/11" and "Module 1 progress: 9%"', () => {
  const onLesson = doc(renderToStaticMarkup(<TopProgress module={{ index: 0, count: 24, lessonIndex: 1, lessonCount: 11, pct: 9 }} overall={{ done: 1, total: 131, pct: 1 }} />));
  assert.equal(text(onLesson.querySelector('.progress-label.en')), 'Module 1/24 · Lesson 2/11');
  assert.equal(text(onLesson.querySelector('.progress-label.bn')), 'মডিউল ১/২৪ · পাঠ ২/১১');
  assert.equal(text(onLesson.querySelector('.progress-sub.en')), 'Module 1 progress: 9%');
  assert.equal(text(onLesson.querySelector('.progress-sub.bn')), 'মডিউল ১ অগ্রগতি: ৯%');
  assert.equal(onLesson.querySelector('.progress-track')?.getAttribute('aria-valuenow'), '1');
  assert.equal((onLesson.querySelector('#topProgress') as HTMLElement).style.width, '1%');

  const onOverview = doc(renderToStaticMarkup(<TopProgress module={{ index: 2, count: 24, lessonIndex: null, lessonCount: 4, pct: 0 }} overall={{ done: 1, total: 131, pct: 1 }} />));
  assert.equal(text(onOverview.querySelector('.progress-label.en')), 'Module 3/24 · Overview');

  const elsewhere = doc(renderToStaticMarkup(<TopProgress module={null} overall={{ done: 5, total: 131, pct: 4 }} />));
  assert.equal(text(elsewhere.querySelector('.progress-label.en')), 'Course progress');
  assert.equal(text(elsewhere.querySelector('.progress-sub.en')), '5 / 131 lessons completed');
});

test('every class the learner area uses has a rule in the original stylesheet or in learn.css', async () => {
  const ts = (await import('typescript')).default;
  const css = ['../src/legacy/dashboard.css', '../src/legacy/lesson-extra.css', '../src/styles/learn.css'].map((f) => readFileSync(new URL(f, import.meta.url), 'utf8')).join('\n');
  const files = [
    'app/(learn)/learn/layout.tsx', 'app/(learn)/learn/module/[id]/page.tsx', 'app/(learn)/learn/lesson/[id]/page.tsx', 'app/(learn)/learn/quiz/[id]/page.tsx',
    'app/(learn)/learn/assessment/page.tsx', 'components/learn/ModuleOverview.tsx', 'components/learn/SidebarModules.tsx', 'components/learn/TopProgress.tsx',
    'components/learn/QuizRunner.tsx', 'components/learn/QuizResult.tsx', 'components/learn/IdentityCard.tsx', 'app/(learn)/learn/identity/page.tsx',
  ];
  const used = new Set<string>();
  for (const f of files) {
    const src = ts.createSourceFile(f, readFileSync(new URL(`../src/${f}`, import.meta.url), 'utf8'), ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
    // Class names are the values a className can take, not the strings in its conditions.
    const collect = (n: import('typescript').Node): void => {
      if (ts.isConditionalExpression(n)) { collect(n.whenTrue); collect(n.whenFalse); return; }
      if (ts.isBinaryExpression(n) && n.operatorToken.kind === ts.SyntaxKind.AmpersandAmpersandToken) { collect(n.right); return; }
      if (ts.isStringLiteralLike(n) || ts.isTemplateHead(n) || ts.isTemplateMiddle(n) || ts.isTemplateTail(n)) n.text.split(/\s+/).forEach((c) => c && used.add(c));
      ts.forEachChild(n, collect);
    };
    const visit = (n: import('typescript').Node) => {
      if (ts.isJsxAttribute(n) && n.name.getText() === 'className' && n.initializer) collect(n.initializer);
      ts.forEachChild(n, visit);
    };
    visit(src);
  }
  const esc = (c: string) => c.replace(/[-/\\^$*+?.()|[\]{}]/g, '\\$&');
  // a name built at run time ("is-${status}") is checked as a prefix
  const rule = (c: string) => new RegExp(c.endsWith('-') ? `\\.${esc(c)}[a-z0-9]` : `\\.${esc(c)}(?![\\w-])`).test(css);
  const missing = [...used].filter((c) => /^[a-z][\w-]*$/.test(c) && !rule(c));
  assert.ok(used.size > 60, `expected to find many class names, found ${used.size}`);
  assert.deepEqual(missing, [], `classes with no rule: ${missing.join(', ')}`);
});
