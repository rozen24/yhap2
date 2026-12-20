/**
 * Draws the curved arrows in the two communication diagrams (the process diagram and the types diagram).
 * Ported from updateCommConnections / updateTypeConnectors in the old dashboard.html, but scoped to one
 * lesson element and re-drawn whenever the layout changes (resize, fonts, images).
 */
const NS = 'http://www.w3.org/2000/svg';

function overlay(shell: HTMLElement, cls: string, markerId: string): SVGSVGElement {
  let svg = shell.querySelector<SVGSVGElement>(`svg.${cls}`);
  if (svg) return svg;
  svg = document.createElementNS(NS, 'svg');
  svg.setAttribute('class', cls);
  svg.setAttribute('preserveAspectRatio', 'none');
  svg.setAttribute('aria-hidden', 'true');
  const defs = document.createElementNS(NS, 'defs');
  const marker = document.createElementNS(NS, 'marker');
  for (const [k, v] of Object.entries({ id: markerId, markerWidth: '8', markerHeight: '8', refX: '6', refY: '4', orient: 'auto', markerUnits: 'strokeWidth' })) marker.setAttribute(k, v);
  const tip = document.createElementNS(NS, 'path');
  tip.setAttribute('d', 'M0,0 L8,4 L0,8 L2,4 z');
  tip.setAttribute('fill', '#20A6C9');
  marker.appendChild(tip);
  defs.appendChild(marker);
  svg.appendChild(defs);
  shell.appendChild(svg);
  return svg;
}

const clear = (svg: SVGSVGElement) => svg.querySelectorAll('path').forEach((p) => { if (!p.closest('defs')) p.remove(); });
const size = (svg: SVGSVGElement, r: DOMRect) => svg.setAttribute('viewBox', `0 0 ${Math.max(100, Math.ceil(r.width))} ${Math.max(100, Math.ceil(r.height))}`);

export function drawProcessConnections(shell: HTMLElement) {
  const rows = shell.querySelectorAll('.comm-diagram__row');
  if (rows.length < 2) return;
  const flowCards = rows[0].querySelectorAll('.comm-flow-card');
  const feedback = rows[1].querySelector('.comm-flow-card--feedback') ?? rows[1].querySelector('.comm-flow-card');
  if (!flowCards.length || !feedback) return;
  const svg = overlay(shell, 'connection-overlay', 'conn-arrow');
  const box = shell.getBoundingClientRect();
  const s = flowCards[0].getBoundingClientRect();
  const r = flowCards[flowCards.length - 1].getBoundingClientRect();
  const f = feedback.getBoundingClientRect();
  const sx = s.left + s.width * 0.72 - box.left, sy = s.bottom - box.top - 4;
  const rx = r.left + r.width * 0.28 - box.left, ry = r.bottom - box.top - 4;
  const fx = f.left + f.width / 2 - box.left, fy = f.top - box.top + 4;
  size(svg, box);
  clear(svg);
  const c1y = fy - 18;
  for (const d of [`M ${fx} ${fy} C ${fx - 10} ${c1y} ${sx + 18} ${sy + 8} ${sx} ${sy}`, `M ${fx} ${fy} C ${fx + 10} ${c1y} ${rx - 18} ${ry + 8} ${rx} ${ry}`]) {
    const p = document.createElementNS(NS, 'path');
    p.setAttribute('d', d);
    p.setAttribute('stroke-linecap', 'round');
    p.setAttribute('marker-end', 'url(#conn-arrow)');
    svg.appendChild(p);
  }
}

export function drawTypeConnections(shell: HTMLElement) {
  const cards = shell.querySelectorAll('.role-card');
  if (cards.length < 6) return;
  const svg = overlay(shell, 'type-overlay', 'type-arrow');
  const box = shell.getBoundingClientRect();
  const at = (el: Element, edge: 'top' | 'bottom') => {
    const r = el.getBoundingClientRect();
    return { x: r.left + r.width / 2 - box.left, y: (edge === 'top' ? r.top : r.bottom) - box.top };
  };
  const comm = at(cards[0], 'bottom');
  const [interpersonal, mass, twoPerson, group, media] = [1, 2, 3, 4, 5].map((i) => at(cards[i], 'top'));
  size(svg, box);
  svg.setAttribute('style', 'position:absolute; inset:0; pointer-events:none;');
  clear(svg);
  const link = (a: { x: number; y: number }, b: { x: number; y: number }) => {
    const p = document.createElementNS(NS, 'path');
    const cy = a.y + (b.y - a.y) * 0.4;
    p.setAttribute('d', `M ${a.x} ${a.y} C ${a.x} ${cy} ${b.x} ${cy} ${b.x} ${b.y}`);
    for (const [k, v] of Object.entries({ stroke: '#20A6C9', 'stroke-width': '1.5', 'stroke-dasharray': '5 3', fill: 'none', 'stroke-linecap': 'round', opacity: '0.9', 'marker-end': 'url(#type-arrow)' })) p.setAttribute(k, v);
    svg.appendChild(p);
  };
  link(comm, interpersonal); link(comm, mass); link(interpersonal, twoPerson); link(interpersonal, group); link(mass, media);
}

function watch(shell: HTMLElement, draw: (s: HTMLElement) => void): () => void {
  let raf = 0;
  const run = () => { cancelAnimationFrame(raf); raf = requestAnimationFrame(() => draw(shell)); };
  run();
  window.addEventListener('resize', run);
  const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(run) : null;
  ro?.observe(shell);
  void document.fonts?.ready.then(run);
  shell.querySelectorAll('img').forEach((i) => i.addEventListener('load', run));
  return () => { cancelAnimationFrame(raf); window.removeEventListener('resize', run); ro?.disconnect(); };
}

/** Call after a lesson's HTML is in the page. Returns a function that stops the updates. */
export function attachConnectors(root: HTMLElement): () => void {
  const stops: Array<() => void> = [];
  const process = root.querySelector<HTMLElement>('.comm-process-shell');
  const types = root.querySelector<HTMLElement>('.comm-types-shell');
  if (process) stops.push(watch(process, drawProcessConnections));
  if (types) stops.push(watch(types, drawTypeConnections));
  return () => stops.forEach((s) => s());
}
