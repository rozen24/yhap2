/* eslint-disable @typescript-eslint/no-explicit-any */
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { test } from 'node:test';
import { JSDOM } from 'jsdom';
import { renderToStaticMarkup } from 'react-dom/server';
import { getPath, setPath } from '../src/components/admin/fields';
import { SECTION_ORDER, SPECS, newItemBody } from '../src/components/admin/home-spec';
import { chartRows, highlightRows, kpiValue, type PublicStats } from '../src/components/home/live';
import { Paragraphs, Rich } from '../src/components/home/rich';
import { SectionView } from '../src/components/home/sections';
import type { HomeItem, HomeSectionData } from '../src/lib/home';

let n = 0;
const item = (over: Partial<HomeItem> = {}): HomeItem => ({ id: ++n, icon: null, imageUrl: null, imageAlt: null, titleBn: null, titleEn: null, bodyBn: null, bodyEn: null, url: null, accent: null, accent2: null, data: {}, ...over });
const section = (type: HomeSectionData['type'], over: Partial<HomeSectionData> = {}): HomeSectionData => ({
  id: ++n, area: 'BODY', type, anchor: null, labelBn: null, labelEn: null, titleBn: null, titleEn: null, bodyBn: null, bodyEn: null,
  imageUrl: null, imageUrlEn: null, imageAltBn: null, imageAltEn: null, settings: {}, items: [], ...over,
});
const html = (el: React.ReactElement) => new JSDOM(`<body>${renderToStaticMarkup(el)}</body>`).window.document;
const text = (el: Element | null | undefined) => (el?.textContent ?? '').replace(/\s+/g, ' ').trim();

test('typed markup: highlights and links work, anything unsafe stays plain text', () => {
  const d = html(<p><Rich text={'Young **Health Ambassador** [UNICEF](https://unicef.org) [bad](javascript:alert(1)) <b>x</b>'} /></p>);
  assert.equal(text(d.querySelector('.highlight')), 'Health Ambassador');
  const links = [...d.querySelectorAll('a')];
  assert.equal(links.length, 1, 'only the safe link becomes a link');
  assert.equal(links[0].getAttribute('href'), 'https://unicef.org');
  assert.equal(links[0].getAttribute('target'), '_blank');
  assert.match(links[0].getAttribute('rel') ?? '', /noopener/);
  assert.match(text(d.body), /\[bad\]\(javascript:alert\(1\)\)/);
  assert.equal(d.querySelector('b'), null, 'html typed into a text is not run');
  const paras = html(<div><Paragraphs text={'One.\n\nTwo with [a link](/register).\n\n\n'} /></div>);
  assert.deepEqual([...paras.querySelectorAll('p')].map(text), ['One.', 'Two with a link.']);
  assert.equal(paras.querySelector('a')!.getAttribute('href'), '/register');
});

