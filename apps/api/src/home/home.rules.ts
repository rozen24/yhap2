import { apiError } from '../common/errors';

/** What admins can add to the home page. */
export const SECTION_TYPES = ['HERO', 'TEXT_IMAGE', 'CARDS', 'STEPS', 'CTA', 'DASHBOARD', 'CONTACTS', 'LOGOS', 'RICH_TEXT'] as const;
export type SectionTypeName = (typeof SECTION_TYPES)[number];
export const AREAS = ['BODY', 'FOOTER'] as const;
export const LOCATIONS = ['HEADER', 'FOOTER'] as const;

const LINK_RE = /^(https?:\/\/\S+|mailto:\S+|tel:[+\d][\d\s()-]*|#[\w-]*|\/(?!\/)\S*)$/;
const IMAGE_RE = /^(https?:\/\/\S+|\/(?!\/)\S+)$/;
const COLOR_RE = /^#[0-9a-fA-F]{3,8}$/;
export const ANCHOR_RE = /^[a-z0-9][a-z0-9-]{0,39}$/;

/** undefined = not sent (leave alone), null = cleared, string = new value. */
export type Maybe<T> = T | null | undefined;

export function str(v: unknown, max: number, field: string): Maybe<string> {
  if (v === undefined) return undefined;
  if (v === null) return null;
  if (typeof v !== 'string') throw apiError(400, 'INVALID_FIELD', `${field} must be text`);
  const t = v.trim();
  if (t.length > max) throw apiError(400, 'TOO_LONG', `${field} is too long (at most ${max} characters)`);
  return t === '' ? null : t;
}
export function link(v: unknown, field: string): Maybe<string> {
  const s = str(v, 500, field);
  if (s && !LINK_RE.test(s)) throw apiError(400, 'INVALID_LINK', `${field} must start with https://, /, #, mailto: or tel:`);
  return s;
}
export function image(v: unknown, field: string): Maybe<string> {
  const s = str(v, 500, field);
  if (s && !IMAGE_RE.test(s)) throw apiError(400, 'INVALID_IMAGE', `${field} must be an uploaded image or a link starting with / or https://`);
  return s;
}
export function color(v: unknown, field: string): Maybe<string> {
  const s = str(v, 9, field);
  if (s && !COLOR_RE.test(s)) throw apiError(400, 'INVALID_COLOR', `${field} must be a colour such as #1CABE2`);
  return s;
}
export function flag(v: unknown, field: string): boolean | undefined {
  if (v === undefined) return undefined;
  if (typeof v !== 'boolean') throw apiError(400, 'INVALID_FIELD', `${field} must be true or false`);
  return v;
}
export function whole(v: unknown, field: string, min = 0, max = 100000): number | undefined {
  if (v === undefined) return undefined;
  const n = Number(v);
  if (!Number.isInteger(n) || n < min || n > max) throw apiError(400, 'INVALID_FIELD', `${field} must be a whole number`);
  return n;
}
export function anchor(v: unknown): Maybe<string> {
  const s = str(v, 40, 'anchor');
  if (s && !ANCHOR_RE.test(s)) throw apiError(400, 'INVALID_ANCHOR', 'The anchor can use lowercase letters, numbers and dashes only (for example: about-us)');
  return s;
}
export function oneOf<T extends string>(v: unknown, allowed: readonly T[], field: string): T | undefined {
  if (v === undefined) return undefined;
  if (!(allowed as readonly string[]).includes(v as string)) throw apiError(400, 'INVALID_FIELD', `${field} must be one of: ${allowed.join(', ')}`);
  return v as T;
}

const isObj = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);
const pick = <T extends string>(v: unknown, allowed: readonly T[], fallback: T): T => ((allowed as readonly string[]).includes(v as string) ? (v as T) : fallback);
const text = (v: unknown, max: number, field: string) => str(v, max, field) ?? '';

