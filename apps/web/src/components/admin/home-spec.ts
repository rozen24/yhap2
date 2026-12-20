/* eslint-disable @typescript-eslint/no-explicit-any */
import type { SectionType } from '@/lib/home';
import type { FieldSpec } from './fields';

export interface SectionSpec {
  name: string;
  nameBn: string;
  icon: string;
  help: string;
  /** Where this kind of section may go. */
  areas: Array<'BODY' | 'FOOTER'>;
  section: FieldSpec[];
  /** What the items are called ("Card", "Step"…). Absent: this section has no items. */
  itemName?: string;
  item?: FieldSpec[];
  itemDefaults?: Record<string, any>;
  special?: 'buttons' | 'callout' | 'dashboard';
}

const BG: FieldSpec = { path: 'settings.background', kind: 'select', label: 'Background', options: [['plain', 'Plain (white)'], ['alt', 'Tinted (light blue)']] };
const TITLE: FieldSpec = { path: 'title', kind: 'text', label: 'Title', bi: true, hint: 'Put **words** in double stars to highlight them.' };
const LABEL: FieldSpec = { path: 'label', kind: 'text', label: 'Small label above the title', bi: true };
const ANCHOR: FieldSpec = { path: 'anchor', kind: 'text', label: 'Anchor (menu links use it, like #about)', hint: 'Lowercase letters, numbers and dashes. Leave empty if no menu link points here.' };

