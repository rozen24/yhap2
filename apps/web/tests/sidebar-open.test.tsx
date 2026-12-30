import assert from 'node:assert/strict';
import { test } from 'node:test';
import { JSDOM } from 'jsdom';

const lessons = (id: number, n: number) => Array.from({ length: n }, (_, i) => ({ id: id * 100 + i + 1, position: i + 1, titleBn: `পাঠ ${i + 1}`, titleEn: `Lesson ${i + 1}`, estimatedMinutes: 5, interactive: false }));
const modules = [1, 2, 3].map((id) => ({ id, position: id, icon: null, titleBn: `মডিউল ${id}`, titleEn: `Module ${id}`, descriptionBn: null, descriptionEn: null, heroImageUrl: null, heroImageUrlEn: null, heroMode: 'BACKGROUND' as const, heroOverlay: 55, heroStatShow: true, heroStatBg: '#8FCBFF', heroStatColor: '#0B1B2B', heroStatX: 7, heroStatY: 72, heroTitleBn: `মডিউল ${id}`, heroTitleEn: `Module ${id}`, heroDescBn: null, heroDescEn: null, heroLayout: null, lessons: lessons(id, id === 1 ? 11 : 2) }));

test('the open module gets a height so its lessons are visible, and clicking toggles it', async () => {
  // React needs a browser-like global before it loads. jsdom has no layout, so give lesson lists 44px per lesson.
  const dom = new JSDOM('<body><div id="root"></div></body>', { pretendToBeVisual: true });
  Object.assign(globalThis, { window: dom.window, document: dom.window.document, HTMLElement: dom.window.HTMLElement });
  (globalThis as Record<string, unknown>).IS_REACT_ACT_ENVIRONMENT = true;
  Object.defineProperty(dom.window.HTMLElement.prototype, 'scrollHeight', {
    get(this: HTMLElement) { return this.classList.contains('lesson-list') ? 44 * this.children.length : 0; },
  });
  const { act } = await import('react');
  const { createRoot } = await import('react-dom/client');
  const { SidebarModules } = await import('../src/components/learn/SidebarModules');

  const root = createRoot(document.getElementById('root')!);
  const calls: Array<[number, boolean]> = [];
  const render = (openModuleId: number | null) =>
    act(async () => {
      root.render(
        <SidebarModules modules={modules} status={{}} activeModuleId={1} activeLessonId={null} openModuleId={openModuleId} lang="en"
          onToggleModule={(id, wasOpen) => calls.push([id, wasOpen])} onOpenLesson={() => {}} />,
      );
    });
  const height = (id: number) => (document.getElementById(`modPanel-${id}`) as HTMLElement).style.maxHeight;

  await render(1);
  assert.equal(height(1), '484px', 'module 1 is open: 11 lessons x 44px');
  assert.equal(height(2), '0px');
  assert.equal(document.getElementById('modPanel-1')!.getAttribute('data-open'), 'true');

  await render(2); // accordion: opening another module closes the first
  assert.equal(height(1), '0px');
  assert.equal(height(2), '88px');
  assert.equal(document.getElementById('modTrigger-2')!.getAttribute('aria-expanded'), 'true');

  await act(async () => { document.getElementById('modTrigger-2')!.dispatchEvent(new dom.window.MouseEvent('click', { bubbles: true })); });
  await act(async () => { document.getElementById('modTrigger-3')!.dispatchEvent(new dom.window.MouseEvent('click', { bubbles: true })); });
  assert.deepEqual(calls, [[2, true], [3, false]], 'the shell is told which module was clicked and whether it was open');

  await render(null);
  assert.equal(height(2), '0px');
  await act(async () => root.unmount());
});
