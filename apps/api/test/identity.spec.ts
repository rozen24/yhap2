import { INestApplication } from '@nestjs/common';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { IdentityService } from '../src/identity/identity.service';
import { PrismaService } from '../src/prisma/prisma.service';
import { Client, ORIGIN, client, createApp, geo, registerLearner, staff } from './helpers';

const png = (fill = 0) => Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.alloc(64, fill)]);
const jpg = () => Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.alloc(64, 7)]);
const webp = () => Buffer.concat([Buffer.from('RIFF'), Buffer.from([0x40, 0, 0, 0]), Buffer.from('WEBP'), Buffer.alloc(40, 1)]);

describe('identity documents: private upload, regional review, deletion after review, and the final-assessment rule', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let identity: IdentityService;
  let admin: Client, editor: Client, coordinator: Client;
  let dhaka: Awaited<ReturnType<typeof registerLearner>>;
  let sylhet: Awaited<ReturnType<typeof registerLearner>>;
  let courseId: number | null = null;

  beforeAll(async () => {
    ({ app, prisma } = await createApp());
    identity = app.get(IdentityService);
    admin = (await staff(app, prisma, 'ADMIN')).c;
    editor = (await staff(app, prisma, 'EDITOR')).c;
    const loc = await geo(prisma, 'Sylhet');
    coordinator = (await staff(app, prisma, 'COORDINATOR', { scopeType: 'DIVISION', scopeGeoId: loc.divisionId })).c;
    dhaka = await registerLearner(app, prisma, { division: 'Dhaka', name: 'Dhaka Learner' });
    sylhet = await registerLearner(app, prisma, { division: 'Sylhet', name: 'Sylhet Learner' });
  });
  afterAll(async () => {
    await prisma.siteSetting.deleteMany({ where: { key: 'identity' } }); // the rule must not leak into other spec files
    if (courseId) await prisma.course.update({ where: { id: courseId }, data: { status: 'DRAFT' } }); // other specs use "the first published course"
    await app.close();
  });

  const send = (c: Client, buf: Buffer | null, o: { docType?: string; docLast4?: string; mime?: string; name?: string } = {}) => {
    let r = c.agent.post('/api/v1/identity').set('Origin', ORIGIN);
    if (o.docType !== '') r = r.field('docType', o.docType ?? 'NATIONAL_ID');
    r = r.field('docLast4', o.docLast4 ?? '4821');
    return buf ? r.attach('file', buf, { filename: o.name ?? 'document.png', contentType: o.mime ?? 'image/png' }) : r;
  };
  const rowOf = (userId: string) => prisma.identityVerification.findFirstOrThrow({ where: { userId }, orderBy: { submittedAt: 'desc' } });
  const onDisk = (key: string | null) => !!key && existsSync(join(identity.dir(), key));

  it('takes a picture of a document from a learner and keeps it in a private folder', async () => {
    expect((await dhaka.c.get('/identity/me').expect(200)).body).toMatchObject({ status: 'NONE', canSubmit: true, requiredForFinal: false, retentionDays: 30 });
    await client(app).get('/identity/me').expect(401);

    expect((await send(dhaka.c, null).expect(400)).body.code).toBe('NO_FILE');
    expect((await send(dhaka.c, Buffer.from('<html>not a picture</html>')).expect(400)).body.code).toBe('INVALID_FILE'); // says png, is not
    expect((await send(dhaka.c, png(), { mime: 'application/pdf', name: 'a.pdf' }).expect(400)).body.code).toBe('INVALID_FILE');
    expect((await send(dhaka.c, png(), { docType: 'LIBRARY_CARD' }).expect(400)).body.code).toBe('INVALID_DOC_TYPE');
    expect((await send(dhaka.c, png(), { docLast4: '12345678' }).expect(400)).body.code).toBe('INVALID_FIELD');
    expect(await prisma.identityVerification.count({ where: { userId: dhaka.user.id } })).toBe(0);

    const first = (await send(dhaka.c, png(1)).expect(201)).body;
    expect(first).toMatchObject({ status: 'PENDING', docType: 'NATIONAL_ID', canSubmit: true });
    const row1 = await rowOf(dhaka.user.id);
    expect(row1).toMatchObject({ docLast4: '4821', mimeType: 'image/png', status: 'PENDING' });
    expect(onDisk(row1.fileKey)).toBe(true);
    expect(row1.fileKey).toMatch(/^[0-9a-f-]{36}\.png$/); // a random name, not the learner's file name
    await client(app).get(`/media/${row1.fileKey}`).expect(404); // no public address points at it

    // a better picture replaces the one that is still waiting
    await send(dhaka.c, jpg(), { docType: 'STUDENT_ID', mime: 'image/jpeg', name: 'card.jpg' }).expect(201);
    expect(await prisma.identityVerification.count({ where: { userId: dhaka.user.id } })).toBe(1);
    const row2 = await rowOf(dhaka.user.id);
    expect(row2).toMatchObject({ docType: 'STUDENT_ID', mimeType: 'image/jpeg' });
    expect(onDisk(row1.fileKey)).toBe(false);
    expect(onDisk(row2.fileKey)).toBe(true);

    // the learner can take it back; it is deleted
    expect((await dhaka.c.del('/identity/pending').expect(200)).body.status).toBe('NONE');
    expect(onDisk(row2.fileKey)).toBe(false);
    expect(await prisma.identityVerification.count({ where: { userId: dhaka.user.id } })).toBe(0);
    await send(dhaka.c, webp(), { mime: 'image/webp', name: 'doc.webp' }).expect(201); // WebP is accepted too
    await send(sylhet.c, png(2)).expect(201);
    expect((await sylhet.c.get('/identity/me').expect(200)).body.status).toBe('PENDING');
  });

  it('shows reviewers only the learners of their own region, and nobody else anything', async () => {
    await client(app).get('/admin/identity').expect(401);
    await dhaka.c.get('/admin/identity').expect(403);
    await editor.get('/admin/identity').expect(403);
    await editor.get('/admin/identity/settings').expect(403);

    const mine = (await coordinator.get('/admin/identity').expect(200)).body;
    expect(mine.items.map((i: any) => i.learner.id)).toEqual([sylhet.user.id]);
    expect(mine.counts).toEqual({ PENDING: 1, APPROVED: 0, REJECTED: 0 });
    expect(mine.items[0]).toMatchObject({ status: 'PENDING', docType: 'NATIONAL_ID', docLast4: '4821', hasFile: true });
    expect(mine.items[0].learner).toMatchObject({ fullName: 'Sylhet Learner', division: { nameEn: 'Sylhet' }, ageWhenSubmitted: expect.any(Number) });

    const all = (await admin.get('/admin/identity').expect(200)).body;
    expect(all.items.map((i: any) => i.learner.id)).toEqual(expect.arrayContaining([dhaka.user.id, sylhet.user.id]));
    expect(all.items[0].submittedAt <= all.items[1].submittedAt).toBe(true); // oldest first, so nobody waits forever

    const dhakaRow = await rowOf(dhaka.user.id);
    await coordinator.get(`/admin/identity/${dhakaRow.id}/file`).expect(404); // another region
    await coordinator.post(`/admin/identity/${dhakaRow.id}/approve`, {}).expect(404);
    expect((await admin.get('/admin/identity?status=APPROVED').expect(200)).body.items).toHaveLength(0);
  });

  it('logs every time a picture is opened, and serves exactly what was sent', async () => {
    const row = await rowOf(sylhet.user.id);
    const before = await prisma.auditLog.count({ where: { action: 'identity.view', entityId: row.id } });
    const res = await coordinator.agent.get(`/api/v1/admin/identity/${row.id}/file`).expect(200);
    expect(res.headers['content-type']).toMatch(/image\/png/);
    expect(res.headers['cache-control']).toMatch(/no-store/);
    expect(res.headers['x-content-type-options']).toBe('nosniff');
    expect(Buffer.compare(res.body, png(2))).toBe(0);
    await admin.get(`/admin/identity/${row.id}/file`).expect(200);
    expect(await prisma.auditLog.count({ where: { action: 'identity.view', entityId: row.id } })).toBe(before + 2);
    await sylhet.c.get(`/admin/identity/${row.id}/file`).expect(403); // not even the owner, through the staff route
    await client(app).get(`/admin/identity/${row.id}/file`).expect(401);
    await admin.get('/admin/identity/does-not-exist/file').expect(404);
  });

  it('approves, or rejects with a reason that tells the learner what to fix', async () => {
    const sy = await rowOf(sylhet.user.id);
    await coordinator.post(`/admin/identity/${sy.id}/approve`, {}).expect(200);
    expect((await sylhet.c.get('/identity/me').expect(200)).body).toMatchObject({ status: 'APPROVED', canSubmit: false });
    expect((await send(sylhet.c, png(3)).expect(409)).body.code).toBe('ALREADY_VERIFIED');
    expect((await coordinator.post(`/admin/identity/${sy.id}/approve`, {}).expect(409)).body.code).toBe('ALREADY_REVIEWED');
    expect(onDisk((await rowOf(sylhet.user.id)).fileKey)).toBe(true); // kept for the review period
    expect(await prisma.auditLog.count({ where: { action: 'identity.approve', entityId: sy.id } })).toBe(1);

    const dh = await rowOf(dhaka.user.id);
    expect((await admin.post(`/admin/identity/${dh.id}/reject`, {}).expect(400)).body.code).toBe('REASON_REQUIRED');
    expect((await admin.post(`/admin/identity/${dh.id}/reject`, { reason: 'x' }).expect(400)).body.code).toBe('REASON_REQUIRED');
    await admin.post(`/admin/identity/${dh.id}/reject`, { reason: 'The photo is blurred, please take it again' }).expect(200);
    const rejected = await rowOf(dhaka.user.id);
    expect(rejected).toMatchObject({ status: 'REJECTED', fileKey: null });
    expect(onDisk(dh.fileKey)).toBe(false); // a rejected picture is deleted at once
    expect((await dhaka.c.get('/identity/me').expect(200)).body).toMatchObject({ status: 'REJECTED', rejectReason: 'The photo is blurred, please take it again', canSubmit: true });
    expect((await admin.get(`/admin/identity/${dh.id}/file`).expect(410)).body.code).toBe('FILE_DELETED');
    expect((await admin.get('/admin/identity?status=REJECTED').expect(200)).body.items[0]).toMatchObject({ rejectReason: expect.stringContaining('blurred'), hasFile: false });

    await send(dhaka.c, png(4)).expect(201); // try again
    expect((await dhaka.c.get('/identity/me').expect(200)).body.status).toBe('PENDING');
  });

  it('does not let a reviewer approve their own document', async () => {
    await send(admin, png(5)).expect(201);
    const own = await prisma.identityVerification.findFirstOrThrow({ where: { status: 'PENDING', user: { fullName: 'ADMIN person' } } });
    expect((await admin.post(`/admin/identity/${own.id}/approve`, {}).expect(403)).body.code).toBe('OWN_SUBMISSION');
    expect((await coordinator.post(`/admin/identity/${own.id}/approve`, {}).expect(404)).body.code).toBe('NOT_FOUND'); // and a coordinator cannot reach it
    await admin.del('/identity/pending').expect(200);
  });

  it('deletes approved pictures after the review period but keeps the decision', async () => {
    expect((await coordinator.get('/admin/identity/settings').expect(200)).body).toEqual({ requiredForFinal: false, retentionDays: 30 });
    await coordinator.put('/admin/identity/settings', { retentionDays: 7 }).expect(403); // only admins change the rules
    expect((await admin.put('/admin/identity/settings', { retentionDays: -1 }).expect(400)).body.code).toBe('INVALID_FIELD');
    await admin.put('/admin/identity/settings', { requiredForFinal: 'yes' }).expect(400);

    const sy = await rowOf(sylhet.user.id);
    expect(await identity.purgeExpired()).toBe(0); // approved just now: not old enough
    expect(onDisk(sy.fileKey)).toBe(true);
    await prisma.identityVerification.update({ where: { id: sy.id }, data: { reviewedAt: new Date(Date.now() - 40 * 86_400_000) } });
    expect(await identity.purgeExpired()).toBe(1);
    const after = await rowOf(sylhet.user.id);
    expect(after).toMatchObject({ status: 'APPROVED', fileKey: null, purgedAt: expect.any(Date) });
    expect(onDisk(sy.fileKey)).toBe(false);
    expect((await sylhet.c.get('/identity/me').expect(200)).body.status).toBe('APPROVED'); // still verified
    expect((await coordinator.get(`/admin/identity/${sy.id}/file`).expect(410)).body.code).toBe('FILE_DELETED');
    expect(await prisma.auditLog.count({ where: { action: 'identity.purge' } })).toBeGreaterThanOrEqual(1);

    // with a retention of 0 days the picture goes the moment it is approved
    await admin.put('/admin/identity/settings', { retentionDays: 0 }).expect(200);
    const third = await registerLearner(app, prisma, { division: 'Sylhet' });
    await send(third.c, png(6)).expect(201);
    const pending = await rowOf(third.user.id);
    await coordinator.post(`/admin/identity/${pending.id}/approve`, {}).expect(200);
    expect(await rowOf(third.user.id)).toMatchObject({ status: 'APPROVED', fileKey: null });
    expect(onDisk(pending.fileKey)).toBe(false);
    await admin.put('/admin/identity/settings', { retentionDays: 30 }).expect(200);
  });

  it('can require an approved identity before the final assessment', async () => {
    // a small course: one lesson and a final assessment
    courseId = (await admin.post('/admin/courses', { slug: 'identity-course', titleBn: 'কোর্স', titleEn: 'Identity course', passMarkPercent: 60 }).expect(201)).body.id;
    const mod = (await admin.post('/admin/modules', { courseId, titleBn: 'মডিউল', titleEn: 'Module' }).expect(201)).body.id;
    const lesson = (await admin.post('/admin/lessons', { moduleId: mod, titleBn: 'পাঠ', titleEn: 'Lesson', bodyBn: '<p>বাংলা</p>', bodyEn: '<p>English</p>' }).expect(201)).body.id;
    await admin.post(`/admin/lessons/${lesson}/publish`).expect(201);
    await admin.patch(`/admin/modules/${mod}`, { status: 'PUBLISHED' }).expect(200);
    await admin.patch(`/admin/courses/${courseId}`, { status: 'PUBLISHED' }).expect(200);
    const opt = (en: string, isCorrect = false) => ({ textBn: `${en}-bn`, textEn: en, isCorrect });
    const final = (await admin.post('/admin/assessments', { courseId, type: 'FINAL', titleBn: 'চূড়ান্ত', titleEn: 'Final', questions: [{ type: 'SINGLE_CHOICE', textBn: 'প্রশ্ন', textEn: 'Question', options: [opt('Right', true), opt('Wrong')] }] }).expect(201)).body.id;
    await admin.patch(`/admin/assessments/${final}`, { status: 'PUBLISHED' }).expect(200);

    const learner = await registerLearner(app, prisma, { division: 'Sylhet' });
    await learner.c.post(`/learning/lessons/${lesson}/complete`).expect(200);
    const summary = async () => ((await learner.c.get('/assessments/course/identity-course').expect(200)).body as any[]).find((a) => a.id === final);

    expect((await summary()).locked).toBeNull(); // the rule is off by default
    await admin.put('/admin/identity/settings', { requiredForFinal: true }).expect(200);
    expect((await summary()).locked).toBe('IDENTITY_REQUIRED');
    expect((await learner.c.post(`/assessments/${final}/start`).expect(403)).body.code).toBe('IDENTITY_REQUIRED');
    expect((await learner.c.get('/identity/me').expect(200)).body.requiredForFinal).toBe(true);

    await send(learner.c, png(8)).expect(201);
    expect((await summary()).locked).toBe('IDENTITY_REQUIRED'); // waiting for review is not enough
    const row = await rowOf(learner.user.id);
    await coordinator.post(`/admin/identity/${row.id}/approve`, {}).expect(200);
    expect((await summary()).locked).toBeNull();
    await learner.c.post(`/assessments/${final}/start`).expect(200);
    await admin.put('/admin/identity/settings', { requiredForFinal: false }).expect(200);
  });

  it('shows reviewers how many documents are waiting', async () => {
    const waiting = await registerLearner(app, prisma, { division: 'Sylhet' });
    await send(waiting.c, png(9)).expect(201);
    const c = (await coordinator.get('/admin/overview').expect(200)).body;
    expect(c.identity).toMatchObject({ pending: expect.any(Number), scopedToRegion: true, oldestPendingAt: expect.any(String) });
    expect(c.identity.pending).toBeGreaterThanOrEqual(1);
    const a = (await admin.get('/admin/overview').expect(200)).body;
    expect(a.identity.scopedToRegion).toBe(false);
    expect(a.identity.pending).toBeGreaterThanOrEqual(c.identity.pending);
    expect((await editor.get('/admin/overview').expect(200)).body.identity).toBeUndefined();
  });
});