function buttons(v: unknown) {
  if (!Array.isArray(v)) return [];
  return v.slice(0, 3).map((b, i) => {
    const o = isObj(b) ? b : {};
    return {
      labelBn: text(o.labelBn, 60, `Button ${i + 1} label`), labelEn: text(o.labelEn, 60, `Button ${i + 1} label`),
      url: link(o.url, `Button ${i + 1} link`) ?? '#', style: pick(o.style, ['primary', 'outline'] as const, 'primary'),
    };
  }).filter((b) => b.labelBn || b.labelEn);
}

/** Options that belong to a section as a whole. Unknown keys are dropped. */
export function cleanSettings(type: SectionTypeName, raw: unknown): Record<string, unknown> {
  const s = isObj(raw) ? raw : {};
  const out: Record<string, unknown> = { background: pick(s.background, ['plain', 'alt'] as const, 'plain') };
  switch (type) {
    case 'HERO':
      out.buttons = buttons(s.buttons);
      break;
    case 'TEXT_IMAGE':
      Object.assign(out, {
        cardTitleBn: text(s.cardTitleBn, 120, 'Picture title'), cardTitleEn: text(s.cardTitleEn, 120, 'Picture title'),
        noteBn: text(s.noteBn, 200, 'Picture note'), noteEn: text(s.noteEn, 200, 'Picture note'), imageSide: pick(s.imageSide, ['right', 'left'] as const, 'right'),
      });
      break;
    case 'CARDS':
      Object.assign(out, { variant: pick(s.variant, ['definition', 'pillar', 'role'] as const, 'pillar'), columns: Number(pick(String(s.columns), ['2', '3', '4'] as const, '3')), joinPrevious: s.joinPrevious === true });
      break;
    case 'STEPS': {
      const c = isObj(s.callout) ? s.callout : null;
      out.callout = c ? {
        icon: text(c.icon, 16, 'Callout icon'), labelBn: text(c.labelBn, 80, 'Callout label'), labelEn: text(c.labelEn, 80, 'Callout label'),
        textBn: text(c.textBn, 400, 'Callout text'), textEn: text(c.textEn, 400, 'Callout text'),
      } : null;
      break;
    }
    case 'LOGOS':
      out.style = pick(s.style, ['dark', 'light'] as const, 'dark');
      break;
    case 'RICH_TEXT':
      out.align = pick(s.align, ['left', 'center'] as const, 'left');
      break;
    default:
      break;
  }
  return out;
}

const KPI_COLORS = ['blue', 'green', 'pink', 'purple', 'amber'] as const;
const LIVE_METRICS = ['registered', 'verified', 'started', 'completed', 'passed', 'certified', 'male', 'female', 'topDivision'] as const;
const CHARTS = ['division', 'gender', 'age', 'trend'] as const;

function rows(v: unknown, max: number) {
  if (!Array.isArray(v)) return [];
  return v.slice(0, max).map((r) => {
    const o = isObj(r) ? r : {};
    const n = Number(o.value);
    return { label: text(o.label, 60, 'Row label'), value: Number.isFinite(n) ? n : 0 };
  }).filter((r) => r.label);
}

