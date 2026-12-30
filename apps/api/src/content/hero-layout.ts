import type { Prisma } from '../generated/prisma/client';

const SIZES = ['lg', 'md', 'sm'] as const;
const num = (v: unknown, min: number, max: number) => (typeof v === 'number' && Number.isFinite(v) ? Math.min(max, Math.max(min, Math.round(v))) : undefined);
const str = (v: unknown, max: number) => (typeof v === 'string' && v.trim() ? v.trim().slice(0, max) : undefined);

/** Per screen size (lg, md, sm): how dark each side of the picture is, where the picture sits, and optional own title and description. */
export function sanitizeHeroLayout(raw: unknown): Prisma.InputJsonObject | null {
  if (!raw || typeof raw !== 'object') return null;
  const out: Record<string, Prisma.InputJsonObject> = {};
  for (const size of SIZES) {
    const r = (raw as Record<string, any>)[size];
    if (!r || typeof r !== 'object') continue;
    const entries = Object.entries({
      overlayLeft: num(r.overlayLeft, 0, 90), overlayRight: num(r.overlayRight, 0, 90), posX: num(r.posX, 0, 100),
      titleBn: str(r.titleBn, 300), titleEn: str(r.titleEn, 300), descBn: str(r.descBn, 1200), descEn: str(r.descEn, 1200),
    }).filter(([, v]) => v !== undefined);
    if (entries.length) out[size] = Object.fromEntries(entries) as Prisma.InputJsonObject;
  }
  return Object.keys(out).length ? out : null;
}

/** <br> becomes a space, for the sidebar, top bar and lists that show a title as one line. */
export const stripBr = (s: string) => s.replace(/<br\s*\/?>/gi, ' ').replace(/\s{2,}/g, ' ').trim();
export const stripBrOrNull = (s: string | null) => (s ? stripBr(s) : s);