test('live numbers: typed values pass through, live ones come from the LMS and hide small groups', () => {
  const stats: PublicStats = {
    totals: { registered: 120, verified: 100, started: 80, completed: 40, passed: 30, certified: 25 },
    byDivision: [
      { id: 1, nameBn: 'ঢাকা', nameEn: 'Dhaka', registered: 60, certified: 10 }, { id: 2, nameBn: 'সিলেট', nameEn: 'Sylhet', registered: 20, certified: 3 },
      { id: 3, nameBn: 'খুলনা', nameEn: 'Khulna', registered: 40, certified: 8 }, { id: 4, nameBn: 'বরিশাল', nameEn: 'Barisal', registered: null, certified: null },
    ],
    bySex: [{ key: 'MALE', registered: 50 }, { key: 'FEMALE', registered: 70 }, { key: 'UNKNOWN', registered: 0 }],
    byAgeGroup: [{ key: '10-14', registered: 30 }, { key: 'unknown', registered: 2 }],
    trend: [{ month: '2026-03', registered: 7, certified: 1 }, { month: '2026-04', registered: 9, certified: 2 }],
  };
  const manual = item({ data: { kind: 'chart', chart: 'division', source: 'manual', rows: [{ label: 'Dhaka', value: 5 }] } });
  assert.deepEqual(chartRows(manual, stats, 'en'), { rows: [{ label: 'Dhaka', value: 5 }], live: false, waiting: false });
  const live = (chart: string) => item({ data: { kind: 'chart', chart, source: 'live' } });
  assert.deepEqual(chartRows(live('division'), stats, 'en').rows, [{ label: 'Dhaka', value: 60 }, { label: 'Khulna', value: 40 }, { label: 'Sylhet', value: 20 }]);
  assert.equal(chartRows(live('division'), stats, 'bn').rows[0].label, 'ঢাকা');
  assert.deepEqual(chartRows(live('gender'), stats, 'en').rows, [{ label: 'Male', value: 50 }, { label: 'Female', value: 70 }]);
  assert.deepEqual(chartRows(live('age'), stats, 'en').rows, [{ label: '10-14 Years', value: 30 }]);
  assert.deepEqual(chartRows(live('trend'), stats, 'en').rows, [{ label: 'Mar', value: 7 }, { label: 'Apr', value: 9 }]);
  assert.equal(chartRows(live('gender'), null, 'en').waiting, true);

  assert.deepEqual(kpiValue(item({ data: { source: 'manual', value: '195,083', sub: '(37.4%)' } }), null, 'en'), { value: '195,083', sub: '(37.4%)' });
  assert.equal(kpiValue(item({ data: { source: 'live', metric: 'certified' } }), stats, 'en').value, '25');
  assert.deepEqual(kpiValue(item({ data: { source: 'live', metric: 'topDivision' } }), stats, 'en'), { value: 'Dhaka', sub: '60' });
  assert.equal(kpiValue(item({ data: { source: 'live', metric: 'registered' } }), stats, 'bn').value, '১২০');
  const hl = highlightRows(item({ data: { source: 'live' } }), stats, 'en');
  assert.deepEqual([hl.top.map((r) => r.label), hl.bottom.map((r) => r.label)], [['Dhaka', 'Khulna', 'Sylhet'], ['Sylhet', 'Khulna', 'Dhaka']]);
});

test('hero: highlighted title, both languages, picture and buttons', () => {
  const d = html(<SectionView s={section('HERO', {
    anchor: 'hero', titleBn: '[তরুণ](https://tarun.example) **স্বাস্থ্য দূত** কর্মসূচি', titleEn: 'Young **Health Ambassador** Program', bodyBn: 'বাংলা', bodyEn: 'English',
    imageUrl: '/ambassadors.png', imageUrlEn: '/en.png', imageAltEn: 'Ambassadors', settings: { buttons: [{ labelBn: 'যোগ দিন', labelEn: 'Join', url: '/register', style: 'primary' }, { labelBn: 'জানুন', labelEn: 'Learn', url: '#about', style: 'outline' }] },
  })} />);
  assert.equal(d.querySelector('section.hero')!.id, 'hero');
  assert.equal(text(d.querySelector('.hero-title .en .highlight')), 'Health Ambassador');
  assert.equal(text(d.querySelector('.hero-title .bn .highlight')), 'স্বাস্থ্য দূত');
  assert.equal(d.querySelector('.hero-title .bn a')!.getAttribute('href'), 'https://tarun.example');
  assert.equal(d.querySelector('img.bn-block')!.getAttribute('src'), '/ambassadors.png');
  assert.equal(d.querySelector('img.en-block')!.getAttribute('src'), '/en.png');
  assert.deepEqual([...d.querySelectorAll('.hero-actions a')].map((a) => a.className), ['btn-primary', 'btn-outline']);
});

