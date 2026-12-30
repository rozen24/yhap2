export type HeroSizeKey = 'lg' | 'md' | 'sm';
export interface HeroSize {
  overlayLeft?: number | null; overlayRight?: number | null; posX?: number | null;
  titleBn?: string | null; titleEn?: string | null; descBn?: string | null; descEn?: string | null;
}
export type HeroLayout = Partial<Record<HeroSizeKey, HeroSize>>;

export const SIZE_WIDTH: Record<HeroSizeKey, number> = { lg: 1100, md: 768, sm: 390 };
export const sizeForWidth = (w: number): HeroSizeKey => (w >= 1024 ? 'lg' : w >= 640 ? 'md' : 'sm');

const FALLBACK: Record<HeroSizeKey, HeroSizeKey[]> = { lg: ['lg'], md: ['md', 'lg'], sm: ['sm', 'md', 'lg'] };

export interface HeroBase { overlay: number; titleBn: string; titleEn: string; descBn: string | null; descEn: string | null }

export function resolveHero(layout: HeroLayout | null | undefined, size: HeroSizeKey, base: HeroBase) {
  const pick = <K extends keyof HeroSize>(k: K): NonNullable<HeroSize[K]> | undefined => {
    for (const s of FALLBACK[size]) {
      const v = layout?.[s]?.[k];
      if (v !== undefined && v !== null && v !== '') return v as NonNullable<HeroSize[K]>;
    }
    return undefined;
  };
  return {
    overlayLeft: pick('overlayLeft') ?? base.overlay,
    overlayRight: pick('overlayRight') ?? base.overlay,
    posX: pick('posX') ?? 100,
    titleBn: pick('titleBn') ?? base.titleBn,
    titleEn: pick('titleEn') ?? base.titleEn,
    descBn: pick('descBn') ?? base.descBn,
    descEn: pick('descEn') ?? base.descEn,
  };
}

export const splitBr = (text: string) => text.split(/<br\s*\/?>/gi);
export const plainText = (text: string | null | undefined) => (text ?? '').replace(/<br\s*\/?>/gi, ' ').replace(/\s{2,}/g, ' ').trim();
