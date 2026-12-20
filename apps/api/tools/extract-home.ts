// Reads the original home page (legacy/index.html) and writes the structured content the admin panel starts with:
//   src/home/home-defaults.json   menu, header settings, sections, items and footer blocks
//   tools/home-assets.txt         the image files the page expects in apps/web/public
//   npm run home:extract
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { JSDOM } from 'jsdom';

const source = process.argv[2] ?? join(__dirname, '..', '..', '..', 'legacy', 'index.html');
const doc = new JSDOM(readFileSync(source, 'utf8')).window.document;
const assets = new Set<string>();

const clean = (s: string | null | undefined) => (s ?? '').replace(/\s+/g, ' ').trim();
const img = (p: string | null | undefined) => {
  if (!p) return undefined;
  const url = /^(https?:|\/)/.test(p) ? p : '/' + p.replace(/^\.\//, '');
  if (url.startsWith('/')) assets.add(url);
  return url;
};

/** Text with the little markup the admin panel understands: **highlight** and [link](url). */
function markup(el: Element | null | undefined): string {
  if (!el) return '';
  const walk = (n: Node): string => {
    if (n.nodeType === 3) return n.textContent ?? '';
    if (n.nodeType !== 1) return '';
    const e = n as Element;
    const inner = [...e.childNodes].map(walk).join('');
    if (e.tagName === 'A') return `[${clean(inner)}](${e.getAttribute('href')})`;
    if (e.classList.contains('highlight')) return `**${clean(inner)}**`;
    return inner;
  };
  return clean([...el.childNodes].map(walk).join(''));
}
/** Elements like <p class="x bn"> and <p class="x en"> inside root. */
const pair = (root: ParentNode, sel: string) => ({ bn: markup(root.querySelector(`${sel}.bn`)), en: markup(root.querySelector(`${sel}.en`)) });
/** A heading that holds <span class="bn"> and <span class="en">. */
const spans = (el: Element | null) => ({ bn: markup(el?.querySelector(':scope > .bn')), en: markup(el?.querySelector(':scope > .en')) });
const colour = (style: string | null, name: string) => style?.match(new RegExp(`--${name}:\\s*(#[0-9a-fA-F]{3,8})`))?.[1];
const q = <T extends Element = Element>(root: ParentNode, sel: string) => root.querySelector<T>(sel);
const all = (root: ParentNode, sel: string) => [...root.querySelectorAll(sel)];
const strip = (s: string) => s.replace(/^[•\s]+/, '');

type Item = Record<string, unknown>;
type Section = Record<string, unknown> & { items: Item[] };
const sections: Section[] = [];

// ── header and menu ──
const nav = q(doc, '.navbar')!;
const brand = { bn: clean(q(nav, '.logo-yhap-title.bn')?.textContent), en: clean(q(nav, '.logo-yhap-title.en')?.textContent), sub: clean(q(nav, '.logo-yhap-sub')?.textContent) };
const menuHeader = all(nav, '.nav-links > .nav-item > a.nav-link').map((a) => {
  const href = a.getAttribute('href') ?? '#';
  return { labelBn: clean(q(a, '.bn')?.textContent), labelEn: clean(q(a, '.en')?.textContent), url: href === 'index.html' ? '/' : href, children: [] };
});
const login = q(nav, '.cta-login')!;
const site = {
  brandTitleBn: brand.bn, brandTitleEn: brand.en, brandSubtitle: brand.sub, logoUrl: '',
  showLanguageToggle: true, showThemeToggle: true, defaultLanguage: 'bn',
  loginLabelBn: clean(q(login, '.bn')?.textContent), loginLabelEn: clean(q(login, '.en')?.textContent),
  metaTitleBn: 'YHAP – যুব স্বাস্থ্য দূত কর্মসূচি', metaTitleEn: 'YHAP – Young Health Ambassador Program',
  metaDescriptionBn: 'স্বাস্থ্য ও পরিবার কল্যাণ মন্ত্রণালয় ও ইউনিসেফের যৌথ উদ্যোগ: তরুণ স্বাস্থ্য দূত কর্মসূচি।',
  metaDescriptionEn: 'A joint initiative of the Ministry of Health and Family Welfare and UNICEF: the Young Health Ambassador Program.',
};

// ── hero ──
{
  const s = q(doc, '#hero')!;
  const t = pair(s, '.hero-title > span');
  const d = pair(s, '.hero-desc > span');
  const image = q<HTMLImageElement>(s, '.hero-photo img');
  sections.push({ area: 'BODY', type: 'HERO', anchor: 'hero', titleBn: t.bn, titleEn: t.en, bodyBn: d.bn, bodyEn: d.en, imageUrl: img(image?.getAttribute('src')), imageAltEn: image?.getAttribute('alt') ?? '', imageAltBn: image?.getAttribute('alt') ?? '', settings: { buttons: [] }, items: [] });
}

// ── about: text + picture, then the definition cards ──
{
  const s = q(doc, '#about')!;
  const title = spans(q(s, '.about-text .section-title'));
  const cardTitle = pair(s, '.age-diagram-title');
  const note = pair(s, '.age-diagram-note');
  const bn = q<HTMLImageElement>(s, '.stages-img.bn-block');
  const en = q<HTMLImageElement>(s, '.stages-img.en-block');
  sections.push({
    area: 'BODY', type: 'TEXT_IMAGE', anchor: 'about', titleBn: title.bn, titleEn: title.en,
    imageUrl: img(bn?.getAttribute('src')), imageUrlEn: img(en?.getAttribute('src')), imageAltBn: bn?.getAttribute('alt') ?? '', imageAltEn: en?.getAttribute('alt') ?? '',
    settings: { background: 'alt', cardTitleBn: cardTitle.bn, cardTitleEn: cardTitle.en, noteBn: note.bn, noteEn: note.en },
    items: all(s, '.about-bullet').map((b) => ({ bodyBn: strip(markup(q(b, 'p.bn'))), bodyEn: strip(markup(q(b, 'p.en'))) })),
  });
  const ct = spans(q(s, '.def-cards-title'));
  sections.push({
    area: 'BODY', type: 'CARDS', titleBn: ct.bn, titleEn: ct.en, settings: { variant: 'definition', background: 'alt', columns: 4, joinPrevious: true },
    items: all(s, '.def-card').map((c) => {
      const t = pair(c, '.def-card-title'); const b = pair(c, '.def-card-body');
      return { titleBn: t.bn, titleEn: t.en, bodyBn: b.bn, bodyEn: b.en, accent: colour(c.getAttribute('style'), 'card-accent') };
    }),
  });
}

// ── core pillars ──
{
  const s = q(doc, '#pillars')!;
  const title = spans(q(s, '.section-title'));
  sections.push({
    area: 'BODY', type: 'CARDS', anchor: 'pillars', titleBn: title.bn, titleEn: title.en, settings: { variant: 'pillar', background: 'plain', columns: 3 },
    items: all(s, '.pillar-card').map((c) => {
      const t = pair(c, '.pillar-title'); const b = pair(c, '.pillar-desc');
      return { icon: clean(q(c, '.pillar-icon')?.textContent), titleBn: t.bn, titleEn: t.en, bodyBn: b.bn, bodyEn: b.en };
    }),
  });
}

// ── role and responsibilities ──
{
  const s = q(doc, '#role-details')!;
  const title = spans(q(s, '.section-title'));
  sections.push({
    area: 'BODY', type: 'CARDS', anchor: 'role-details', titleBn: title.bn, titleEn: title.en, settings: { variant: 'role', background: 'alt', columns: 2 },
    items: all(s, '.role-card').map((c) => {
      const t = pair(c, '.role-card-title'); const b = pair(c, '.role-card-desc');
      const st = c.getAttribute('style');
      return { icon: clean(q(c, '.role-header-icon')?.textContent), titleBn: t.bn, titleEn: t.en, bodyBn: b.bn, bodyEn: b.en, accent: colour(st, 'rc-accent'), accent2: colour(st, 'rc-accent2') };
    }),
  });
}

// ── qualifications and steps ──
{
  const s = q(doc, '#steps')!;
  const label = pair(s, '.steps-header .section-label');
  const title = spans(q(s, '.section-title'));
  const box = q(s, '.steps-eligibility')!;
  const elLabel = pair(box, '.elig-label'); const elText = pair(box, '.elig-text');
  sections.push({
    area: 'BODY', type: 'STEPS', anchor: 'steps', labelBn: label.bn, labelEn: label.en, titleBn: title.bn, titleEn: title.en,
    settings: { background: 'plain', callout: { icon: clean(q(box, '.elig-icon')?.textContent), labelBn: elLabel.bn, labelEn: elLabel.en, textBn: elText.bn, textEn: elText.en } },
    items: all(s, '.journey-step').map((st) => {
      const t = pair(st, '.js-title');
      const descOf = (lang: 'bn' | 'en') => { const d = q(st, `.js-desc.${lang}`)?.cloneNode(true) as Element | undefined; d?.querySelectorAll('.js-validity').forEach((x) => x.remove()); return markup(d); };
      const final = st.classList.contains('journey-step--final');
      return {
        icon: clean(q(st, '.js-icon')?.textContent), titleBn: t.bn, titleEn: t.en, bodyBn: descOf('bn'), bodyEn: descOf('en'), accent: colour(st.getAttribute('style'), 'step-color'),
        data: final ? { final: true, badgeBn: clean(q(st, '.js-validity.bn')?.textContent), badgeEn: clean(q(st, '.js-validity.en')?.textContent) } : {},
      };
    }),
  });
}

// ── call to action ──
{
  const s = q(doc, '#join')!;
  const title = spans(q(s, '.cta-heading'));
  const targets = ['/register', '/login'];
  sections.push({
    area: 'BODY', type: 'CTA', anchor: 'join', titleBn: title.bn, titleEn: title.en, settings: {},
    items: all(s, '.cta-btn').map((b, i) => ({
      icon: clean([...b.childNodes].find((n) => n.nodeType === 3 && clean(n.textContent))?.textContent), titleBn: clean(q(b, '.bn')?.textContent), titleEn: clean(q(b, '.en')?.textContent),
      url: targets[i] ?? '#', data: { style: b.classList.contains('cta-btn-ghost') ? 'ghost' : 'primary' },
    })),
  });
}

// ── dashboard (numbers are typed in; the admin can switch any of them to live LMS data) ──
{
  const s = q(doc, '#dashboard')!;
  const label = pair(s, '.dash-header .section-label');
  const title = spans(q(s, '.dash-title'));
  const items: Item[] = all(s, '.kpi-card').map((k) => {
    const l = pair(k, '.kpi-label');
    const color = ['blue', 'green', 'pink', 'purple', 'amber'].find((c) => k.classList.contains(`kpi-${c}`)) ?? 'blue';
    return { icon: clean(q(k, '.kpi-icon')?.textContent), titleBn: l.bn, titleEn: l.en, data: { kind: 'kpi', color, source: 'manual', value: clean(q(k, '.kpi-value')?.textContent), sub: clean(q(k, '.kpi-sub')?.textContent) } };
  });
  const cards = all(s, '.dash-card');
  const chartTitle = (i: number) => pair(cards[i], '.dash-card-title');
  const rows = (labels: string[], values: number[]) => labels.map((label, i) => ({ label, value: values[i] }));
  const must = (n: number) => { if (!doc.documentElement.outerHTML.includes(String(n))) throw new Error(`number ${n} not found in the page`); };
  const division = rows(['Dhaka', 'Khulna', 'Barisal', 'Rangpur', 'Rajshahi', 'Chittagong', 'Sylhet', 'Mymensingh'], [54800, 42706, 25938, 22573, 16290, 12678, 11425, 8673]);
  const gender = rows(['Male', 'Female'], [1538865, 2579173]);
  const age = rows(['10–14 Years', '15–19 Years', '20–24 Years'], [20477, 16389, 12438]);
  const trend = rows(['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'], [2738, 6729, 1028, 17289, 12736, 1058, 889, 9092, 13765, 12000, 12233, 1820]);
  [division, gender, age, trend].flat().forEach((r) => must(r.value));
  const ratio = pair(s, '.dash-ratio span');
  items.push(
    { titleBn: chartTitle(0).bn, titleEn: chartTitle(0).en, data: { kind: 'chart', chart: 'division', source: 'manual', rows: division, yTitle: 'Number of Young Health Ambassadors' } },
    { titleBn: chartTitle(1).bn, titleEn: chartTitle(1).en, data: { kind: 'chart', chart: 'gender', source: 'manual', rows: gender, noteBn: ratio.bn, noteEn: ratio.en } },
    { titleBn: chartTitle(2).bn, titleEn: chartTitle(2).en, data: { kind: 'chart', chart: 'age', source: 'manual', rows: age } },
    { titleBn: chartTitle(3).bn, titleEn: chartTitle(3).en, data: { kind: 'chart', chart: 'trend', source: 'manual', rows: trend, xTitle: 'Month', yTitle: 'Number Enrolled / Engaged' } },
  );
  const hl = all(s, '.hl-card');
  const list = (c: Element) => all(c, '.hl-row').map((r) => ({ label: clean(q(r, 'span')?.textContent).replace(/^\d+\.\s*/, ''), value: Number(clean(q(r, 'b')?.textContent).replace(/,/g, '')) }));
  const hlTitle = pair(cards[4], '.dash-card-title');
  items.push({
    titleBn: hlTitle.bn, titleEn: hlTitle.en,
    data: {
      kind: 'highlights', source: 'manual',
      topTitleBn: pair(hl[0], '.hl-title').bn, topTitleEn: pair(hl[0], '.hl-title').en, top: list(hl[0]),
      bottomTitleBn: pair(hl[1], '.hl-title').bn, bottomTitleEn: pair(hl[1], '.hl-title').en, bottom: list(hl[1]),
    },
  });
  sections.push({ area: 'BODY', type: 'DASHBOARD', anchor: 'dashboard', labelBn: label.bn, labelEn: label.en, titleBn: title.bn, titleEn: title.en, settings: { background: 'plain' }, items });
}

// ── helplines ──
{
  const s = q(doc, '#helplines')!;
  const label = pair(s, '.section-label'); const title = spans(q(s, '.section-title')); const desc = spans(q(s, '.section-desc'));
  sections.push({
    area: 'BODY', type: 'CONTACTS', anchor: 'helplines', labelBn: label.bn, labelEn: label.en, titleBn: title.bn, titleEn: title.en, bodyBn: desc.bn, bodyEn: desc.en, settings: { background: 'plain' },
    items: all(s, '.helpline-card').map((c) => {
      const name = spans(q(c, '.helpline-name')); const d = spans(q(c, '.helpline-desc'));
      const logo = q<HTMLImageElement>(c, '.helpline-logo img');
      const phone = clean(q(c, '.helpline-call')?.textContent).replace(/[^\d+]/g, '');
      return { imageUrl: img(logo?.getAttribute('src')), imageAlt: logo?.getAttribute('alt') ?? '', titleBn: name.bn, titleEn: name.en, bodyBn: d.bn, bodyEn: d.en, url: `tel:${phone}`, data: { phone } };
    }),
  });
}

// ── footers: two logo rows ──
{
  const [dark, light] = all(doc, 'footer');
  const t = pair(dark, '.footer-partner-title > span');
  const logos = (f: Element) => all(f, '.partner-logo img').map((i) => ({ imageUrl: img(i.getAttribute('src')), imageAlt: i.getAttribute('alt') ?? '' }));
  sections.push({ area: 'FOOTER', type: 'LOGOS', titleBn: t.bn, titleEn: t.en, settings: { style: 'dark' }, items: logos(dark) });
  sections.push({ area: 'FOOTER', type: 'LOGOS', settings: { style: 'light' }, items: logos(light) });
}

const out = { site, menu: { header: menuHeader, footer: [] }, sections };
writeFileSync(join(__dirname, '..', 'src', 'home', 'home-defaults.json'), JSON.stringify(out, null, 2) + '\n');
writeFileSync(join(__dirname, 'home-assets.txt'), [...assets].sort().join('\n') + '\n');
console.log(`menu items: ${menuHeader.length}; sections: ${sections.length}; items: ${sections.reduce((n, s) => n + s.items.length, 0)}; images the page expects: ${assets.size}`);
for (const s of sections) console.log(`  ${String(s.area).padEnd(6)} ${String(s.type).padEnd(10)} ${String(s.anchor ?? '-').padEnd(13)} ${String(s.titleEn ?? s.labelEn ?? '').slice(0, 52).padEnd(52)} ${s.items.length} items`);