test('text with picture: paragraphs in both languages and a picture per language', () => {
  const d = html(<SectionView s={section('TEXT_IMAGE', {
    anchor: 'about', titleBn: 'শিরোনাম', titleEn: 'Title', imageUrl: '/images/stages-bn.png', imageUrlEn: '/images/stages-en.png', imageAltBn: 'বাংলা ছবি', imageAltEn: 'English picture',
    settings: { background: 'alt', cardTitleBn: 'ধাপ', cardTitleEn: 'Stages', noteBn: 'নোট', noteEn: 'Note', imageSide: 'left' },
    items: [item({ bodyBn: 'প্রথম', bodyEn: 'First' }), item({ bodyBn: 'দ্বিতীয়', bodyEn: 'Second' })],
  })} />);
  const style = d.createElement('style');
  style.textContent = readFileSync(new URL('../src/styles/home.css', import.meta.url), 'utf8');
  d.head.append(style);
  d.documentElement.dataset.lang = 'bn';
  assert.ok(d.querySelector('section.about-section.section--alt'));
  assert.ok(d.querySelector('.about-grid.image-left'));
  assert.equal(d.querySelectorAll('.about-bullet').length, 2);
  assert.equal(text(d.querySelector('.about-bullet p.en')), 'First');
  const bnImage = d.querySelector<HTMLImageElement>('.stages-img.bn-block')!;
  const enImage = d.querySelector<HTMLImageElement>('.stages-img.en-block')!;
  assert.equal(bnImage.getAttribute('src'), '/images/stages-bn.png');
  assert.equal(d.defaultView!.getComputedStyle(bnImage).display, 'block');
  assert.equal(d.defaultView!.getComputedStyle(enImage).display, 'none');
  d.documentElement.dataset.lang = 'en';
  assert.equal(d.defaultView!.getComputedStyle(bnImage).display, 'none');
  assert.equal(d.defaultView!.getComputedStyle(enImage).display, 'block');
  assert.equal(d.querySelector('.stages-img.en-block')!.getAttribute('alt'), 'English picture');
  assert.equal(text(d.querySelector('.age-diagram-title.en')), 'Stages');
  assert.equal(text(d.querySelector('.age-diagram-note.bn')), 'নোট');
});

