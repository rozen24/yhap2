import { Injectable } from '@nestjs/common';
import type { HomeSection, HomeSectionItem, MenuItem, Prisma } from '../generated/prisma/client';
import { AuthUser } from '../common/auth-user';
import { apiError } from '../common/errors';
import { AuditService } from '../audit/audit.service';
import { PrismaService } from '../prisma/prisma.service';
import { applyHomeDefaults, restoreHomeTree, type HomeTree } from './home.defaults';
import {
  AREAS, LOCATIONS, SECTION_TYPES, SITE_DEFAULTS, anchor, cleanData, cleanSettings, cleanSite, color, flag, image, link, oneOf, str,
  type Maybe, type SectionTypeName, type SiteSettings,
} from './home.rules';

type Body = Record<string, unknown>;
const asBody = (b: unknown): Body => (b && typeof b === 'object' && !Array.isArray(b) ? (b as Body) : {});
const order = { orderBy: [{ position: 'asc' as const }, { id: 'asc' as const }] };
/** Drops keys that were not sent so Prisma leaves those columns alone. */
const defined = <T extends Record<string, unknown>>(o: T): T => Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined)) as T;

const itemOut = (i: HomeSectionItem, admin: boolean) => ({
  id: i.id, icon: i.icon, imageUrl: i.imageUrl, imageAlt: i.imageAlt, titleBn: i.titleBn, titleEn: i.titleEn, bodyBn: i.bodyBn, bodyEn: i.bodyEn, url: i.url,
  accent: i.accent, accent2: i.accent2, data: i.data,
  ...(admin ? { position: i.position, isVisible: i.isVisible, updatedAt: i.updatedAt } : {}),
});
const sectionOut = (s: HomeSection & { items: HomeSectionItem[] }, admin: boolean) => ({
  id: s.id, area: s.area, type: s.type, anchor: s.anchor, labelBn: s.labelBn, labelEn: s.labelEn, titleBn: s.titleBn, titleEn: s.titleEn, bodyBn: s.bodyBn, bodyEn: s.bodyEn,
  imageUrl: s.imageUrl, imageUrlEn: s.imageUrlEn, imageAltBn: s.imageAltBn, imageAltEn: s.imageAltEn, settings: s.settings,
  items: s.items.map((i) => itemOut(i, admin)),
  ...(admin ? { position: s.position, isVisible: s.isVisible, updatedAt: s.updatedAt } : {}),
});
type MenuNode = { id: number; labelBn: string; labelEn: string; url: string; newTab: boolean; isVisible?: boolean; position?: number; children: MenuNode[] };
function menuTree(rows: MenuItem[], admin: boolean): MenuNode[] {
  const node = (m: MenuItem): MenuNode => ({ id: m.id, labelBn: m.labelBn, labelEn: m.labelEn, url: m.url, newTab: m.newTab, ...(admin ? { isVisible: m.isVisible, position: m.position } : {}), children: [] });
  const top = rows.filter((m) => m.parentId === null).map(node);
  for (const child of rows.filter((m) => m.parentId !== null)) top.find((t) => t.id === child.parentId)?.children.push(node(child));
  return top;
}

const SNAPSHOT_KEY = 'home.published';
interface Snapshot { tree: HomeTree; publishedAt: string; publishedById: string | null; publishedByName: string | null }

/** Same content, same order of keys: lets two trees be compared even after a trip through the database. */
const canon = (v: unknown): string => JSON.stringify(v, (_k, val) => (val && typeof val === 'object' && !Array.isArray(val) ? Object.fromEntries(Object.entries(val).sort(([a], [b]) => a.localeCompare(b))) : val));
/** Edit times change on every save and are not part of the page. */
const stripTimes = <T>(v: T): T => JSON.parse(JSON.stringify(v, (k, val) => (k === 'updatedAt' ? undefined : val)));
/** For comparing two versions of the page: ids are handed out afresh when a copy is restored, so only the content counts. */
const sameContent = (a: unknown, b: unknown) => canon(stripTimes(JSON.parse(JSON.stringify(a, (k, v) => (k === 'id' ? undefined : v))))) === canon(stripTimes(JSON.parse(JSON.stringify(b, (k, v) => (k === 'id' ? undefined : v)))));

