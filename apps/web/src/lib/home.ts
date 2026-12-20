/* eslint-disable @typescript-eslint/no-explicit-any */
export const SECTION_TYPES = ['HERO', 'TEXT_IMAGE', 'CARDS', 'STEPS', 'CTA', 'DASHBOARD', 'CONTACTS', 'LOGOS', 'RICH_TEXT'] as const;
export type SectionType = (typeof SECTION_TYPES)[number];

export interface HomeItem {
  id: number; icon: string | null; imageUrl: string | null; imageAlt: string | null;
  titleBn: string | null; titleEn: string | null; bodyBn: string | null; bodyEn: string | null;
  url: string | null; accent: string | null; accent2: string | null; data: Record<string, any>;
  /** Only in the admin view. */
  position?: number; isVisible?: boolean; updatedAt?: string;
}
export interface HomeSectionData {
  id: number; area: 'BODY' | 'FOOTER'; type: SectionType; anchor: string | null;
  labelBn: string | null; labelEn: string | null; titleBn: string | null; titleEn: string | null; bodyBn: string | null; bodyEn: string | null;
  imageUrl: string | null; imageUrlEn: string | null; imageAltBn: string | null; imageAltEn: string | null;
  settings: Record<string, any>; items: HomeItem[];
  position?: number; isVisible?: boolean; updatedAt?: string;
}
export interface MenuNode {
  id: number; labelBn: string; labelEn: string; url: string; newTab: boolean; children: MenuNode[];
  isVisible?: boolean; position?: number;
}
export interface SiteSettings {
  brandTitleBn: string; brandTitleEn: string; brandSubtitle: string; logoUrl: string;
  showLanguageToggle: boolean; showThemeToggle: boolean; defaultLanguage: 'bn' | 'en';
  loginLabelBn: string; loginLabelEn: string; metaTitleBn: string; metaTitleEn: string; metaDescriptionBn: string; metaDescriptionEn: string;
}
export interface HomeData {
  site: SiteSettings;
  menu: { header: MenuNode[]; footer: MenuNode[] };
  sections: HomeSectionData[];
  footer: HomeSectionData[];
}

/** Links an admin can type: the same rule the API applies. */
export const isSafeLink = (url: string) => /^(https?:\/\/\S+|mailto:\S+|tel:[+\d][\d\s()-]*|#[\w-]*|\/(?!\/)\S*)$/.test(url);
export const isExternal = (url: string) => /^https?:\/\//.test(url);
