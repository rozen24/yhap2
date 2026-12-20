/* eslint-disable @typescript-eslint/no-explicit-any */
import type { HomeItem } from '@/lib/home';

export interface PublicStats {
  totals: { registered: number | null; verified: number | null; started: number | null; completed: number | null; passed: number | null; certified: number | null };
  byDivision: Array<{ id: number; nameBn: string; nameEn: string; registered: number | null; certified: number | null }>;
  bySex: Array<{ key: string; registered: number | null }>;
  byAgeGroup: Array<{ key: string; registered: number | null }>;
  trend: Array<{ month: string; registered: number | null; certified: number | null }>;
}
export interface Row { label: string; value: number }
type Lang = 'bn' | 'en';

const SEX: Record<string, [string, string]> = { MALE: ['পুরুষ', 'Male'], FEMALE: ['নারী', 'Female'], OTHER: ['অন্যান্য', 'Other'] };
const MONTHS_EN = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const MONTHS_BN = ['জানু', 'ফেব্রু', 'মার্চ', 'এপ্রিল', 'মে', 'জুন', 'জুলাই', 'আগস্ট', 'সেপ্টে', 'অক্টো', 'নভে', 'ডিসে'];
const bnDigits = (s: string) => s.replace(/\d/g, (d) => '০১২৩৪৫৬৭৮৯'[Number(d)]);

/** Numbers hidden for privacy (very small groups) arrive as null and are left out. */
const keep = (rows: Array<{ label: string; value: number | null }>): Row[] => rows.filter((r): r is Row => r.value !== null);

/** Rows for a chart: what the admin typed, or counted live from the LMS. */
export function chartRows(item: HomeItem, stats: PublicStats | null, lang: Lang): { rows: Row[]; live: boolean; waiting: boolean } {
  const d = item.data;
  const manual: Row[] = Array.isArray(d.rows) ? d.rows : [];
  if (d.source !== 'live') return { rows: manual, live: false, waiting: false };
  if (!stats) return { rows: [], live: true, waiting: true };
  let rows: Row[] = [];
  switch (d.chart) {
    case 'division':
      rows = keep(stats.byDivision.map((x) => ({ label: lang === 'bn' ? x.nameBn : x.nameEn, value: x.registered }))).sort((a, b) => b.value - a.value);
      break;
    case 'gender':
      rows = keep(stats.bySex.filter((x) => SEX[x.key]).map((x) => ({ label: SEX[x.key][lang === 'bn' ? 0 : 1], value: x.registered })));
      break;
    case 'age':
      rows = keep(stats.byAgeGroup.filter((x) => x.key !== 'unknown').map((x) => ({ label: lang === 'bn' ? bnDigits(`${x.key} বছর`) : `${x.key} Years`, value: x.registered })));
      break;
    case 'trend':
      rows = keep(stats.trend.map((x) => {
        const mi = Number(x.month.slice(5, 7)) - 1;
        return { label: lang === 'bn' ? MONTHS_BN[mi] : MONTHS_EN[mi], value: x.registered };
      }));
      break;
  }
  return { rows, live: true, waiting: false };
}

/** The big number on a KPI card. */
export function kpiValue(item: HomeItem, stats: PublicStats | null, lang: Lang): { value: string; sub: string } {
  const d = item.data;
  if (d.source !== 'live') return { value: d.value ?? '', sub: d.sub ?? '' };
  if (!stats) return { value: '…', sub: '' };
  const fmt = (n: number | null | undefined) => (n == null ? '–' : new Intl.NumberFormat(lang === 'bn' ? 'bn-BD' : 'en-US').format(n));
  const sex = (k: string) => stats.bySex.find((x) => x.key === k)?.registered;
  switch (d.metric) {
    case 'male': return { value: fmt(sex('MALE')), sub: '' };
    case 'female': return { value: fmt(sex('FEMALE')), sub: '' };
    case 'topDivision': {
      const top = [...stats.byDivision].filter((x) => x.registered != null).sort((a, b) => (b.registered ?? 0) - (a.registered ?? 0))[0];
      return top ? { value: lang === 'bn' ? top.nameBn : top.nameEn, sub: fmt(top.registered) } : { value: '–', sub: '' };
    }
    default:
      return { value: fmt((stats.totals as Record<string, number | null>)[d.metric]), sub: '' };
  }
}

/** The "top 3 / lowest 3" card: typed in, or worked out from the divisions. */
export function highlightRows(item: HomeItem, stats: PublicStats | null, lang: Lang): { top: Row[]; bottom: Row[]; waiting: boolean } {
  const d = item.data;
  if (d.source !== 'live') return { top: d.top ?? [], bottom: d.bottom ?? [], waiting: false };
  if (!stats) return { top: [], bottom: [], waiting: true };
  const rows = keep(stats.byDivision.map((x) => ({ label: lang === 'bn' ? x.nameBn : x.nameEn, value: x.registered }))).sort((a, b) => b.value - a.value);
  return { top: rows.slice(0, 3), bottom: rows.slice(-3).reverse().sort((a, b) => a.value - b.value), waiting: false };
}