export const SPECS: Record<SectionType, SectionSpec> = {
  HERO: {
    name: 'Hero banner', nameBn: 'হিরো ব্যানার', icon: '🖼️', areas: ['BODY'], special: 'buttons',
    help: 'The big banner at the top: a headline, one sentence, a picture and optional buttons.',
    section: [ANCHOR, TITLE, { path: 'body', kind: 'text', label: 'Sentence under the title', bi: true }, { path: 'imageUrl', kind: 'image', label: 'Picture' }, { path: 'imageUrlEn', kind: 'image', label: 'Picture for the English page (optional)' }, { path: 'imageAlt', kind: 'text', label: 'Picture description', bi: true }],
  },
  TEXT_IMAGE: {
    name: 'Text with picture', nameBn: 'লেখা ও ছবি', icon: '📖', areas: ['BODY'], itemName: 'Paragraph',
    help: 'A title with paragraphs on one side and a picture (like the stages-of-adolescence diagram) on the other.',
    section: [ANCHOR, TITLE, { path: 'imageUrl', kind: 'image', label: 'Picture (Bengali page)' }, { path: 'imageUrlEn', kind: 'image', label: 'Picture for the English page' }, { path: 'imageAlt', kind: 'text', label: 'Picture description', bi: true }, { path: 'settings.cardTitle', kind: 'text', label: 'Title above the picture', bi: true }, { path: 'settings.note', kind: 'text', label: 'Note under the picture', bi: true }, { path: 'settings.imageSide', kind: 'select', label: 'Picture side', options: [['right', 'Right'], ['left', 'Left']] }, BG],
    item: [{ path: 'body', kind: 'area', label: 'Paragraph', bi: true }],
  },
  CARDS: {
    name: 'Cards', nameBn: 'কার্ড', icon: '🗂️', areas: ['BODY'], itemName: 'Card',
    help: 'A grid of cards. Choose the style: definition cards, pillar cards with icons, or numbered role cards.',
    section: [ANCHOR, TITLE, { path: 'settings.variant', kind: 'select', label: 'Style', options: [['pillar', 'Pillar cards (icon, title, text)'], ['role', 'Role cards (numbered, coloured header)'], ['definition', 'Definition cards (coloured top edge)']] }, { path: 'settings.columns', kind: 'select', label: 'Cards per row', options: [['2', '2'], ['3', '3'], ['4', '4']] }, { path: 'settings.joinPrevious', kind: 'check', label: 'Attach to the section above', hint: 'removes the gap and adds a thin line, like the definition cards under "About"' }, BG],
    item: [{ path: 'icon', kind: 'icon', label: 'Icon' }, { path: 'imageUrl', kind: 'image', label: 'Or a picture instead of an icon' }, { path: 'title', kind: 'text', label: 'Title', bi: true }, { path: 'body', kind: 'area', label: 'Text', bi: true }, { path: 'accent', kind: 'color', label: 'Colour' }, { path: 'accent2', kind: 'color', label: 'Second colour (role cards)', showIf: (_i, section) => section?.settings?.variant === 'role' }],
    itemDefaults: { icon: '⭐', accent: '#1CABE2', accent2: '#00C9B1' },
  },
  STEPS: {
    name: 'Steps', nameBn: 'ধাপসমূহ', icon: '🪜', areas: ['BODY'], itemName: 'Step', special: 'callout',
    help: 'A numbered journey, like the nine steps to become an ambassador. Mark the last step as final to highlight it.',
    section: [ANCHOR, LABEL, TITLE, BG],
    item: [{ path: 'icon', kind: 'icon', label: 'Icon' }, { path: 'title', kind: 'text', label: 'Title', bi: true }, { path: 'body', kind: 'area', label: 'Text', bi: true }, { path: 'accent', kind: 'color', label: 'Colour' }, { path: 'data.final', kind: 'check', label: 'Final step (gold highlight)' }, { path: 'data.badge', kind: 'text', label: 'Badge text', bi: true, showIf: (i) => !!i.data?.final }],
    itemDefaults: { icon: '✅', accent: '#1CABE2' },
  },
  CTA: {
    name: 'Call to action', nameBn: 'আহ্বান', icon: '🚀', areas: ['BODY'], itemName: 'Button',
    help: 'A bold banner with a headline and buttons, like "Be a Young Health Ambassador".',
    section: [ANCHOR, TITLE],
    item: [{ path: 'icon', kind: 'icon', label: 'Icon' }, { path: 'title', kind: 'text', label: 'Button text', bi: true }, { path: 'url', kind: 'link', label: 'Link' }, { path: 'data.style', kind: 'select', label: 'Style', options: [['primary', 'White button'], ['ghost', 'Outlined button']] }],
    itemDefaults: { icon: '🚀', url: '/register', data: { style: 'primary' } },
  },
  DASHBOARD: {
    name: 'Statistics dashboard', nameBn: 'পরিসংখ্যান ড্যাশবোর্ড', icon: '📊', areas: ['BODY'], itemName: 'Number or chart', special: 'dashboard',
    help: 'Number cards, charts and highlights. Each one can show numbers you type, or be counted live from the LMS.',
    section: [ANCHOR, LABEL, TITLE, BG],
  },
  CONTACTS: {
    name: 'Contact cards', nameBn: 'যোগাযোগ কার্ড', icon: '📞', areas: ['BODY'], itemName: 'Contact',
    help: 'Cards with a logo, a name and a phone number people can tap, like the national helplines.',
    section: [ANCHOR, LABEL, TITLE, { path: 'body', kind: 'text', label: 'Sentence under the title', bi: true }, BG],
    item: [{ path: 'imageUrl', kind: 'image', label: 'Logo' }, { path: 'imageAlt', kind: 'text', label: 'Logo description' }, { path: 'title', kind: 'text', label: 'Name', bi: true }, { path: 'body', kind: 'text', label: 'Short description', bi: true }, { path: 'data.phone', kind: 'text', label: 'Phone number', hint: 'Digits only. It becomes a tap-to-call link.' }, { path: 'url', kind: 'link', label: 'Link instead of phone (optional)' }],
  },
  LOGOS: {
    name: 'Logo row', nameBn: 'লোগো সারি', icon: '🏷️', areas: ['BODY', 'FOOTER'], itemName: 'Logo',
    help: 'A row of partner logos with an optional heading, such as "Supported by". Most often used in the footer.',
    section: [{ path: 'title', kind: 'text', label: 'Heading (optional)', bi: true }, { path: 'settings.style', kind: 'select', label: 'Look', options: [['dark', 'Dark blue band, white logo boxes'], ['light', 'White band, plain logos']] }],
    item: [{ path: 'imageUrl', kind: 'image', label: 'Logo' }, { path: 'imageAlt', kind: 'text', label: 'Name (for screen readers)' }, { path: 'url', kind: 'link', label: 'Link (optional)' }],
  },
  RICH_TEXT: {
    name: 'Text block', nameBn: 'লেখা', icon: '📝', areas: ['BODY', 'FOOTER'],
    help: 'A heading and paragraphs, with an optional picture. Good for news, notices or extra information.',
    section: [ANCHOR, LABEL, TITLE, { path: 'body', kind: 'area', label: 'Text', bi: true, hint: 'Blank line = new paragraph. [link text](https://…) makes a link. **words** highlight.' }, { path: 'imageUrl', kind: 'image', label: 'Picture (optional)' }, { path: 'imageAlt', kind: 'text', label: 'Picture description', bi: true }, { path: 'settings.align', kind: 'select', label: 'Alignment', options: [['left', 'Left'], ['center', 'Centre']] }, BG],
  },
};

export const SECTION_ORDER: SectionType[] = ['HERO', 'TEXT_IMAGE', 'CARDS', 'STEPS', 'CTA', 'DASHBOARD', 'CONTACTS', 'LOGOS', 'RICH_TEXT'];

/** The shape a field set needs when someone adds a new item. */
export function newItemBody(type: SectionType): Record<string, any> {
  const d = SPECS[type].itemDefaults ?? {};
  if (type === 'DASHBOARD') return { icon: '📊', titleEn: 'New number', titleBn: 'নতুন সংখ্যা', data: { kind: 'kpi', color: 'blue', source: 'manual', value: '0', sub: '' } };
  return { titleEn: SPECS[type].item?.some((f) => f.path === 'title') ? `New ${SPECS[type].itemName?.toLowerCase() ?? 'item'}` : undefined, titleBn: undefined, ...d };
}
