/**
 * Reads the old static dashboard.html in a headless DOM, renders every lesson exactly as the old page did,
 * and writes tools/legacy-content.json (modules, lessons, Bengali and English bodies) for import-legacy.ts.
 *
 *   npm run legacy:extract -- ../../legacy/dashboard.html
 */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import * as cheerio from 'cheerio';
import { JSDOM, VirtualConsole } from 'jsdom';

const file = resolve(process.argv[2] ?? '../../legacy/dashboard.html');
const out = resolve(__dirname, 'legacy-content.json');
const webLegacy = resolve(__dirname, '../../web/src/legacy');
const lessonStyles = new Set<string>();

const errors: string[] = [];
const vc = new VirtualConsole();
vc.on('jsdomError', (e) => errors.push(String(e.message).slice(0, 120)));

const dom = new JSDOM(readFileSync(file, 'utf8'), {
  runScripts: 'dangerously',
  pretendToBeVisual: true,
  url: 'http://localhost/dashboard.html',
  virtualConsole: vc,
  beforeParse(w: any) {
    w.Chart = class { constructor() {} destroy() {} update() {} };
    w.Chart.register = () => undefined;
    w.matchMedia ??= () => ({ matches: false, addListener() {}, removeListener() {}, addEventListener() {}, removeEventListener() {} });
    w.IntersectionObserver ??= class { observe() {} unobserve() {} disconnect() {} };
    w.ResizeObserver ??= class { observe() {} unobserve() {} disconnect() {} };
    w.scrollTo = () => undefined;
    w.HTMLElement.prototype.scrollIntoView = () => undefined;
  },
});
const w: any = dom.window;

const MODULES: any[] = w.eval('MODULES');
const LBN: string[][] = w.eval('LESSONS_BN');
const LEN: string[][] = w.eval('LESSONS_EN');
const area = w.document.getElementById('contentArea');
if (!area || typeof w.renderLessonPage !== 'function') throw new Error('dashboard.html does not look like the YHAP dashboard');