test('cards: pillar, role and definition styles', () => {
  const pillars = html(<SectionView s={section('CARDS', { anchor: 'pillars', titleEn: 'Pillars', settings: { variant: 'pillar', columns: 3 }, items: [item({ icon: '📚', titleEn: 'Health Literacy', bodyEn: 'Text' }), item({ imageUrl: '/i.png', titleEn: 'With picture' })] })} />);
  assert.ok(pillars.querySelector('section.pillars-section'));
  assert.ok(pillars.querySelector('.pillars-grid.cols-3'));
  assert.equal(text(pillars.querySelector('.pillar-icon')), '📚');
  assert.equal(pillars.querySelectorAll('.pillar-icon img').length, 1);
  assert.equal(text(pillars.querySelector('.pillar-title.en')), 'Health Literacy');

  const roles = html(<SectionView s={section('CARDS', { settings: { variant: 'role', columns: 2 }, items: [item({ titleEn: 'One', accent: '#111111', accent2: '#222222' }), item({ titleEn: 'Two' })] })} />);
  assert.deepEqual([...roles.querySelectorAll('.role-num .bn')].map(text), ['০১', '০২']);
  assert.deepEqual([...roles.querySelectorAll('.role-num .en')].map(text), ['01', '02']);
  assert.match((roles.querySelector('.role-card') as HTMLElement).getAttribute('style') ?? '', /--rc-accent:\s*#111111/i);
  assert.equal(roles.querySelector('.role-cards')!.className, 'role-cards');

  const defs = html(<SectionView s={section('CARDS', { titleEn: 'Definitions', settings: { variant: 'definition', columns: 4, joinPrevious: true, background: 'alt' }, items: [item({ titleEn: 'Health', accent: '#1CABE2' })] })} />);
  assert.ok(defs.querySelector('section.is-joined.section--alt'));
  assert.equal(text(defs.querySelector('.def-cards-title .en')), 'Definitions');
  assert.match((defs.querySelector('.def-card') as HTMLElement).getAttribute('style') ?? '', /--card-accent:\s*#1CABE2/i);
});

test('steps: numbered journey, a gold final step with its badge, and the highlighted box', () => {
  const d = html(<SectionView s={section('STEPS', {
    anchor: 'steps', labelEn: 'Process', titleEn: 'Steps',
    settings: { callout: { icon: '🎯', labelBn: 'যোগ্যতা', labelEn: 'Criteria', textBn: 'বাংলা', textEn: 'Anyone aged 10–24, see [how](https://example.org).' } },
    items: [item({ icon: '📝', titleEn: 'Register', bodyEn: 'Do it', accent: '#1CABE2' }), item({ icon: '🎖️', titleEn: 'Certificate', bodyEn: 'Receive it', data: { final: true, badgeEn: 'Valid 2 years', badgeBn: '২ বছর' } })],
  })} />);
  const steps = [...d.querySelectorAll('.journey-step')];
  assert.equal(steps.length, 2);
  assert.equal(text(steps[0].querySelector('.js-num .en')), '01');
  assert.equal(text(steps[1].querySelector('.js-num .bn')), '০২');
  assert.ok(steps[0].querySelector('.js-line'));
  assert.ok(steps[1].classList.contains('journey-step--final'));
  assert.ok(steps[1].querySelector('.js-connector--none'));
  assert.ok(steps[1].querySelector('.js-bubble--final') && steps[1].querySelector('.js-card--final'));
  assert.equal(text(steps[1].querySelector('.js-validity.en')), 'Valid 2 years');
  assert.equal(text(d.querySelector('.elig-label.en')), 'Criteria');
  assert.equal(d.querySelector('.elig-text.en a')!.getAttribute('href'), 'https://example.org');
});

test('call to action, contact cards and text block', () => {
  const cta = html(<SectionView s={section('CTA', { anchor: 'join', titleEn: 'Be an Ambassador', items: [item({ icon: '🚀', titleEn: 'Register', url: '/register', data: { style: 'primary' } }), item({ icon: '🔑', titleEn: 'Login', url: '/login', data: { style: 'ghost' } })] })} />);
  assert.deepEqual([...cta.querySelectorAll('a.cta-btn')].map((a) => [a.className, a.getAttribute('href')]), [['cta-btn cta-btn-primary', '/register'], ['cta-btn cta-btn-ghost', '/login']]);

  const contacts = html(<SectionView s={section('CONTACTS', { anchor: 'helplines', titleEn: 'Helplines', bodyEn: 'Call us', items: [item({ imageUrl: '/images/hl-109.png', titleEn: 'Women support', bodyEn: 'Toll free', url: 'tel:109', data: { phone: '109' } })] })} />);
  const card = contacts.querySelector('a.helpline-card')!;
  assert.equal(card.getAttribute('href'), 'tel:109');
  assert.equal(text(card.querySelector('.helpline-call')), '📞 109');
  assert.equal(card.querySelector('.helpline-logo img')!.getAttribute('src'), '/images/hl-109.png');

  const rich = html(<SectionView s={section('RICH_TEXT', { anchor: 'news', titleEn: 'News', bodyEn: 'First.\n\nSecond [link](/x).', settings: { align: 'center', background: 'alt' } })} />);
  assert.ok(rich.querySelector('section.section--alt .rich-block.is-center'));
  assert.deepEqual([...rich.querySelectorAll('.rich-block div.en p')].map(text), ['First.', 'Second link.']);
});

test('statistics dashboard: number cards, charts and highlights from typed numbers', () => {
  const d = html(<SectionView s={section('DASHBOARD', {
    anchor: 'dashboard', labelEn: 'Dashboard', titleEn: 'Program Dashboard',
    items: [
      item({ icon: '👥', titleEn: 'Total', data: { kind: 'kpi', color: 'purple', source: 'manual', value: '195,083', sub: '' } }),
      item({ icon: '🏆', titleEn: 'Top division', data: { kind: 'kpi', color: 'amber', source: 'manual', value: 'Dhaka', sub: '54,800' } }),
      item({ titleEn: 'By division', data: { kind: 'chart', chart: 'division', source: 'manual', rows: [{ label: 'Dhaka', value: 5 }] } }),
      item({ titleEn: 'By gender', data: { kind: 'chart', chart: 'gender', source: 'manual', rows: [{ label: 'Male', value: 1 }, { label: 'Female', value: 2 }], noteEn: 'Ratio 2 : 1' } }),
      item({ titleEn: 'Highlights', data: { kind: 'highlights', source: 'manual', topTitleEn: 'Top', top: [{ label: 'Dhaka', value: 10 }], bottomTitleEn: 'Lowest', bottom: [{ label: 'Sylhet', value: 2 }] } }),
    ],
  })} />);
  assert.deepEqual([...d.querySelectorAll('.kpi-card')].map((k) => [k.className, text(k.querySelector('.kpi-value')), text(k.querySelector('.kpi-sub'))]), [['kpi-card kpi-purple', '195,083', ''], ['kpi-card kpi-amber', 'Dhaka', '54,800']]);
  assert.equal(d.querySelectorAll('.dash-grid-3 .dash-card canvas').length, 2);
  assert.equal(text(d.querySelector('.donut-center b')), '৩', 'numbers follow the page language (Bengali digits here)');
  assert.equal(text(d.querySelector('.dash-ratio .en')), 'Ratio 2 : 1');
  assert.deepEqual([...d.querySelectorAll('.dash-grid-2 .hl-row')].map(text), ['1. Dhaka১০', '1. Sylhet২']);
});

test('every class the home page uses has a rule in the original stylesheet or the additions', async () => {
  const ts = (await import('typescript')).default;
  const css = readFileSync(new URL('../src/styles/home.css', import.meta.url), 'utf8');
  const dir = new URL('../src/components/home/', import.meta.url);
  const used = new Set<string>();
  for (const f of readdirSync(dir).filter((x) => x.endsWith('.tsx'))) {
    const src = ts.createSourceFile(f, readFileSync(new URL(f, dir), 'utf8'), ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
    // Class names are the values a className can take, not the strings in its conditions.
    // Pieces of a name built at run time (section--${bg}) are checked as prefixes.
    const collect = (nd: import('typescript').Node, dynamic = false): void => {
      if (ts.isConditionalExpression(nd)) { collect(nd.whenTrue, dynamic); collect(nd.whenFalse, dynamic); return; }
      if (ts.isBinaryExpression(nd) && nd.operatorToken.kind === ts.SyntaxKind.AmpersandAmpersandToken) { collect(nd.right, dynamic); return; }
      if (ts.isTemplateSpan(nd)) { collect(nd.expression, true); collect(nd.literal, dynamic); return; }
      if (ts.isStringLiteralLike(nd) || ts.isTemplateHead(nd) || ts.isTemplateMiddle(nd) || ts.isTemplateTail(nd)) {
        nd.text.split(/\s+/).forEach((c) => c && (!dynamic || c.includes('-')) && used.add(c));
        return;
      }
      ts.forEachChild(nd, (c) => collect(c, dynamic));
    };
    const visit = (nd: import('typescript').Node) => {
      if (ts.isJsxAttribute(nd) && nd.name.getText() === 'className' && nd.initializer) collect(nd.initializer);
      // class names passed as props, e.g. <Duo className="hl-title" />
      ts.forEachChild(nd, visit);
    };
    visit(src);
  }
  const esc = (c: string) => c.replace(/[-/\\^$*+?.()|[\]{}]/g, '\\$&');
  const rule = (c: string) => new RegExp(c.endsWith('-') ? `\\.${esc(c)}[a-z0-9]` : `\\.${esc(c)}(?![\\w-])`).test(css);
  // structural hooks that already exist in the original markup without any rule
  const hooks = new Set(['about-text', 'stages-img-wrap', 'journey-step--final']);
  const missing = [...used].filter((c) => /^[a-z][\w-]*$/.test(c) && !hooks.has(c) && !rule(c));
  assert.ok(used.size > 50, `expected many class names, found ${used.size}`);
  assert.deepEqual(missing, [], `classes with no rule: ${missing.join(', ')}`);
});

test('admin: every kind of section is described, and field paths read and write cleanly', () => {
  assert.deepEqual([...SECTION_ORDER].sort(), Object.keys(SPECS).sort());
  for (const type of SECTION_ORDER) {
    const spec = SPECS[type];
    assert.ok(spec.name && spec.help && spec.icon, `${type} has a name, help text and icon`);
    for (const f of [...spec.section, ...(spec.item ?? [])]) {
      const probe = f.bi ? `${f.path}Bn` : f.path;
      assert.doesNotThrow(() => getPath({ settings: {}, data: {} }, probe), `${type}: ${f.path}`);
    }
    if (spec.itemName) assert.ok(spec.item || spec.special === 'dashboard', `${type} has item fields`);
  }
  const base = { settings: { a: 1 }, titleEn: 'x' };
  const next = setPath(base, 'settings.callout.icon', '🎯');
  assert.deepEqual(next.settings, { a: 1, callout: { icon: '🎯' } });
  assert.deepEqual(base.settings, { a: 1 }, 'the original is not changed');
  assert.equal(getPath(next, 'settings.callout.icon'), '🎯');
  assert.equal(getPath(base, 'settings.missing.deeper'), undefined);
  assert.deepEqual(newItemBody('CTA').data, { style: 'primary' });
  assert.equal(newItemBody('DASHBOARD').data.kind, 'kpi');
  assert.ok(SPECS.LOGOS.areas.includes('FOOTER') && !SPECS.HERO.areas.includes('FOOTER'));
});

// ── the page in a real DOM ──
test('home page: the mobile menu opens, the language switch works and sub-links drop down', async () => {
  const dom = new JSDOM('<body><div id="root"></div></body>', { pretendToBeVisual: true, url: 'http://localhost/' });
  Object.assign(globalThis, { window: dom.window, document: dom.window.document, HTMLElement: dom.window.HTMLElement, KeyboardEvent: dom.window.KeyboardEvent });
  Object.defineProperty(globalThis, 'localStorage', { value: dom.window.localStorage, configurable: true });
  (globalThis as any).IntersectionObserver = class { observe() {} unobserve() {} disconnect() {} };
  (globalThis as any).fetch = async () => new Response(JSON.stringify({ message: 'no' }), { status: 401, headers: { 'content-type': 'application/json' } });
  (globalThis as any).IS_REACT_ACT_ENVIRONMENT = true;
  const { act } = await import('react');
  const { createRoot } = await import('react-dom/client');
  const { Providers } = await import('../src/components/Providers');
  const { HomeView } = await import('../src/components/home/HomeView');

  const data: any = {
    site: { brandTitleBn: 'বাংলা নাম', brandTitleEn: 'English name', brandSubtitle: 'YHAP', logoUrl: '', showLanguageToggle: true, showThemeToggle: false, defaultLanguage: 'bn', loginLabelBn: 'লগইন', loginLabelEn: 'Login', metaTitleBn: '', metaTitleEn: '', metaDescriptionBn: '', metaDescriptionEn: '' },
    menu: { header: [{ id: 1, labelBn: 'হোম', labelEn: 'Home', url: '/', newTab: false, children: [] }, { id: 2, labelBn: 'পরিচিতি', labelEn: 'About', url: '#about', newTab: false, children: [{ id: 3, labelBn: 'লক্ষ্য', labelEn: 'Goals', url: '#goals', newTab: false, children: [] }] }], footer: [{ id: 9, labelBn: 'যোগাযোগ', labelEn: 'Contact', url: 'mailto:a@b.org', newTab: false, children: [] }] },
    sections: [section('RICH_TEXT', { anchor: 'about', titleEn: 'About', bodyEn: 'Hello' }), section('RICH_TEXT', { anchor: 'goals', titleEn: 'Goals', bodyEn: 'Our goals' })],
    footer: [section('LOGOS', { area: 'FOOTER', titleEn: 'Supported by', settings: { style: 'dark' }, items: [item({ imageUrl: '/logos/a.png', imageAlt: 'A' })] })],
  };
  const root = createRoot(document.getElementById('root')!);
  await act(async () => root.render(<Providers><HomeView data={data} /></Providers>));
  const q = (s: string) => document.querySelector(s) as HTMLElement | null;
  const click = (el: Element | null) => act(async () => { el!.dispatchEvent(new dom.window.MouseEvent('click', { bubbles: true, cancelable: true })); });
  let scrolledTo = '';
  document.getElementById('about')!.scrollIntoView = () => { scrolledTo = 'about'; };
  document.getElementById('goals')!.scrollIntoView = () => { scrolledTo = 'goals'; };

  assert.equal(document.querySelectorAll('.nav-links > .nav-item').length, 2);
  assert.equal(text(q('.logo-yhap-title.en')), 'English name');
  assert.equal(document.querySelectorAll('.theme-btn').length, 0, 'the theme switch was turned off');
  assert.equal(document.querySelectorAll('.footer-partners .partner-logo').length, 1);
  assert.equal(text(q('.footer-links a')), 'যোগাযোগContact');

  assert.ok(!q('.sidebar')!.classList.contains('open'));
  await click(q('.hamburger'));
  assert.ok(q('.sidebar')!.classList.contains('open'), 'the mobile menu opens');
  assert.equal(document.body.style.overflow, 'hidden');
  const aboutLink = [...document.querySelectorAll('.sidebar-nav-link')].find((a) => text(a).includes('About'))!;
  await click(aboutLink);
  assert.ok(q('.sidebar-sub')!.classList.contains('open'), 'a link with sub-links expands instead of leaving');
  assert.equal(aboutLink.getAttribute('aria-expanded'), 'true');
  const aboutSectionLink = q('.sidebar-sub a')!;
  await click(aboutSectionLink);
  assert.ok(!q('.sidebar')!.classList.contains('open'), 'the section link closes the menu');
  assert.equal(document.body.style.overflow, '', 'the section link releases the page scroll lock');
  await act(async () => new Promise<void>((resolve) => dom.window.requestAnimationFrame(() => resolve())));
  assert.equal(scrolledTo, 'about', 'the parent section link scrolls to its own section');
  assert.equal(dom.window.location.hash, '#about');

  await click(q('.hamburger'));
  await click([...document.querySelectorAll('.sidebar-nav-link')].find((a) => text(a).includes('About'))!);
  await click(q('.sidebar-sub a:nth-child(2)'));
  await act(async () => new Promise<void>((resolve) => dom.window.requestAnimationFrame(() => resolve())));
  assert.equal(scrolledTo, 'goals', 'the child section link scrolls to its section');
  assert.equal(dom.window.location.hash, '#goals');
  await click(q('.sidebar-close'));
  assert.ok(!q('.sidebar')!.classList.contains('open'));

  await click([...document.querySelectorAll('.lang-btn')].find((b) => text(b) === 'EN') ?? null);
  assert.equal(document.documentElement.dataset.lang, 'en');
  assert.ok([...document.querySelectorAll('.lang-btn')].find((b) => text(b) === 'EN')!.classList.contains('active'));
  assert.equal(text(q('.cta-login .en')), 'Login');
  assert.equal(q('.cta-login')!.getAttribute('href'), '/login');
  await act(async () => root.unmount());
});

// ── draft and preview ──
test('publish bar: says whether visitors see the latest edits, and publishes or discards through the API', async () => {
  const { PublishBar } = await import('../src/components/admin/PublishBar');
  const clean = html(<PublishBar status={{ hasChanges: false, publishedAt: '2026-11-26T08:00:00Z', publishedBy: 'Rozen' }} onChanged={() => {}} />);
  assert.match(text(clean.querySelector('.hm-publish b')), /The live site is up to date|সাইট হালনাগাদ আছে/);
  assert.ok(!clean.querySelector('.hm-publish.is-dirty'));
  assert.ok((clean.querySelector('.hm-publish button') as HTMLButtonElement).disabled, 'nothing to publish');
  assert.equal(clean.querySelector('.hm-publish a')!.getAttribute('href'), '/?preview=1');
  assert.match(text(clean.querySelector('.hm-publish small')), /Rozen|রোজেন/);

  const dirty = html(<PublishBar status={{ hasChanges: true, publishedAt: null, publishedBy: null }} onChanged={() => {}} />);
  assert.ok(dirty.querySelector('.hm-publish.is-dirty'));
  assert.deepEqual([...dirty.querySelectorAll('.hm-publish button')].map((b) => (b as HTMLButtonElement).disabled), [false, false], 'Discard and Publish are both available');

  // in a real DOM: the buttons call the API, then ask the page to reload
  const dom = new JSDOM('<body><div id="root"></div></body>', { pretendToBeVisual: true, url: 'http://localhost/' });
  Object.assign(globalThis, { window: dom.window, document: dom.window.document, HTMLElement: dom.window.HTMLElement });
  (globalThis as any).IS_REACT_ACT_ENVIRONMENT = true;
  const calls: string[] = [];
  (globalThis as any).fetch = async (url: string, init?: { method?: string }) => { calls.push(`${init?.method ?? 'GET'} ${url}`); return new Response(JSON.stringify({ hasChanges: false }), { status: 200, headers: { 'content-type': 'application/json' } }); };
  (dom.window as any).confirm = () => true;
  const { act } = await import('react');
  const { createRoot } = await import('react-dom/client');
  let changed = 0;
  const root = createRoot(document.getElementById('root')!);
  await act(async () => root.render(<PublishBar status={{ hasChanges: true, publishedAt: null, publishedBy: null }} onChanged={() => { changed++; }} />));
  const buttons = [...document.querySelectorAll('button')];
  await act(async () => { buttons.find((b) => /Publish|প্রকাশ করুন/.test(text(b)))!.dispatchEvent(new dom.window.MouseEvent('click', { bubbles: true })); });
  await act(async () => { buttons.find((b) => /Discard|বাতিল/.test(text(b)))!.dispatchEvent(new dom.window.MouseEvent('click', { bubbles: true })); });
  assert.deepEqual(calls.map((c) => c.replace(/^(\w+) .*\/api\/v1/, '$1 ')), ['POST /admin/home/publish', 'POST /admin/home/discard']);
  assert.equal(changed, 2, 'the editor reloads after each action');
  await act(async () => root.unmount());
});

test('preview bar: tells everyone it is a draft and links back; publishing needs the permission', async () => {
  const { Providers } = await import('../src/components/Providers');
  const { PreviewBanner } = await import('../src/components/home/PreviewBanner');
  const d = html(<Providers><PreviewBanner /></Providers>);
  assert.match(text(d.querySelector('.preview-bar')), /unpublished draft|অপ্রকাশিত খসড়া/);
  assert.deepEqual([...d.querySelectorAll('.preview-bar a')].map((a) => a.getAttribute('href')), ['/admin/home', '/']);
  assert.equal(d.querySelectorAll('.preview-bar button').length, 0, 'no Publish button without the permission');
});