@Injectable()
export class HomeService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  async getSite(): Promise<SiteSettings> {
    const row = await this.prisma.siteSetting.findUnique({ where: { key: 'home.site' } });
    const stored = row?.value && typeof row.value === 'object' && !Array.isArray(row.value) ? row.value : {};
    return { ...SITE_DEFAULTS, ...(stored as Partial<SiteSettings>) };
  }

  private async load(admin: boolean) {
    const visible = admin ? {} : { isVisible: true };
    const [site, menu, sections] = await Promise.all([
      this.getSite(),
      this.prisma.menuItem.findMany({ where: visible, ...order }),
      this.prisma.homeSection.findMany({ where: visible, ...order, include: { items: { where: visible, ...order } } }),
    ]);
    const live = (a: 'BODY' | 'FOOTER') => sections.filter((s) => s.area === a).map((s) => sectionOut(s, admin));
    const menuFor = (l: 'HEADER' | 'FOOTER') => {
      const rows = menu.filter((m) => m.location === l);
      // a hidden parent hides its sub-links on the public site
      return menuTree(admin ? rows : rows.filter((m) => m.parentId === null || rows.some((p) => p.id === m.parentId)), admin);
    };
    return { site, menu: { header: menuFor('HEADER'), footer: menuFor('FOOTER') }, sections: live('BODY'), footer: live('FOOTER') };
  }

  /** Turns a saved tree into what visitors get: hidden sections, items and links are left out. */
  private toPublic(t: HomeTree) {
    const ok = (x: { isVisible?: boolean }) => x.isVisible !== false;
    const item = (i: any) => { const { position, isVisible, updatedAt, ...rest } = i; void position; void isVisible; void updatedAt; return rest; };
    const section = (s: any) => { const { position, isVisible, updatedAt, items, ...rest } = s; void position; void isVisible; void updatedAt; return { ...rest, items: (items as any[]).filter(ok).map(item) }; };
    const menu = (rows: any[]) => rows.filter(ok).map(({ position, isVisible, children, ...rest }) => { void position; void isVisible; return { ...rest, children: (children as any[]).filter(ok).map(({ position: p, isVisible: v, children: _c, ...c }) => { void p; void v; void _c; return { ...c, children: [] }; }) }; });
    return { site: t.site, menu: { header: menu(t.menu.header), footer: menu(t.menu.footer) }, sections: t.sections.filter(ok).map(section), footer: t.footer.filter(ok).map(section) };
  }

  private async getSnapshot(): Promise<Snapshot | null> {
    const row = await this.prisma.siteSetting.findUnique({ where: { key: SNAPSHOT_KEY } });
    return (row?.value as unknown as Snapshot | undefined) ?? null;
  }
  private async writeSnapshot(u: AuthUser | null): Promise<Snapshot> {
    const tree = stripTimes(await this.load(true)) as unknown as HomeTree;
    const snap: Snapshot = { tree, publishedAt: new Date().toISOString(), publishedById: u?.id ?? null, publishedByName: u?.fullName ?? null };
    const value = snap as unknown as Prisma.InputJsonValue;
    await this.prisma.siteSetting.upsert({ where: { key: SNAPSHOT_KEY }, create: { key: SNAPSHOT_KEY, value, updatedById: u?.id }, update: { value, updatedById: u?.id } });
    return snap;
  }
  /** The first time anyone asks (a fresh install, or an upgrade), what exists now counts as published. */
  private async ensureSnapshot(): Promise<Snapshot> {
    return (await this.getSnapshot()) ?? this.writeSnapshot(null);
  }

  /** What visitors see: the last published version. */
  async publicHome() {
    return this.toPublic((await this.ensureSnapshot()).tree);
  }
  /** What visitors would see if the working copy were published now. */
  async preview() {
    return this.toPublic(stripTimes(await this.load(true)) as unknown as HomeTree);
  }

  /** Is the working copy different from what visitors see? */
  async status() {
    const snap = await this.ensureSnapshot();
    const draft = stripTimes(await this.load(true));
    return { hasChanges: !sameContent(snap.tree, draft), publishedAt: snap.publishedAt, publishedBy: snap.publishedByName };
  }

  /** The editor's view: everything, hidden things and positions included, plus whether there are unpublished changes. */
  async adminHome() {
    const [snap, full] = await Promise.all([this.ensureSnapshot(), this.load(true)]);
    return { ...full, status: { hasChanges: !sameContent(snap.tree, full), publishedAt: snap.publishedAt, publishedBy: snap.publishedByName } };
  }

  /** Makes the working copy the live site. */
  async publish(u: AuthUser) {
    const snap = await this.writeSnapshot(u);
    await this.audit.log({ actorId: u.id, action: 'home.publish', entityType: 'HomeSection', after: { sections: snap.tree.sections.length, footer: snap.tree.footer.length } });
    return this.status();
  }

  /** Throws away unpublished changes: the working copy goes back to what is live. */
  async discard(u: AuthUser) {
    const snap = await this.ensureSnapshot();
    await restoreHomeTree(this.prisma, snap.tree);
    await this.audit.log({ actorId: u.id, action: 'home.discard', entityType: 'HomeSection' });
    return this.status();
  }

  // ── header settings ──
  async saveSite(u: AuthUser, raw: unknown) {
    const before = await this.getSite();
    const next = cleanSite(raw, before);
    await this.prisma.siteSetting.upsert({ where: { key: 'home.site' }, create: { key: 'home.site', value: next as unknown as Prisma.InputJsonValue, updatedById: u.id }, update: { value: next as unknown as Prisma.InputJsonValue, updatedById: u.id } });
    await this.audit.log({ actorId: u.id, action: 'home.site.update', entityType: 'SiteSetting', entityId: 'home.site', before, after: next });
    return next;
  }

  // ── menu ──
  private async menuParent(parentId: number, location: string) {
    const p = await this.prisma.menuItem.findUnique({ where: { id: parentId } });
    if (!p || p.parentId !== null || p.location !== location) throw apiError(400, 'INVALID_PARENT', 'A sub-link can only sit under a top-level link of the same menu');
    return p;
  }

  async createMenu(u: AuthUser, raw: unknown) {
    const b = asBody(raw);
    const location = oneOf(b.location, LOCATIONS, 'location') ?? 'HEADER';
    const labelBn = str(b.labelBn, 60, 'Bengali label'); const labelEn = str(b.labelEn, 60, 'English label'); const url = link(b.url, 'Link');
    if (!labelBn || !labelEn || !url) throw apiError(400, 'MISSING_FIELDS', 'Give the link a Bengali label, an English label and an address');
    const parentId = b.parentId == null ? null : Number(b.parentId);
    if (parentId !== null) await this.menuParent(parentId, location);
    const last = await this.prisma.menuItem.aggregate({ _max: { position: true }, where: { location, parentId } });
    const row = await this.prisma.menuItem.create({ data: { location, parentId, position: (last._max.position ?? -1) + 1, labelBn, labelEn, url, newTab: flag(b.newTab, 'newTab') ?? false, isVisible: flag(b.isVisible, 'isVisible') ?? true } });
    await this.audit.log({ actorId: u.id, action: 'home.menu.create', entityType: 'MenuItem', entityId: row.id, after: row });
    return row;
  }

  async updateMenu(u: AuthUser, id: number, raw: unknown) {
    const b = asBody(raw);
    const cur = await this.prisma.menuItem.findUnique({ where: { id } });
    if (!cur) throw apiError(404, 'NOT_FOUND', 'Menu link not found');
    const labelBn = str(b.labelBn, 60, 'Bengali label'); const labelEn = str(b.labelEn, 60, 'English label'); const url = link(b.url, 'Link');
    if (labelBn === null || labelEn === null || url === null) throw apiError(400, 'MISSING_FIELDS', 'The labels and the address cannot be empty');
    const data = defined({ labelBn, labelEn, url, newTab: flag(b.newTab, 'newTab'), isVisible: flag(b.isVisible, 'isVisible') });
    const row = await this.prisma.menuItem.update({ where: { id }, data });
    await this.audit.log({ actorId: u.id, action: 'home.menu.update', entityType: 'MenuItem', entityId: id, before: cur, after: row });
    return row;
  }

  async deleteMenu(u: AuthUser, id: number) {
    const cur = await this.prisma.menuItem.findUnique({ where: { id } });
    if (!cur) throw apiError(404, 'NOT_FOUND', 'Menu link not found');
    await this.prisma.menuItem.delete({ where: { id } });
    await this.audit.log({ actorId: u.id, action: 'home.menu.delete', entityType: 'MenuItem', entityId: id, before: cur });
    return { ok: true };
  }

  async reorderMenu(u: AuthUser, raw: unknown) {
    const b = asBody(raw);
    const location = oneOf(b.location, LOCATIONS, 'location') ?? 'HEADER';
    const parentId = b.parentId == null ? null : Number(b.parentId);
    const ids = this.ids(b.ids);
    const existing = await this.prisma.menuItem.findMany({ where: { location, parentId }, select: { id: true } });
    this.samePeople(ids, existing.map((e) => e.id));
    await this.prisma.$transaction(ids.map((id, position) => this.prisma.menuItem.update({ where: { id }, data: { position } })));
    await this.audit.log({ actorId: u.id, action: 'home.menu.reorder', entityType: 'MenuItem', after: { location, parentId, ids } });
    return { ok: true };
  }

  // ── sections ──
  private ids(v: unknown): number[] {
    if (!Array.isArray(v) || v.some((x) => !Number.isInteger(x))) throw apiError(400, 'INVALID_ORDER', 'Send the list of ids in the order you want');
    return v as number[];
  }
  private samePeople(sent: number[], existing: number[]) {
    if (sent.length !== existing.length || new Set(sent).size !== sent.length || sent.some((id) => !existing.includes(id))) {
      throw apiError(400, 'INVALID_ORDER', 'The list must contain every item once. Reload the page and try again');
    }
  }

  private async checkAnchor(value: Maybe<string>, exceptId?: number) {
    if (!value) return;
    const taken = await this.prisma.homeSection.findFirst({ where: { anchor: value, ...(exceptId ? { NOT: { id: exceptId } } : {}) }, select: { id: true } });
    if (taken) throw apiError(409, 'ANCHOR_TAKEN', `Another section already uses the anchor "${value}"`);
  }

  private sectionFields(b: Body) {
    return {
      labelBn: str(b.labelBn, 120, 'Label'), labelEn: str(b.labelEn, 120, 'Label'), titleBn: str(b.titleBn, 400, 'Title'), titleEn: str(b.titleEn, 400, 'Title'),
      bodyBn: str(b.bodyBn, 6000, 'Text'), bodyEn: str(b.bodyEn, 6000, 'Text'),
      imageUrl: image(b.imageUrl, 'Image'), imageUrlEn: image(b.imageUrlEn, 'English image'), imageAltBn: str(b.imageAltBn, 200, 'Image description'), imageAltEn: str(b.imageAltEn, 200, 'Image description'),
    };
  }

  async createSection(u: AuthUser, raw: unknown) {
    const b = asBody(raw);
    const type = oneOf(b.type, SECTION_TYPES, 'type');
    if (!type) throw apiError(400, 'MISSING_FIELDS', 'Choose what kind of section to add');
    const area = oneOf(b.area, AREAS, 'area') ?? 'BODY';
    if (area === 'FOOTER' && type !== 'LOGOS' && type !== 'RICH_TEXT') throw apiError(400, 'INVALID_TYPE', 'The footer can hold logo rows and text blocks');
    const a = anchor(b.anchor);
    await this.checkAnchor(a);
    const last = await this.prisma.homeSection.aggregate({ _max: { position: true }, where: { area } });
    const row = await this.prisma.homeSection.create({
      data: { area, type, anchor: a ?? null, position: (last._max.position ?? -1) + 1, isVisible: flag(b.isVisible, 'isVisible') ?? true, ...this.sectionFields(b), settings: cleanSettings(type, b.settings) as Prisma.InputJsonValue, updatedById: u.id },
      include: { items: true },
    });
    await this.audit.log({ actorId: u.id, action: 'home.section.create', entityType: 'HomeSection', entityId: row.id, after: { type, area, anchor: a } });
    return sectionOut(row, true);
  }

  async updateSection(u: AuthUser, id: number, raw: unknown) {
    const b = asBody(raw);
    const cur = await this.prisma.homeSection.findUnique({ where: { id } });
    if (!cur) throw apiError(404, 'NOT_FOUND', 'Section not found');
    const a = b.anchor === undefined ? undefined : anchor(b.anchor);
    if (a !== undefined) await this.checkAnchor(a, id);
    const data: Prisma.HomeSectionUpdateInput = defined({
      ...this.sectionFields(b), anchor: a, isVisible: flag(b.isVisible, 'isVisible'), updatedById: u.id,
      settings: b.settings === undefined ? undefined : (cleanSettings(cur.type as SectionTypeName, b.settings) as Prisma.InputJsonValue),
    });
    const row = await this.prisma.homeSection.update({ where: { id }, data, include: { items: { ...order } } });
    await this.audit.log({ actorId: u.id, action: 'home.section.update', entityType: 'HomeSection', entityId: id, before: { title: cur.titleEn, visible: cur.isVisible }, after: { title: row.titleEn, visible: row.isVisible } });
    return sectionOut(row, true);
  }

  async deleteSection(u: AuthUser, id: number) {
    const cur = await this.prisma.homeSection.findUnique({ where: { id }, include: { _count: { select: { items: true } } } });
    if (!cur) throw apiError(404, 'NOT_FOUND', 'Section not found');
    await this.prisma.homeSection.delete({ where: { id } });
    await this.audit.log({ actorId: u.id, action: 'home.section.delete', entityType: 'HomeSection', entityId: id, before: { type: cur.type, title: cur.titleEn, items: cur._count.items } });
    return { ok: true };
  }

  async reorderSections(u: AuthUser, raw: unknown) {
    const b = asBody(raw);
    const area = oneOf(b.area, AREAS, 'area') ?? 'BODY';
    const ids = this.ids(b.ids);
    const existing = await this.prisma.homeSection.findMany({ where: { area }, select: { id: true } });
    this.samePeople(ids, existing.map((e) => e.id));
    await this.prisma.$transaction(ids.map((id, position) => this.prisma.homeSection.update({ where: { id }, data: { position } })));
    await this.audit.log({ actorId: u.id, action: 'home.section.reorder', entityType: 'HomeSection', after: { area, ids } });
    return { ok: true };
  }

  // ── items ──
  private itemFields(b: Body) {
    return {
      icon: str(b.icon, 16, 'Icon'), imageUrl: image(b.imageUrl, 'Image'), imageAlt: str(b.imageAlt, 200, 'Image description'),
      titleBn: str(b.titleBn, 400, 'Title'), titleEn: str(b.titleEn, 400, 'Title'), bodyBn: str(b.bodyBn, 6000, 'Text'), bodyEn: str(b.bodyEn, 6000, 'Text'),
      url: link(b.url, 'Link'), accent: color(b.accent, 'Colour'), accent2: color(b.accent2, 'Second colour'),
    };
  }

  async createItem(u: AuthUser, sectionId: number, raw: unknown) {
    const b = asBody(raw);
    const section = await this.prisma.homeSection.findUnique({ where: { id: sectionId } });
    if (!section) throw apiError(404, 'NOT_FOUND', 'Section not found');
    const count = await this.prisma.homeSectionItem.count({ where: { sectionId } });
    if (count >= 60) throw apiError(400, 'TOO_MANY', 'A section can hold up to 60 items');
    const last = await this.prisma.homeSectionItem.aggregate({ _max: { position: true }, where: { sectionId } });
    const row = await this.prisma.homeSectionItem.create({
      data: { sectionId, position: (last._max.position ?? -1) + 1, isVisible: flag(b.isVisible, 'isVisible') ?? true, ...this.itemFields(b), data: cleanData(section.type as SectionTypeName, b.data) as Prisma.InputJsonValue },
    });
    await this.audit.log({ actorId: u.id, action: 'home.item.create', entityType: 'HomeSectionItem', entityId: row.id, after: { sectionId, title: row.titleEn } });
    return itemOut(row, true);
  }

  async updateItem(u: AuthUser, id: number, raw: unknown) {
    const b = asBody(raw);
    const cur = await this.prisma.homeSectionItem.findUnique({ where: { id }, include: { section: { select: { type: true } } } });
    if (!cur) throw apiError(404, 'NOT_FOUND', 'Item not found');
    const data: Prisma.HomeSectionItemUpdateInput = defined({
      ...this.itemFields(b), isVisible: flag(b.isVisible, 'isVisible'),
      data: b.data === undefined ? undefined : (cleanData(cur.section.type as SectionTypeName, b.data) as Prisma.InputJsonValue),
    });
    const row = await this.prisma.homeSectionItem.update({ where: { id }, data });
    await this.audit.log({ actorId: u.id, action: 'home.item.update', entityType: 'HomeSectionItem', entityId: id, before: { title: cur.titleEn, visible: cur.isVisible }, after: { title: row.titleEn, visible: row.isVisible } });
    return itemOut(row, true);
  }

  async deleteItem(u: AuthUser, id: number) {
    const cur = await this.prisma.homeSectionItem.findUnique({ where: { id } });
    if (!cur) throw apiError(404, 'NOT_FOUND', 'Item not found');
    await this.prisma.homeSectionItem.delete({ where: { id } });
    await this.audit.log({ actorId: u.id, action: 'home.item.delete', entityType: 'HomeSectionItem', entityId: id, before: { sectionId: cur.sectionId, title: cur.titleEn } });
    return { ok: true };
  }

  async reorderItems(u: AuthUser, sectionId: number, raw: unknown) {
    const ids = this.ids(asBody(raw).ids);
    const existing = await this.prisma.homeSectionItem.findMany({ where: { sectionId }, select: { id: true } });
    this.samePeople(ids, existing.map((e) => e.id));
    await this.prisma.$transaction(ids.map((id, position) => this.prisma.homeSectionItem.update({ where: { id }, data: { position } })));
    await this.audit.log({ actorId: u.id, action: 'home.item.reorder', entityType: 'HomeSection', entityId: sectionId, after: { ids } });
    return { ok: true };
  }

  /** Replaces the working copy with the page that came with the project. Visitors see it only after it is published. */
  async reset(u: AuthUser, raw: unknown) {
    if (asBody(raw).confirm !== 'RESET') throw apiError(400, 'CONFIRM_REQUIRED', 'Send {"confirm":"RESET"} to replace the whole home page with the original one');
    await this.ensureSnapshot();
    await applyHomeDefaults(this.prisma, { force: true });
    await this.audit.log({ actorId: u.id, action: 'home.reset', entityType: 'HomeSection' });
    return { ok: true, status: await this.status() };
  }
}