// The old site served images from the same folder as dashboard.html. Make every local path root-absolute
// (globe.png -> /globe.png, images/a.png -> /images/a.png) so lessons work from any URL once the files sit in apps/web/public.
const isLocal = (u: string) => !!u && !/^(\/|https?:|data:|#|mailto:|tel:|blob:)/i.test(u);
const toAbsoluteImages = (html: string) =>
  html
    .replace(/\b(src)="([^"]+)"/g, (m, a, u) => (isLocal(u) ? `${a}="/${u.replace(/^\.\//, '')}"` : m))
    .replace(/url\((['"]?)(?!\/|https?:|data:|#)([^)'"]+)\1\)/g, (m, q, u) => (/\.(png|jpe?g|gif|webp|svg)$/i.test(u) ? `url(${q}/${u}${q})` : m));

const report = {
  source: file, modules: MODULES.length, lessons: 0, withContent: 0, placeholders: [] as string[], withWidgets: [] as { lesson: string; widgets: string[] }[],
  withFormControls: [] as string[], withStyleBlocks: [] as string[], emptyLanguage: [] as string[], otherLangClasses: {} as Record<string, number>,
  countMismatch: [] as string[], images: new Set<string>(), jsErrors: errors.length,
};

const modules = MODULES.map((m, mi) => {
  const titlesEn = LEN[mi] ?? [];
  const titlesBn = LBN[mi] ?? [];
  if (m.totalLessons !== titlesEn.length) report.countMismatch.push(`module ${mi + 1}: MODULES says ${m.totalLessons}, titles list has ${titlesEn.length}`);
  const lessons = titlesEn.map((titleEn, li) => {
    const key = `m${mi + 1}-l${li + 1}`;
    report.lessons++;
    area.innerHTML = '';
    try {
      w.renderLessonPage(mi, li);
    } catch (e) {
      errors.push(`${key}: ${(e as Error).message}`);
    }
    const $ = cheerio.load(`<div id="root">${area.innerHTML}</div>`, null, false);
    const placeholder = $('.lesson-placeholder').length > 0;
    $('h1.lesson-heading, .lesson-meta').remove();

    const widgets: string[] = [];
    $('canvas').each((_, el) => {
      const id = $(el).attr('id') ?? `canvas-${widgets.length + 1}`;
      widgets.push(id);
      $(el).replaceWith(`<div data-widget="${id}" class="widget-slot"></div>`);
    });
    // Lessons whose diagrams get their arrows from a script in the old page (now drawn by the web app).
    if ($('.comm-process-shell').length) widgets.push('comm-process');
    if ($('.comm-types-shell').length) widgets.push('comm-types');
    if ($('button, input, select, textarea, form, script').length) report.withFormControls.push(key);
    if ($('style').length) report.withStyleBlocks.push(key);
    $('style').each((_, el) => { lessonStyles.add($(el).text().trim()); });
    $('style, script').remove();

    $('[class]').each((_, el) => {
      for (const c of ($(el).attr('class') ?? '').split(/\s+/)) {
        if (c !== 'bn' && c !== 'en' && /(^|[-_])(bn|en|bangla|english)([-_]|$)/i.test(c)) report.otherLangClasses[c] = (report.otherLangClasses[c] ?? 0) + 1;
      }
    });

    const inner = $('#root .lesson-body').html() ?? $('#root').html() ?? '';
    const split = (drop: string) => {
      const c = cheerio.load(`<div id="r">${inner}</div>`, null, false);
      c(drop).remove(); // drop = the other language's classes
      return toAbsoluteImages((c('#r').html() ?? '').trim());
    };
    const bodyBn = placeholder ? '' : split('.en, .lang-en');
    const bodyEn = placeholder ? '' : split('.bn, .lang-bn');
    if (placeholder) report.placeholders.push(key);
    else {
      report.withContent++;
      if (!bodyBn.replace(/<[^>]+>/g, '').trim()) report.emptyLanguage.push(`${key} (no Bengali text)`);
      if (!bodyEn.replace(/<[^>]+>/g, '').trim()) report.emptyLanguage.push(`${key} (no English text)`);
      for (const m of (bodyBn + bodyEn).matchAll(/src="(\/[^"]+)"/g)) report.images.add(m[1]);
    }
    if (widgets.length) report.withWidgets.push({ lesson: key, widgets });
    return { legacyKey: key, position: li + 1, titleBn: titlesBn[li] ?? titleEn, titleEn, bodyBn, bodyEn, widgets, placeholder };
  });
  return { legacyKey: `m${mi + 1}`, position: mi + 1, icon: m.icon ?? null, titleBn: m.titleBn, titleEn: m.titleEn, descriptionBn: m.descBn ?? m.descriptionBn ?? null, descriptionEn: m.descEn ?? m.descriptionEn ?? null, lessons };
});

// CSS the web app needs so the imported lessons look like they did before.
const html = readFileSync(file, 'utf8');
const mainCss = html.match(/<style>([\s\S]*?)<\/style>/)?.[1] ?? '';
mkdirSync(webLegacy, { recursive: true });
writeFileSync(resolve(webLegacy, 'dashboard.css'), mainCss.trim() + '\n');
writeFileSync(resolve(webLegacy, 'lesson-extra.css'), [...lessonStyles].join('\n\n') + '\n');

writeFileSync(resolve(__dirname, 'legacy-assets.txt'), [...report.images].sort().join('\n') + '\n');
writeFileSync(out, JSON.stringify({ extractedAt: new Date().toISOString(), modules }, null, 1));
const bytes = Buffer.byteLength(JSON.stringify(modules));
console.log(JSON.stringify({ ...report, images: [...report.images].length, imageSample: [...report.images].slice(0, 4), jsErrorSample: errors.slice(0, 3), jsonKB: Math.round(bytes / 1024), mainCssKB: Math.round(mainCss.length / 1024), lessonStyleBlocks: lessonStyles.size }, null, 1));
w.close();
process.exit(0);