/** Extras on an item, by the type of section it sits in. */
export function cleanData(type: SectionTypeName, raw: unknown): Record<string, unknown> {
  const d = isObj(raw) ? raw : {};
  switch (type) {
    case 'STEPS':
      return { final: d.final === true, badgeBn: text(d.badgeBn, 60, 'Badge'), badgeEn: text(d.badgeEn, 60, 'Badge') };
    case 'CTA':
      return { style: pick(d.style, ['primary', 'ghost'] as const, 'primary') };
    case 'CONTACTS':
      return { phone: text(d.phone, 30, 'Phone').replace(/[^\d+]/g, '') };
    case 'DASHBOARD': {
      const kind = pick(d.kind, ['kpi', 'chart', 'highlights'] as const, 'kpi');
      const source = pick(d.source, ['manual', 'live'] as const, 'manual');
      if (kind === 'kpi') return { kind, source, color: pick(d.color, KPI_COLORS, 'blue'), metric: pick(d.metric, LIVE_METRICS, 'registered'), value: text(d.value, 40, 'Value'), sub: text(d.sub, 40, 'Small text') };
      if (kind === 'chart') {
        return {
          kind, source, chart: pick(d.chart, CHARTS, 'division'), rows: rows(d.rows, 40),
          xTitle: text(d.xTitle, 60, 'Horizontal axis'), yTitle: text(d.yTitle, 60, 'Vertical axis'), noteBn: text(d.noteBn, 120, 'Note'), noteEn: text(d.noteEn, 120, 'Note'),
        };
      }
      return {
        kind, source, top: rows(d.top, 10), bottom: rows(d.bottom, 10),
        topTitleBn: text(d.topTitleBn, 80, 'Title'), topTitleEn: text(d.topTitleEn, 80, 'Title'), bottomTitleBn: text(d.bottomTitleBn, 80, 'Title'), bottomTitleEn: text(d.bottomTitleEn, 80, 'Title'),
      };
    }
    default:
      return {};
  }
}

export interface SiteSettings {
  brandTitleBn: string; brandTitleEn: string; brandSubtitle: string; logoUrl: string;
  showLanguageToggle: boolean; showThemeToggle: boolean; defaultLanguage: 'bn' | 'en';
  loginLabelBn: string; loginLabelEn: string;
  metaTitleBn: string; metaTitleEn: string; metaDescriptionBn: string; metaDescriptionEn: string;
}

export const SITE_DEFAULTS: SiteSettings = {
  brandTitleBn: 'তরুণ স্বাস্থ্য দূত কর্মসূচি', brandTitleEn: 'Young Health Ambassador Program', brandSubtitle: 'YHAP · Bangladesh', logoUrl: '',
  showLanguageToggle: true, showThemeToggle: true, defaultLanguage: 'bn', loginLabelBn: 'লগইন', loginLabelEn: 'Login',
  metaTitleBn: 'YHAP – যুব স্বাস্থ্য দূত কর্মসূচি', metaTitleEn: 'YHAP – Young Health Ambassador Program', metaDescriptionBn: '', metaDescriptionEn: '',
};

/** Header settings: merges what was sent over what is stored, checking every field. */
export function cleanSite(raw: unknown, current: SiteSettings): SiteSettings {
  const b = isObj(raw) ? raw : {};
  const s = <K extends keyof SiteSettings>(key: K, max: number) => {
    const v = str(b[key], max, key);
    return v === undefined ? current[key] : (v ?? '');
  };
  const lang = oneOf(b.defaultLanguage, ['bn', 'en'] as const, 'defaultLanguage');
  const logo = image(b.logoUrl, 'logoUrl');
  return {
    brandTitleBn: s('brandTitleBn', 120) as string, brandTitleEn: s('brandTitleEn', 120) as string, brandSubtitle: s('brandSubtitle', 80) as string,
    logoUrl: logo === undefined ? current.logoUrl : (logo ?? ''),
    showLanguageToggle: flag(b.showLanguageToggle, 'showLanguageToggle') ?? current.showLanguageToggle,
    showThemeToggle: flag(b.showThemeToggle, 'showThemeToggle') ?? current.showThemeToggle,
    defaultLanguage: lang ?? current.defaultLanguage,
    loginLabelBn: s('loginLabelBn', 40) as string, loginLabelEn: s('loginLabelEn', 40) as string,
    metaTitleBn: s('metaTitleBn', 200) as string, metaTitleEn: s('metaTitleEn', 200) as string,
    metaDescriptionBn: s('metaDescriptionBn', 300) as string, metaDescriptionEn: s('metaDescriptionEn', 300) as string,
  };
}
