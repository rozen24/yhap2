import type { Prisma, PrismaClient } from '../generated/prisma/client';
import defaultsJson from './home-defaults.json';
import { SITE_DEFAULTS, cleanData, cleanSettings, type SectionTypeName } from './home.rules';

interface DefaultItem {
  icon?: string; imageUrl?: string; imageAlt?: string; titleBn?: string; titleEn?: string; bodyBn?: string; bodyEn?: string;
  url?: string; accent?: string; accent2?: string; data?: unknown;
}
interface DefaultSection {
  area: 'BODY' | 'FOOTER'; type: SectionTypeName; anchor?: string; labelBn?: string; labelEn?: string; titleBn?: string; titleEn?: string; bodyBn?: string; bodyEn?: string;
  imageUrl?: string; imageUrlEn?: string; imageAltBn?: string; imageAltEn?: string; settings: unknown; items: DefaultItem[];
}
interface DefaultMenu { labelBn: string; labelEn: string; url: string; newTab?: boolean; children?: DefaultMenu[] }
export interface HomeDefaults { site: Record<string, unknown>; menu: { header: DefaultMenu[]; footer: DefaultMenu[] }; sections: DefaultSection[] }

export const HOME_DEFAULTS = defaultsJson as unknown as HomeDefaults;

const nz = (v: string | undefined) => (v && v.trim() !== '' ? v : null);

/**
 * Loads the home page that came with the project (extracted from the original index.html).
 * Without force it only fills an empty database; with force it replaces everything.
 */
export async function applyHomeDefaults(prisma: PrismaClient, opts: { force?: boolean } = {}): Promise<{ applied: boolean }> {
  if (!opts.force && (await prisma.homeSection.count()) > 0) return { applied: false };
  await prisma.$transaction(async (tx) => {
    if (opts.force) {
      await tx.homeSectionItem.deleteMany();
      await tx.homeSection.deleteMany();
      await tx.menuItem.deleteMany();
    }
    const site = { ...SITE_DEFAULTS, ...HOME_DEFAULTS.site } as unknown as Prisma.InputJsonValue;
    await tx.siteSetting.upsert({ where: { key: 'home.site' }, create: { key: 'home.site', value: site }, update: { value: site } });

    for (const location of ['HEADER', 'FOOTER'] as const) {
      const list = location === 'HEADER' ? HOME_DEFAULTS.menu.header : HOME_DEFAULTS.menu.footer;
      for (const [i, m] of list.entries()) {
        const parent = await tx.menuItem.create({ data: { location, position: i, labelBn: m.labelBn, labelEn: m.labelEn, url: m.url, newTab: m.newTab ?? false } });
        for (const [k, c] of (m.children ?? []).entries()) {
          await tx.menuItem.create({ data: { location, parentId: parent.id, position: k, labelBn: c.labelBn, labelEn: c.labelEn, url: c.url, newTab: c.newTab ?? false } });
        }
      }
    }

    const next = { BODY: 0, FOOTER: 0 };
    for (const s of HOME_DEFAULTS.sections) {
      await tx.homeSection.create({
        data: {
          area: s.area, type: s.type, anchor: nz(s.anchor), position: next[s.area]++,
          labelBn: nz(s.labelBn), labelEn: nz(s.labelEn), titleBn: nz(s.titleBn), titleEn: nz(s.titleEn), bodyBn: nz(s.bodyBn), bodyEn: nz(s.bodyEn),
          imageUrl: nz(s.imageUrl), imageUrlEn: nz(s.imageUrlEn), imageAltBn: nz(s.imageAltBn), imageAltEn: nz(s.imageAltEn),
          settings: cleanSettings(s.type, s.settings) as Prisma.InputJsonValue,
          items: {
            create: s.items.map((it, position) => ({
              position, icon: nz(it.icon), imageUrl: nz(it.imageUrl), imageAlt: nz(it.imageAlt), titleBn: nz(it.titleBn), titleEn: nz(it.titleEn), bodyBn: nz(it.bodyBn), bodyEn: nz(it.bodyEn),
              url: nz(it.url), accent: nz(it.accent), accent2: nz(it.accent2), data: cleanData(s.type, it.data) as Prisma.InputJsonValue,
            })),
          },
        },
      });
    }
  }, { timeout: 30_000 });
  return { applied: true };
}

