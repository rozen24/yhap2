import assert from 'node:assert/strict';
import { test } from 'node:test';
import { JSDOM } from 'jsdom';
import { attachConnectors, drawProcessConnections, drawTypeConnections } from '../src/widgets/connectors';

const rect = (l: number, t: number, w: number, h: number) => ({ left: l, top: t, width: w, height: h, right: l + w, bottom: t + h, x: l, y: t, toJSON() {} }) as DOMRect;

/** jsdom has no layout engine, so each element states its own box: data-box="left,top,width,height". */
function page(html: string) {
  const dom = new JSDOM(`<body>${html}</body>`);
  const g = globalThis as Record<string, unknown>;
  g.document = dom.window.document;
  g.window = dom.window;
  g.requestAnimationFrame = (cb: () => void) => setTimeout(cb, 0);
  g.cancelAnimationFrame = (n: number) => clearTimeout(n);
  dom.window.Element.prototype.getBoundingClientRect = function (this: Element) {
    const b = this.getAttribute('data-box');
    if (!b) return rect(0, 0, 0, 0);
    const [l, t, w, h] = b.split(',').map(Number);
    return rect(l, t, w, h);
  };
  return dom.window.document;
}

const PROCESS = `<div class="comm-process-shell" data-box="0,0,800,400">
  <div class="comm-diagram__row">
    <div class="comm-flow-card" data-box="10,10,200,80"></div><div class="comm-flow-card" data-box="300,10,200,80"></div><div class="comm-flow-card" data-box="590,10,200,80"></div>
  </div>
  <div class="comm-diagram__row"><div class="comm-flow-card comm-flow-card--feedback" data-box="300,250,200,80"></div></div>
</div>`;

test('process diagram: two arrows run from the feedback card back to the sender and the receiver', () => {
  const doc = page(PROCESS);
  const shell = doc.querySelector<HTMLElement>('.comm-process-shell')!;
  drawProcessConnections(shell);
  const svg = shell.querySelector('svg.connection-overlay')!;
  assert.ok(svg);
  assert.equal(svg.getAttribute('viewBox'), '0 0 800 400');
  const paths = [...svg.querySelectorAll('path[marker-end]')];
  assert.equal(paths.length, 2);
  assert.ok(paths[0].getAttribute('d')!.startsWith('M 400 254'), 'starts at the top centre of the feedback card');
  assert.ok(paths[0].getAttribute('d')!.endsWith('154 86'), 'ends near the bottom of the sender card (10 + 200 * 0.72 = 154)');
  assert.ok(paths[1].getAttribute('d')!.endsWith('646 86'), 'ends near the bottom of the receiver card (590 + 200 * 0.28 = 646)');
});

test('redrawing replaces the arrows instead of piling them up', () => {
  const doc = page(PROCESS);
  const shell = doc.querySelector<HTMLElement>('.comm-process-shell')!;
  drawProcessConnections(shell);
  drawProcessConnections(shell);
  assert.equal(shell.querySelectorAll('svg.connection-overlay').length, 1);
  assert.equal(shell.querySelectorAll('svg.connection-overlay path[marker-end]').length, 2);
});

test('types diagram: five dashed links between six cards', () => {
  const cards = [[100, 0], [20, 120], [200, 120], [5, 240], [100, 240], [200, 240]]
    .map(([l, t]) => `<div class="role-card" data-box="${l},${t},80,60"></div>`).join('');
  const doc = page(`<div class="comm-types-shell" data-box="0,0,300,320">${cards}</div>`);
  const shell = doc.querySelector<HTMLElement>('.comm-types-shell')!;
  drawTypeConnections(shell);
  const paths = shell.querySelectorAll('svg.type-overlay path[stroke-dasharray]');
  assert.equal(paths.length, 5);
  assert.match(shell.querySelector('svg.type-overlay')!.getAttribute('style')!, /pointer-events:none/);
});

test('nothing is drawn when the diagram markup is incomplete', () => {
  const doc = page(`<div class="comm-process-shell" data-box="0,0,10,10"></div><div class="comm-types-shell"><div class="role-card"></div></div>`);
  drawProcessConnections(doc.querySelector<HTMLElement>('.comm-process-shell')!);
  drawTypeConnections(doc.querySelector<HTMLElement>('.comm-types-shell')!);
  assert.equal(doc.querySelectorAll('svg').length, 0);
});

test('attachConnectors draws once the page settles and can be stopped', async () => {
  const doc = page(`<div id="lesson">${PROCESS}</div><p id="plain">no diagrams here</p>`);
  const none = attachConnectors(doc.getElementById('plain')!);
  none();
  const stop = attachConnectors(doc.getElementById('lesson')!);
  await new Promise((r) => setTimeout(r, 30));
  assert.equal(doc.querySelectorAll('svg.connection-overlay path[marker-end]').length, 2);
  stop();
});
