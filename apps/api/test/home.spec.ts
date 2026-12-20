import { INestApplication } from '@nestjs/common';
import { applyHomeDefaults } from '../src/home/home.defaults';
import { PrismaService } from '../src/prisma/prisma.service';
import { Client, ORIGIN, client, createApp, geo, registerLearner, staff } from './helpers';

describe('home page admin: menu, header, sections, items, footer, images and the overview', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let admin: Client, editor: Client;

  beforeAll(async () => {
    ({ app, prisma } = await createApp());
    admin = (await staff(app, prisma, 'ADMIN')).c;
    editor = (await staff(app, prisma, 'EDITOR')).c;
    await applyHomeDefaults(prisma, { force: true });
    await prisma.siteSetting.deleteMany({ where: { key: 'home.published' } }); // nothing published yet
  });
  afterAll(() => app.close());

  /** What visitors get right now. */
  const liveNow = async () => (await client(app).get('/public/home').expect(200)).body;
  /** Publishes the working copy first, then returns what visitors get. Most tests check the effect of an edit on the live page. */
  const pub = async () => {
    await admin.post('/admin/home/publish', {}).expect(200);
    return liveNow();
  };
  const tree = async () => (await admin.get('/admin/home').expect(200)).body;

  it('serves the original home page to everyone, without logging in', async () => {
    const res = await client(app).get('/public/home').expect(200);
    expect(res.headers['cache-control']).toMatch(/public/);
    const h = res.body;
    expect(h.site).toMatchObject({ brandTitleEn: 'Young Health Ambassador Program', showLanguageToggle: true, defaultLanguage: 'bn' });
    expect(h.menu.header.map((m: any) => m.labelEn)).toEqual(['Home', 'About', 'Core Pillars', 'Role', 'Eligibility Criteria', 'Join Us', 'Dashboard']);
    expect(h.menu.header[0].url).toBe('/');
    expect(h.sections.map((s: any) => s.type)).toEqual(['HERO', 'TEXT_IMAGE', 'CARDS', 'CARDS', 'CARDS', 'STEPS', 'CTA', 'DASHBOARD', 'CONTACTS']);
    expect(h.footer.map((s: any) => [s.type, s.items.length, s.settings.style])).toEqual([['LOGOS', 6, 'dark'], ['LOGOS', 4, 'light']]);
    const bySlug = (a: string) => h.sections.find((s: any) => s.anchor === a);
    expect(bySlug('hero')).toMatchObject({ titleEn: 'Young **Health Ambassador** Program', imageUrl: '/ambassadors.png' });
    expect(bySlug('pillars').items).toHaveLength(6);
    expect(bySlug('role-details').items[0]).toMatchObject({ accent: '#1CABE2', accent2: '#00C9B1' });
    const steps = bySlug('steps').items;
    expect(steps).toHaveLength(9);
    expect(steps[8].data).toMatchObject({ final: true, badgeEn: 'Course validity: 2 years' });
    expect(bySlug('join').items.map((i: any) => [i.url, i.data.style])).toEqual([['/register', 'primary'], ['/login', 'ghost']]);
    expect(bySlug('helplines').items.map((i: any) => i.data.phone)).toEqual(['16263', '16767', '1098', '109']);
    expect(bySlug('dashboard').items.filter((i: any) => i.data.kind === 'kpi')).toHaveLength(5);
  });

  it('keeps edits as a draft until someone publishes them', async () => {
    const live0 = await liveNow();
    expect((await admin.get('/admin/home/status').expect(200)).body.hasChanges).toBe(false);

    await admin.put('/admin/home/site', { brandTitleEn: 'Draft name' }).expect(200);
    const pillars = (await tree()).sections.find((s: any) => s.anchor === 'pillars');
    const firstTitle = pillars.items[0].titleEn;
    await admin.patch(`/admin/home/items/${pillars.items[0].id}`, { titleEn: 'Draft pillar' }).expect(200);

    const still = await liveNow(); // visitors still get the published page
    expect(still.site.brandTitleEn).toBe('Young Health Ambassador Program');
    expect(still.sections.find((s: any) => s.anchor === 'pillars').items[0].titleEn).toBe(firstTitle);
    expect(still).toEqual(live0);
    expect((await admin.get('/admin/home/status').expect(200)).body.hasChanges).toBe(true);
    expect((await tree()).status).toMatchObject({ hasChanges: true, publishedAt: expect.any(String) });

    const draft = (await admin.get('/admin/home/preview').expect(200)).body; // the preview shows the draft
    expect(draft.site.brandTitleEn).toBe('Draft name');
    expect(draft.sections.find((s: any) => s.anchor === 'pillars').items[0].titleEn).toBe('Draft pillar');
    expect(draft.sections.length).toBe(live0.sections.length);

    const learner = (await registerLearner(app, prisma)).c;
    await client(app).get('/admin/home/preview').expect(401);
    for (const who of [editor, learner]) {
      await who.get('/admin/home/preview').expect(403);
      await who.get('/admin/home/status').expect(403);
      await who.post('/admin/home/publish', {}).expect(403);
      await who.post('/admin/home/discard', {}).expect(403);
    }

    const done = (await admin.post('/admin/home/publish', {}).expect(200)).body; // publishing makes it live
    expect(done).toMatchObject({ hasChanges: false, publishedBy: expect.any(String) });
    expect((await liveNow()).site.brandTitleEn).toBe('Draft name');
    expect((await liveNow()).sections.find((s: any) => s.anchor === 'pillars').items[0].titleEn).toBe('Draft pillar');
    expect(await prisma.auditLog.count({ where: { action: 'home.publish' } })).toBeGreaterThanOrEqual(1);

    await admin.put('/admin/home/site', { brandTitleEn: 'Young Health Ambassador Program' }).expect(200);
    await admin.patch(`/admin/home/items/${pillars.items[0].id}`, { titleEn: firstTitle }).expect(200);
    await pub();
  });

  it('throws unpublished changes away on request, and hidden content survives', async () => {
    await pub();
    const t0 = await tree();
    const hero = t0.sections.find((s: any) => s.anchor === 'hero');
    const secret = (await admin.post('/admin/home/sections', { type: 'RICH_TEXT', anchor: 'secret', isVisible: false, titleEn: 'Secret' }).expect(201)).body;
    await pub();
    expect((await liveNow()).sections.map((s: any) => s.anchor)).not.toContain('secret');

    await admin.patch(`/admin/home/sections/${secret.id}`, { titleEn: 'Secret (edited)' }).expect(200); // a change to something visitors cannot see still counts as a change
    expect((await tree()).status.hasChanges).toBe(true);
    await admin.patch(`/admin/home/sections/${hero.id}`, { isVisible: false }).expect(200);
    await admin.post('/admin/home/menu', { labelBn: 'ক', labelEn: 'Temp', url: '#temp' }).expect(201);
    await admin.put('/admin/home/site', { brandTitleEn: 'Temporary name' }).expect(200);

    const gone = (await admin.post('/admin/home/discard', {}).expect(200)).body;
    expect(gone.hasChanges).toBe(false);
    const t1 = await tree();
    expect(t1.sections.find((s: any) => s.anchor === 'hero').isVisible).toBe(true);
    expect(t1.menu.header.map((m: any) => m.labelEn)).not.toContain('Temp');
    expect(t1.site.brandTitleEn).toBe('Young Health Ambassador Program');
    expect(t1.sections.find((s: any) => s.anchor === 'secret')).toMatchObject({ isVisible: false, titleEn: 'Secret' }); // the hidden section came back as published
    expect(t1.sections).toHaveLength(t0.sections.length + 1);
    expect(await prisma.auditLog.count({ where: { action: 'home.discard' } })).toBeGreaterThanOrEqual(1);

    await admin.del(`/admin/home/sections/${t1.sections.find((s: any) => s.anchor === 'secret').id}`).expect(200);
    await pub();
  });

  it('lets only people with the site permission change anything', async () => {
    const learner = (await registerLearner(app, prisma)).c;
    await client(app).get('/admin/home').expect(401);
    await learner.get('/admin/home').expect(403);
    await editor.get('/admin/home').expect(403);
    await editor.post('/admin/home/menu', { labelBn: 'ক', labelEn: 'A', url: '#about' }).expect(403);
    await editor.post('/admin/home/reset', { confirm: 'RESET' }).expect(403);
    const t = await tree();
    expect(t.sections.length + t.footer.length).toBe(11);
  });

  it('changes the header and checks what it is given', async () => {
    const saved = (await admin.put('/admin/home/site', { brandTitleEn: 'YHAP Bangladesh', showThemeToggle: false, defaultLanguage: 'en', logoUrl: '/api/v1/media/abc' }).expect(200)).body;
    expect(saved).toMatchObject({ brandTitleEn: 'YHAP Bangladesh', showThemeToggle: false, defaultLanguage: 'en', brandTitleBn: 'তরুণ স্বাস্থ্য দূত কর্মসূচি' });
    expect((await pub()).site).toMatchObject({ brandTitleEn: 'YHAP Bangladesh', showThemeToggle: false, logoUrl: '/api/v1/media/abc' });
    expect((await admin.put('/admin/home/site', { logoUrl: 'javascript:alert(1)' }).expect(400)).body.code).toBe('INVALID_IMAGE');
    await admin.put('/admin/home/site', { defaultLanguage: 'fr' }).expect(400);
    await admin.put('/admin/home/site', { brandTitleEn: 'x'.repeat(200) }).expect(400);
    await admin.put('/admin/home/site', { brandTitleEn: 'Young Health Ambassador Program', showThemeToggle: true, defaultLanguage: 'bn', logoUrl: '' }).expect(200);
  });

  it('adds, edits, hides, reorders and deletes menu links, with sub-links', async () => {
    const news = (await admin.post('/admin/home/menu', { labelBn: 'খবর', labelEn: 'News', url: '#news' }).expect(201)).body;
    expect((await pub()).menu.header.at(-1)).toMatchObject({ labelEn: 'News', url: '#news', children: [] });
    expect((await admin.post('/admin/home/menu', { labelBn: 'ক', labelEn: 'Bad', url: 'javascript:alert(1)' }).expect(400)).body.code).toBe('INVALID_LINK');
    await admin.post('/admin/home/menu', { labelBn: 'ক', labelEn: 'Bad', url: '//evil.example' }).expect(400);
    await admin.post('/admin/home/menu', { labelEn: 'No Bengali', url: '#x' }).expect(400);

    const child = (await admin.post('/admin/home/menu', { labelBn: 'আর্কাইভ', labelEn: 'Archive', url: 'https://example.org/archive', newTab: true, parentId: news.id }).expect(201)).body;
    expect((await pub()).menu.header.at(-1).children).toEqual([expect.objectContaining({ labelEn: 'Archive', newTab: true })]);
    const grandchild = await admin.post('/admin/home/menu', { labelBn: 'ক', labelEn: 'Deep', url: '#d', parentId: child.id }).expect(400);
    expect(grandchild.body.code).toBe('INVALID_PARENT');

    await admin.patch(`/admin/home/menu/${news.id}`, { labelEn: 'Latest news' }).expect(200);
    expect((await pub()).menu.header.at(-1).labelEn).toBe('Latest news');
    await admin.patch(`/admin/home/menu/${news.id}`, { isVisible: false }).expect(200);
    expect((await pub()).menu.header.map((m: any) => m.labelEn)).not.toContain('Latest news');
    expect((await tree()).menu.header.at(-1)).toMatchObject({ labelEn: 'Latest news', isVisible: false });
    await admin.patch(`/admin/home/menu/${news.id}`, { isVisible: true }).expect(200);

    const ids = (await tree()).menu.header.map((m: any) => m.id) as number[];
    await admin.post('/admin/home/menu/reorder', { location: 'HEADER', ids: [...ids].reverse() }).expect(200);
    expect((await pub()).menu.header[0].labelEn).toBe('Latest news');
    await admin.post('/admin/home/menu/reorder', { location: 'HEADER', ids: ids.slice(1) }).expect(400); // must list every link

    await admin.del(`/admin/home/menu/${news.id}`).expect(200);
    expect(await prisma.menuItem.count({ where: { id: child.id } })).toBe(0); // sub-links go with their parent
    await admin.del(`/admin/home/menu/${news.id}`).expect(404);
  });

  it('adds a footer menu', async () => {
    await admin.post('/admin/home/menu', { location: 'FOOTER', labelBn: 'যোগাযোগ', labelEn: 'Contact', url: 'mailto:yhap@example.org' }).expect(201);
    const h = await pub();
    expect(h.menu.footer.map((m: any) => m.url)).toEqual(['mailto:yhap@example.org']);
    expect(h.menu.header).toHaveLength(7);
  });

  it('adds, edits, hides, reorders and deletes sections', async () => {
    const draft = (await admin.post('/admin/home/sections', {
      type: 'RICH_TEXT', anchor: 'news', isVisible: false, titleBn: 'সংবাদ', titleEn: 'News', bodyEn: 'First paragraph.\n\nSecond with a [link](https://example.org).',
      settings: { background: 'alt', align: 'center', evil: '<script>' },
    }).expect(201)).body;
    expect(draft).toMatchObject({ type: 'RICH_TEXT', anchor: 'news', isVisible: false, settings: { background: 'alt', align: 'center' } });
    expect(draft.settings.evil).toBeUndefined(); // only known options are kept
    expect((await pub()).sections.map((s: any) => s.anchor)).not.toContain('news');
    expect((await tree()).sections.at(-1).anchor).toBe('news');

    expect((await admin.post('/admin/home/sections', { type: 'RICH_TEXT', anchor: 'news' }).expect(409)).body.code).toBe('ANCHOR_TAKEN');
    expect((await admin.post('/admin/home/sections', { type: 'RICH_TEXT', anchor: 'Bad Anchor' }).expect(400)).body.code).toBe('INVALID_ANCHOR');
    await admin.post('/admin/home/sections', { type: 'BANNER' }).expect(400);
    await admin.post('/admin/home/sections', { type: 'CARDS', area: 'FOOTER' }).expect(400);

    await admin.patch(`/admin/home/sections/${draft.id}`, { isVisible: true, titleEn: 'Latest news' }).expect(200);
    const live = (await pub()).sections;
    expect(live.at(-1)).toMatchObject({ anchor: 'news', titleEn: 'Latest news', bodyEn: expect.stringContaining('[link](https://example.org)') });
    expect((await admin.patch(`/admin/home/sections/${draft.id}`, { anchor: 'hero' }).expect(409)).body.code).toBe('ANCHOR_TAKEN');
    await admin.patch(`/admin/home/sections/${draft.id}`, { anchor: 'news' }).expect(200); // keeping its own anchor is fine
    await admin.patch(`/admin/home/sections/${draft.id}`, { imageUrl: 'data:text/html;base64,AAAA' }).expect(400);

    const ids = (await tree()).sections.map((s: any) => s.id) as number[];
    await admin.post('/admin/home/sections/reorder', { area: 'BODY', ids: [ids.at(-1), ...ids.slice(0, -1)] }).expect(200);
    expect((await pub()).sections[0].anchor).toBe('news');
    await admin.post('/admin/home/sections/reorder', { area: 'BODY', ids: [999999, ...ids.slice(1)] }).expect(400);

    await admin.del(`/admin/home/sections/${draft.id}`).expect(200);
    expect((await pub()).sections.map((s: any) => s.anchor)).not.toContain('news');
  });

  it('manages items: cards, steps, buttons, logos and dashboard numbers', async () => {
    const pillars = (await tree()).sections.find((s: any) => s.anchor === 'pillars');
    const item = (await admin.post(`/admin/home/sections/${pillars.id}/items`, { icon: '🚀', titleBn: 'নতুন', titleEn: 'New pillar', bodyEn: 'Text', accent: '#FF0000', url: '/register' }).expect(201)).body;
    expect(item).toMatchObject({ icon: '🚀', accent: '#FF0000', url: '/register' });
    expect((await pub()).sections.find((s: any) => s.anchor === 'pillars').items).toHaveLength(7);
    expect((await admin.post(`/admin/home/sections/${pillars.id}/items`, { accent: 'red' }).expect(400)).body.code).toBe('INVALID_COLOR');
    await admin.post(`/admin/home/sections/${pillars.id}/items`, { url: 'javascript:alert(1)' }).expect(400);
    await admin.post('/admin/home/sections/999999/items', {}).expect(404);

    await admin.patch(`/admin/home/items/${item.id}`, { titleEn: 'Renamed', isVisible: false }).expect(200);
    expect((await pub()).sections.find((s: any) => s.anchor === 'pillars').items).toHaveLength(6); // hidden items stay off the page
    expect((await tree()).sections.find((s: any) => s.anchor === 'pillars').items).toHaveLength(7); // but the editor still lists them

    const ids = (await tree()).sections.find((s: any) => s.anchor === 'pillars').items.map((i: any) => i.id) as number[];
    await admin.post(`/admin/home/sections/${pillars.id}/items/reorder`, { ids: [...ids].reverse() }).expect(200);
    expect((await tree()).sections.find((s: any) => s.anchor === 'pillars').items[0].id).toBe(ids.at(-1));
    await admin.del(`/admin/home/items/${item.id}`).expect(200);

    // extras are cleaned according to the kind of section
    const dash = (await tree()).sections.find((s: any) => s.anchor === 'dashboard');
    const kpi = (await admin.post(`/admin/home/sections/${dash.id}/items`, {
      icon: '🎓', titleEn: 'Certified ambassadors', data: { kind: 'kpi', source: 'live', metric: 'certified', color: 'purple', value: '1', evil: '<script>', metricX: 1 },
    }).expect(201)).body;
    expect(kpi.data).toEqual({ kind: 'kpi', source: 'live', metric: 'certified', color: 'purple', value: '1', sub: '' });
    const chart = (await admin.post(`/admin/home/sections/${dash.id}/items`, { titleEn: 'By division', data: { kind: 'chart', chart: 'division', source: 'manual', rows: [{ label: 'Dhaka', value: '10' }, { label: '', value: 5 }, { label: 'Sylhet', value: 'abc' }] } }).expect(201)).body;
    expect(chart.data.rows).toEqual([{ label: 'Dhaka', value: 10 }, { label: 'Sylhet', value: 0 }]);
    const helplines = (await tree()).sections.find((s: any) => s.anchor === 'helplines');
    const call = (await admin.post(`/admin/home/sections/${helplines.id}/items`, { titleEn: 'Line', url: 'tel:999', data: { phone: ' 999 (call) ' } }).expect(201)).body;
    expect(call.data).toEqual({ phone: '999' });
  });

  it('edits the footer blocks', async () => {
    const footer = (await tree()).footer;
    expect(footer).toHaveLength(2);
    const logo = (await admin.post(`/admin/home/sections/${footer[0].id}/items`, { imageUrl: '/api/v1/media/some-id', imageAlt: 'New partner', url: 'https://example.org' }).expect(201)).body;
    expect((await pub()).footer[0].items).toHaveLength(7);
    await admin.patch(`/admin/home/sections/${footer[0].id}`, { titleEn: 'With the support of', settings: { style: 'light' } }).expect(200);
    expect((await pub()).footer[0]).toMatchObject({ titleEn: 'With the support of', settings: { style: 'light' } });
    const added = (await admin.post('/admin/home/sections', { area: 'FOOTER', type: 'LOGOS', titleEn: 'Third row', settings: { style: 'dark' } }).expect(201)).body;
    expect((await pub()).footer).toHaveLength(3);
    await admin.post('/admin/home/sections/reorder', { area: 'FOOTER', ids: [added.id, ...footer.map((f: any) => f.id)] }).expect(200);
    expect((await pub()).footer[0].titleEn).toBe('Third row');
    await admin.del(`/admin/home/items/${logo.id}`).expect(200);
  });

  it('keeps an image library: upload, search, use and delete', async () => {
    const png = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.alloc(40)]);
    const up = await admin.agent.post('/api/v1/admin/media').set('Origin', ORIGIN).attach('file', png, { filename: 'Partner Logo.png', contentType: 'image/png' }).expect(201);
    expect(up.body.url).toBe(`/api/v1/media/${up.body.id}`);
    const all = (await admin.get('/admin/media/library').expect(200)).body;
    expect(all.total).toBeGreaterThanOrEqual(1);
    expect(all.items.find((m: any) => m.id === up.body.id)).toMatchObject({ url: up.body.url, originalName: 'Partner Logo.png', mimeType: 'image/png' });
    expect((await admin.get('/admin/media/library?search=partner%20logo').expect(200)).body.items.map((m: any) => m.id)).toContain(up.body.id);
    expect((await admin.get('/admin/media/library?search=nothing-like-this').expect(200)).body.items).toHaveLength(0);
    await client(app).get(up.body.url.replace('/api/v1', '')).expect(200); // public, so the home page can show it
    await editor.del(`/admin/media/${up.body.id}`).expect(403);
    await admin.del(`/admin/media/${up.body.id}`).expect(200);
    await client(app).get(up.body.url.replace('/api/v1', '')).expect(404);
  });

  it('shows each person the part of the overview their role allows', async () => {
    const a = (await admin.get('/admin/overview').expect(200)).body;
    expect(a.me.roles).toContain('ADMIN');
    expect(a.system.database).toBe('ok');
    expect(a.learners.funnel).toHaveProperty('registered');
    expect(a.learners.scopedToRegion).toBe(false);
    expect(a.users).toMatchObject({ learners: expect.any(Number), staff: expect.any(Array) });
    expect(a.content.lessons).toBeDefined();
    expect(a.learning.moduleQuiz).toHaveProperty('attempts');
    expect(a.certificates).toHaveProperty('total');
    expect(a.home.sections.total).toBe(await prisma.homeSection.count());
    expect(a.home.items).toBe(await prisma.homeSectionItem.count());
    expect(typeof a.home.unpublished).toBe('boolean');
    expect(a.home.publishedAt).toEqual(expect.any(String));
    expect(a.recent.audit[0]).toHaveProperty('action');

    const e = (await editor.get('/admin/overview').expect(200)).body;
    expect(e.content).toBeDefined();
    expect(e.home).toBeUndefined();
    expect(e.learners).toBeUndefined();
    expect(e.certificates).toBeUndefined();

    const sylhet = await geo(prisma, 'Sylhet');
    const coordinator = (await staff(app, prisma, 'COORDINATOR', { scopeType: 'DIVISION', scopeGeoId: sylhet.divisionId })).c;
    const c = (await coordinator.get('/admin/overview').expect(200)).body;
    expect(c.learners.scopedToRegion).toBe(true);
    expect(c.learning).toBeUndefined(); // organisation-wide numbers are not shown to a regional role
    expect(c.home).toBeUndefined();
    expect(c.content).toBeUndefined();

    const learner = (await registerLearner(app, prisma)).c;
    await learner.get('/admin/overview').expect(403);
    await client(app).get('/admin/overview').expect(401);
  });

  it('puts the original home page back, and records it', async () => {
    expect((await admin.post('/admin/home/reset', {}).expect(400)).body.code).toBe('CONFIRM_REQUIRED');
    await pub();
    expect((await liveNow()).menu.footer).toHaveLength(1); // the footer link added earlier is live
    const reset = (await admin.post('/admin/home/reset', { confirm: 'RESET' }).expect(200)).body;
    expect(reset.status.hasChanges).toBe(true); // the original page is now the draft
    expect((await liveNow()).menu.footer).toHaveLength(1); // visitors still see the published page
    const h = await pub();
    expect(h.sections).toHaveLength(9);
    expect(h.footer.map((f: any) => f.items.length)).toEqual([6, 4]);
    expect(h.menu.header).toHaveLength(7);
    expect(h.menu.footer).toHaveLength(0);
    expect(h.site.brandTitleEn).toBe('Young Health Ambassador Program');
    expect(await prisma.auditLog.count({ where: { action: 'home.reset' } })).toBeGreaterThanOrEqual(1);
    expect(await prisma.auditLog.count({ where: { action: 'home.section.create' } })).toBeGreaterThanOrEqual(2);
  });
});