/** The whole home page as the admin editor sees it (and as a published copy is stored). */
export interface HomeTree {
  site: Record<string, unknown>;
  menu: { header: TreeMenu[]; footer: TreeMenu[] };
  sections: TreeSection[];
  footer: TreeSection[];
}
interface TreeMenu { labelBn: string; labelEn: string; url: string; newTab: boolean; isVisible?: boolean; children?: TreeMenu[] }
interface TreeItem { icon: string | null; imageUrl: string | null; imageAlt: string | null; titleBn: string | null; titleEn: string | null; bodyBn: string | null; bodyEn: string | null; url: string | null; accent: string | null; accent2: string | null; data: unknown; isVisible?: boolean }
interface TreeSection {
  area: 'BODY' | 'FOOTER'; type: SectionTypeName; anchor: string | null; labelBn: string | null; labelEn: string | null; titleBn: string | null; titleEn: string | null; bodyBn: string | null; bodyEn: string | null;
  imageUrl: string | null; imageUrlEn: string | null; imageAltBn: string | null; imageAltEn: string | null; settings: unknown; isVisible?: boolean; items: TreeItem[];
}

/** Replaces the working copy (menu, sections, items, header settings) with a saved tree, hidden things included. */
export async function restoreHomeTree(prisma: PrismaClient, tree: HomeTree): Promise<void> {
  await prisma.$transaction(async (tx) => {
    await tx.homeSectionItem.deleteMany();
    await tx.homeSection.deleteMany();
    await tx.menuItem.deleteMany();
    const site = tree.site as unknown as Prisma.InputJsonValue;
    await tx.siteSetting.upsert({ where: { key: 'home.site' }, create: { key: 'home.site', value: site }, update: { value: site } });

    for (const location of ['HEADER', 'FOOTER'] as const) {
      const list = location === 'HEADER' ? tree.menu.header : tree.menu.footer;
      for (const [i, m] of list.entries()) {
        const parent = await tx.menuItem.create({ data: { location, position: i, labelBn: m.labelBn, labelEn: m.labelEn, url: m.url, newTab: m.newTab, isVisible: m.isVisible !== false } });
        for (const [k, c] of (m.children ?? []).entries()) {
          await tx.menuItem.create({ data: { location, parentId: parent.id, position: k, labelBn: c.labelBn, labelEn: c.labelEn, url: c.url, newTab: c.newTab, isVisible: c.isVisible !== false } });
        }
      }
    }
    for (const area of ['BODY', 'FOOTER'] as const) {
      const list = area === 'BODY' ? tree.sections : tree.footer;
      for (const [position, s] of list.entries()) {
        await tx.homeSection.create({
          data: {
            area, type: s.type, anchor: s.anchor, position, isVisible: s.isVisible !== false,
            labelBn: s.labelBn, labelEn: s.labelEn, titleBn: s.titleBn, titleEn: s.titleEn, bodyBn: s.bodyBn, bodyEn: s.bodyEn,
            imageUrl: s.imageUrl, imageUrlEn: s.imageUrlEn, imageAltBn: s.imageAltBn, imageAltEn: s.imageAltEn, settings: s.settings as Prisma.InputJsonValue,
            items: {
              create: s.items.map((it, k) => ({
                position: k, isVisible: it.isVisible !== false, icon: it.icon, imageUrl: it.imageUrl, imageAlt: it.imageAlt, titleBn: it.titleBn, titleEn: it.titleEn, bodyBn: it.bodyBn, bodyEn: it.bodyEn,
                url: it.url, accent: it.accent, accent2: it.accent2, data: it.data as Prisma.InputJsonValue,
              })),
            },
          },
        });
      }
    }
  }, { timeout: 30_000 });
}
