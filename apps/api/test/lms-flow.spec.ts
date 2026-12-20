import { INestApplication } from '@nestjs/common';
import { PrismaService } from '../src/prisma/prisma.service';
import { Client, client, createApp, geo, registerLearner, staff } from './helpers';

const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64');
const opt = (en: string, isCorrect = false) => ({ textBn: `${en}-bn`, textEn: en, isCorrect });
const QUESTIONS = [
  { type: 'SINGLE_CHOICE', textBn: 'প্রশ্ন ১', textEn: 'Q1', explanationEn: 'because', options: [opt('A', true), opt('B'), opt('C')] },
  { type: 'MULTI_CHOICE', textBn: 'প্রশ্ন ২', textEn: 'Q2', options: [opt('A', true), opt('B', true), opt('C'), opt('D')] },
  { type: 'TRUE_FALSE', textBn: 'প্রশ্ন ৩', textEn: 'Q3', options: [opt('True', true), opt('False')] },
];

describe('the learner journey and the people who run it', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let admin: Client, editor: Client, superAdmin: Client, analyst: Client, adminId: string;
  const slug = 'journey';
  let courseId: number;
  let lessons: number[] = [];
  let moduleIds: number[] = [];
  let assessmentId: number;

  beforeAll(async () => {
    ({ app, prisma } = await createApp());
    const a = await staff(app, prisma, 'ADMIN');
    admin = a.c; adminId = a.user.id;
    editor = (await staff(app, prisma, 'EDITOR')).c;
    superAdmin = (await staff(app, prisma, 'SUPER_ADMIN')).c;
    analyst = (await staff(app, prisma, 'ANALYST')).c;
  });
  afterAll(() => app.close());

  describe('content: editors write, admins publish', () => {
    it('creates a course, modules and lessons and cleans the HTML', async () => {
      courseId = (await editor.post('/admin/courses', { slug, titleBn: 'কোর্স', titleEn: 'Journey course', passMarkPercent: 60, validityMonths: 24 }).expect(201)).body.id;
      moduleIds = [];
      for (const n of [1, 2]) moduleIds.push((await editor.post('/admin/modules', { courseId, titleBn: `মডিউল ${n}`, titleEn: `Module ${n}` }).expect(201)).body.id);
      lessons = [];
      const bodies = ['<h2 class="bn">এক</h2><p class="en">One</p>', '<p class="bn">দুই</p><p class="en">Two</p>', '<p class="bn">তিন</p><script>alert(1)</script><img src="x" onerror="boom()">'];
      for (const [i, bodyEn] of bodies.entries()) {
        const r = await editor.post('/admin/lessons', { moduleId: moduleIds[i === 2 ? 1 : 0], titleBn: `পাঠ ${i + 1}`, titleEn: `Lesson ${i + 1}`, bodyBn: bodies[i], bodyEn }).expect(201);
        lessons.push(r.body.id);
      }
      const got = (await editor.get(`/admin/lessons/${lessons[2]}`).expect(200)).body;
      expect(got.bodyEn).not.toMatch(/script|onerror/);
      expect(got.position).toBe(1);
      expect((await editor.get(`/admin/courses/${courseId}/tree`).expect(200)).body.modules.map((m: any) => m.lessons.length)).toEqual([2, 1]);
    });

    it('keeps revisions and lets an editor roll back', async () => {
      const id = lessons[0];
      const v2 = (await editor.patch(`/admin/lessons/${id}`, { bodyEn: '<p>Changed</p>', note: 'tweak' }).expect(200)).body;
      expect(v2.version).toBe(2);
      expect((await editor.get(`/admin/lessons/${id}/revisions`).expect(200)).body.map((r: any) => r.version)).toEqual([2, 1]);
      const back = (await editor.post(`/admin/lessons/${id}/revisions/1/restore`).expect(201)).body;
      expect(back.version).toBe(3);
      expect(back.bodyEn).toContain('One');
      expect((await editor.patch(`/admin/lessons/${id}`, { bodyEn: back.bodyEn }).expect(200)).body.version).toBe(3); // no change, no new version
    });

    it('lets only publishers make content live', async () => {
      await editor.post(`/admin/lessons/${lessons[0]}/publish`).expect(403);
      await editor.patch(`/admin/modules/${moduleIds[0]}`, { status: 'PUBLISHED' }).expect(403);
      await editor.patch(`/admin/courses/${courseId}`, { status: 'PUBLISHED' }).expect(403);
      await editor.post(`/admin/lessons/${lessons[0]}/submit`).expect(201);
      await editor.post(`/admin/lessons/${lessons[0]}/submit`).expect(409);
      expect((await admin.post(`/admin/lessons/${lessons[0]}/reject`, { note: 'more detail' }).expect(201)).body.status).toBe('DRAFT');
      const empty = (await editor.post('/admin/lessons', { moduleId: moduleIds[0], titleBn: 'খালি', titleEn: 'Empty' }).expect(201)).body.id;
      expect((await admin.post(`/admin/lessons/${empty}/publish`).expect(400)).body.code).toBe('EMPTY_LESSON');
      await admin.del(`/admin/lessons/${empty}`).expect(200);
    });

    it('hides everything from learners until the course is published', async () => {
      const learner = await registerLearner(app, prisma);
      for (const id of lessons) await admin.post(`/admin/lessons/${id}/publish`).expect(201);
      expect((await client(app).get(`/courses/${slug}/outline`).expect(404)).body.code).toBe('COURSE_NOT_FOUND');
      await learner.c.get(`/lessons/${lessons[0]}?lang=bn`).expect(404);
      for (const id of moduleIds) await admin.patch(`/admin/modules/${id}`, { status: 'PUBLISHED' }).expect(200);
      await admin.patch(`/admin/courses/${courseId}`, { status: 'PUBLISHED' }).expect(200);
      const outline = (await client(app).get(`/courses/${slug}/outline`).expect(200)).body;
      expect(outline.totalLessons).toBe(3);
      expect(outline.modules.map((m: any) => m.lessons.length)).toEqual([2, 1]);
      expect(outline.progress).toBeNull();
    });

    it('keeps showing the published copy while an editor works on a newer draft', async () => {
      const learner = await registerLearner(app, prisma);
      await client(app).get(`/lessons/${lessons[1]}`).expect(401);
      await editor.patch(`/admin/lessons/${lessons[1]}`, { titleEn: 'Lesson 2 (draft title)', bodyEn: '<p>Draft text</p>' }).expect(200);
      const seen = (await learner.c.get(`/lessons/${lessons[1]}?lang=both`).expect(200)).body;
      expect(seen.titleEn).toBe('Lesson 2');
      expect(seen.bodyEn).toContain('Two');
      expect(seen.bodyBn).toContain('দুই');
      expect((await learner.c.get(`/lessons/${lessons[1]}?lang=en`).expect(200)).body.bodyBn).toBeUndefined();
      await learner.c.get(`/lessons/${lessons[1]}?preview=1`).expect(403);
      expect((await editor.get(`/lessons/${lessons[1]}?preview=1&lang=en`).expect(200)).body.bodyEn).toContain('Draft text');
      await admin.post(`/admin/lessons/${lessons[1]}/publish`).expect(201);
      expect((await learner.c.get(`/lessons/${lessons[1]}?lang=en`).expect(200)).body.titleEn).toBe('Lesson 2 (draft title)');
    });

    it('stores uploaded images safely', async () => {
      const up = await editor.agent.post('/api/v1/admin/media').set('Origin', 'http://localhost:3000').attach('file', PNG, { filename: 'dot.png', contentType: 'image/png' }).expect(201);
      const file = await client(app).get(`/media/${up.body.id}`).expect(200);
      expect(file.headers['content-type']).toBe('image/png');
      expect(file.headers['x-content-type-options']).toBe('nosniff');
      const fake = await editor.agent.post('/api/v1/admin/media').set('Origin', 'http://localhost:3000').attach('file', Buffer.from('<script>alert(1)</script>'), { filename: 'x.png', contentType: 'image/png' }).expect(400);
      expect(fake.body.code).toBe('INVALID_FILE');
      const learner = await registerLearner(app, prisma);
      await learner.c.agent.post('/api/v1/admin/media').set('Origin', 'http://localhost:3000').attach('file', PNG, { filename: 'dot.png', contentType: 'image/png' }).expect(403);
    });
  });

  describe('assessment authoring', () => {
    it('validates questions and keeps publishing with the publishers', async () => {
      const bad = [{ ...QUESTIONS[0], options: [opt('A'), opt('B')] }];
      expect((await editor.post('/admin/assessments', { courseId, type: 'FINAL', titleBn: 'শেষ', titleEn: 'Final', questions: bad }).expect(400)).body.code).toBe('INVALID_QUESTION');
      const made = (await editor.post('/admin/assessments', { courseId, type: 'FINAL', titleBn: 'চূড়ান্ত', titleEn: 'Final', passMarkPercent: 60, maxAttempts: 3, questions: QUESTIONS }).expect(201)).body;
      assessmentId = made.id;
      expect(made.questions).toHaveLength(3);
      expect(made.status).toBe('DRAFT');
      await editor.patch(`/admin/assessments/${assessmentId}`, { status: 'PUBLISHED' }).expect(403);
      await admin.patch(`/admin/assessments/${assessmentId}`, { status: 'PUBLISHED' }).expect(200);
      const second = (await editor.post('/admin/assessments', { courseId, type: 'FINAL', titleBn: 'আরেক', titleEn: 'Another final', questions: QUESTIONS }).expect(201)).body;
      expect((await admin.patch(`/admin/assessments/${second.id}`, { status: 'PUBLISHED' }).expect(409)).body.code).toBe('FINAL_EXISTS');
    });
  });

  describe('a learner goes from registration to a verified certificate', () => {
    let learner: Awaited<ReturnType<typeof registerLearner>>;
    let certId: string;
    let code: string;

    it('works through the lessons and unlocks the final assessment', async () => {
      learner = await registerLearner(app, prisma, { name: 'Journey Learner' });
      const list = () => learner.c.get(`/assessments/course/${slug}`).then((r) => r.body[0]);
      expect((await list()).locked).toBe('LESSONS_INCOMPLETE');
      expect((await learner.c.post(`/assessments/${assessmentId}/start`).expect(403)).body.code).toBe('LESSONS_INCOMPLETE');

      await learner.c.post(`/learning/lessons/${lessons[0]}/open`).expect(200);
      expect((await learner.c.get(`/learning/courses/${slug}`).expect(200)).body.enrollment.status).toBe('IN_PROGRESS');
      const first = (await learner.c.post(`/learning/lessons/${lessons[0]}/complete`).expect(200)).body;
      expect(first).toMatchObject({ completedLessons: 1, totalLessons: 3, enrollmentStatus: 'IN_PROGRESS' });
      await learner.c.post(`/learning/lessons/${lessons[0]}/complete`).expect(200); // idempotent
      await learner.c.post(`/learning/lessons/${lessons[1]}/complete`).expect(200);
      const last = (await learner.c.post(`/learning/lessons/${lessons[2]}/complete`).expect(200)).body;
      expect(last).toMatchObject({ completedLessons: 3, enrollmentStatus: 'COMPLETED' });
      const overview = (await learner.c.get(`/learning/courses/${slug}`).expect(200)).body;
      expect(overview.nextLessonId).toBeNull();
      expect((await list()).locked).toBeNull();
      expect((await learner.c.get(`/courses/${slug}/outline`).expect(200)).body.progress.enrollment.completedLessons).toBe(3);
    });

    it('fails, retries and passes the final assessment', async () => {
      const bank = await prisma.question.findMany({ where: { assessmentId }, include: { options: true }, orderBy: { position: 'asc' } });
      const answers = (right: boolean) => bank.map((q) => ({ questionId: q.id, optionIds: q.options.filter((o) => o.isCorrect === right).map((o) => o.id).slice(0, right ? 9 : 1) }));

      const start1 = (await learner.c.post(`/assessments/${assessmentId}/start`).expect(200)).body;
      expect(start1.questions).toHaveLength(3);
      expect(JSON.stringify(start1)).not.toMatch(/isCorrect/);
      const again = (await learner.c.post(`/assessments/${assessmentId}/start`).expect(200)).body;
      expect(again.attemptId).toBe(start1.attemptId); // resumes the open attempt
      const fail = (await learner.c.post(`/assessments/attempts/${start1.attemptId}/submit`, { answers: answers(false) }).expect(200)).body;
      expect(fail).toMatchObject({ passed: false, scorePercent: 0, enrollmentStatus: 'COMPLETED' });
      expect(fail.review.every((r: any) => r.correctOptionIds === undefined)).toBe(true); // final answers stay secret
      expect((await learner.c.post(`/assessments/attempts/${start1.attemptId}/submit`, { answers: [] }).expect(409)).body.code).toBe('ALREADY_SUBMITTED');

      const start2 = (await learner.c.post(`/assessments/${assessmentId}/start`).expect(200)).body;
      expect(start2.attemptId).not.toBe(start1.attemptId);
      const pass = (await learner.c.post(`/assessments/attempts/${start2.attemptId}/submit`, { answers: answers(true) }).expect(200)).body;
      expect(pass).toMatchObject({ passed: true, scorePercent: 100, enrollmentStatus: 'PASSED' });
      expect((await learner.c.post(`/assessments/${assessmentId}/start`).expect(409)).body.code).toBe('ALREADY_PASSED');

      const mine = (await learner.c.get('/certificates/me').expect(200)).body;
      expect(mine).toHaveLength(1);
      expect(mine[0]).toMatchObject({ type: 'COMPLETION', status: 'VALID', holderName: 'Journey Learner', scorePercent: 100 });
      expect(mine[0].serial).toMatch(/^YHAP-\d{4}-\d{6}$/);
    });

    it('stops learners who run out of attempts', async () => {
      const other = await registerLearner(app, prisma);
      for (const id of lessons) await other.c.post(`/learning/lessons/${id}/complete`).expect(200);
      const bank = await prisma.question.findMany({ where: { assessmentId }, include: { options: true } });
      for (let i = 0; i < 3; i++) {
        const s = (await other.c.post(`/assessments/${assessmentId}/start`).expect(200)).body;
        await other.c.post(`/assessments/attempts/${s.attemptId}/submit`, { answers: bank.map((q) => ({ questionId: q.id, optionIds: [q.options.find((o) => !o.isCorrect)!.id] })) }).expect(200);
      }
      expect((await other.c.post(`/assessments/${assessmentId}/start`).expect(403)).body.code).toBe('NO_ATTEMPTS_LEFT');
    });

    it('issues the final certificate after the oath and lets anyone verify it', async () => {
      await learner.c.post(`/learning/courses/${slug}/oath`, { accept: false }).expect(400);
      const oath = (await learner.c.post(`/learning/courses/${slug}/oath`, { accept: true }).expect(200)).body;
      expect(oath.status).toBe('CERTIFIED');
      expect((await learner.c.post(`/learning/courses/${slug}/oath`, { accept: true }).expect(409)).body.code).toBe('ALREADY_CERTIFIED');
      const days = (new Date(oath.certificate.expiresAt).getTime() - new Date(oath.certificate.issuedAt).getTime()) / 86_400_000;
      expect(days).toBeGreaterThan(727);
      expect(days).toBeLessThan(733);

      const certs = (await learner.c.get('/certificates/me').expect(200)).body;
      expect(certs.map((c: any) => c.type).sort()).toEqual(['COMPLETION', 'FINAL']);
      const final = certs.find((c: any) => c.type === 'FINAL');
      certId = final.id; code = final.verificationCode;

      const check = (await client(app).get(`/certificates/verify/${code.toLowerCase()}`).expect(200)).body;
      expect(check).toMatchObject({ valid: true, status: 'VALID', type: 'FINAL', holderName: 'Journey Learner', serial: final.serial });
      expect((await client(app).get('/certificates/verify/NOTACODE12345').expect(404)).body.code).toBe('CERT_NOT_FOUND');
    });

    it('shows the certificate only to its owner and to staff', async () => {
      const html = (await learner.c.get(`/certificates/${certId}/view`).expect(200)).text;
      expect(html).toContain('Journey Learner');
      expect(html).toContain('যুব স্বাস্থ্য দূত সনদ');
      expect(html).toContain('font/woff2;base64'); // Bengali fonts are embedded
      expect(html).toContain(`/verify/${code}`);
      const stranger = await registerLearner(app, prisma);
      await stranger.c.get(`/certificates/${certId}/view`).expect(404);
      await admin.get(`/certificates/${certId}/view`).expect(200);
      await editor.get(`/certificates/${certId}/view`).expect(404);
      expect((await learner.c.get(`/certificates/${certId}/pdf`).expect(501)).body.code).toBe('PDF_UNAVAILABLE'); // no Chrome in the test environment
    });

    it('lets staff revoke a certificate and the public check follows', async () => {
      await editor.post(`/admin/certificates/${certId}/revoke`, { reason: 'issued in error' }).expect(403);
      await admin.post(`/admin/certificates/${certId}/revoke`, { reason: 'issued in error' }).expect(200);
      await admin.post(`/admin/certificates/${certId}/revoke`, { reason: 'again' }).expect(409);
      expect((await client(app).get(`/certificates/verify/${code}`).expect(200)).body).toMatchObject({ valid: false, status: 'REVOKED' });
      const listed = (await admin.get('/admin/certificates?status=REVOKED').expect(200)).body;
      expect(listed.items.some((c: any) => c.id === certId)).toBe(true);
    });

    it('treats an expired certificate as expired without waiting for the nightly job', async () => {
      const other = await registerLearner(app, prisma);
      const e = await prisma.enrollment.create({ data: { userId: other.user.id, courseId, status: 'CERTIFIED', startedAt: new Date(), completedAt: new Date(), passedAt: new Date(), certifiedAt: new Date(), expiresAt: new Date(Date.now() - 1000) } });
      const cert = await prisma.certificate.create({
        data: { serial: 'YHAP-1999-000001', verificationCode: 'EXPIREDCODE1', type: 'FINAL', userId: other.user.id, enrollmentId: e.id, expiresAt: new Date(Date.now() - 1000), snapshot: { holderName: 'Old', courseTitleBn: 'x', courseTitleEn: 'x' } },
      });
      expect((await client(app).get(`/certificates/verify/${cert.verificationCode}`).expect(200)).body).toMatchObject({ valid: false, status: 'EXPIRED' });
    });

    it('records an oath taken in person', async () => {
      const other = await registerLearner(app, prisma);
      for (const id of lessons) await other.c.post(`/learning/lessons/${id}/complete`).expect(200);
      const bank = await prisma.question.findMany({ where: { assessmentId }, include: { options: true } });
      const s = (await other.c.post(`/assessments/${assessmentId}/start`).expect(200)).body;
      await other.c.post(`/assessments/attempts/${s.attemptId}/submit`, { answers: bank.map((q) => ({ questionId: q.id, optionIds: q.options.filter((o) => o.isCorrect).map((o) => o.id) })) }).expect(200);
      const enrollment = await prisma.enrollment.findFirstOrThrow({ where: { userId: other.user.id } });
      await editor.post(`/admin/enrollments/${enrollment.id}/oath`).expect(403);
      await admin.post(`/admin/enrollments/${enrollment.id}/oath`).expect(200);
      const after = await prisma.enrollment.findUniqueOrThrow({ where: { id: enrollment.id } });
      expect(after).toMatchObject({ status: 'CERTIFIED', oathMethod: 'IN_PERSON' });
    });
  });

  describe('roles, regions and reports', () => {
    it('limits a regional coordinator to their own area', async () => {
      await registerLearner(app, prisma, { division: 'Dhaka', name: 'ScopeProbe Dhaka' });
      const sylhet = await registerLearner(app, prisma, { division: 'Sylhet', name: 'ScopeProbe Sylhet' });
      const syl = await geo(prisma, 'Sylhet');
      const bar = await geo(prisma, 'Barishal');
      const coordSylhet = (await staff(app, prisma, 'COORDINATOR', { scopeType: 'DIVISION', scopeGeoId: syl.divisionId })).c;
      const coordBarishal = (await staff(app, prisma, 'COORDINATOR', { scopeType: 'DIVISION', scopeGeoId: bar.divisionId })).c;

      const mine = (await coordSylhet.get('/admin/users?search=ScopeProbe').expect(200)).body;
      expect(mine.items.map((u: any) => u.fullName)).toEqual(['ScopeProbe Sylhet']);
      expect(mine.items[0].phone).toMatch(/^\+8801/); // a coordinator may see contact details
      expect((await coordBarishal.get('/admin/users?search=ScopeProbe').expect(200)).body.total).toBe(0);
      await coordSylhet.get(`/admin/users/${sylhet.user.id}`).expect(200);
      const dhaka = await prisma.user.findFirstOrThrow({ where: { fullName: 'ScopeProbe Dhaka' } });
      await coordSylhet.get(`/admin/users/${dhaka.id}`).expect(404);
      await coordSylhet.patch(`/admin/users/${sylhet.user.id}/status`, { status: 'SUSPENDED' }).expect(403);
      await coordSylhet.get('/admin/users/export.csv').expect(403);
      await coordSylhet.get('/admin/audit').expect(403);
      const stats = (await coordSylhet.get('/admin/stats/dashboard').expect(200)).body;
      expect(stats.funnel.registered === null || stats.funnel.registered >= 1).toBe(true);
      expect(stats.byDivision.filter((d: any) => d.registered !== 0 && d.nameEn !== 'Sylhet')).toEqual([]); // nothing outside Sylhet leaks
    });

    it('gives analysts aggregates without personal details and hides tiny groups', async () => {
      await analyst.get('/admin/users').expect(403);
      await analyst.get(`/admin/users/${adminId}`).expect(403);
      for (let i = 0; i < 6; i++) await registerLearner(app, prisma, { division: 'Rangpur', sex: 'FEMALE', dateOfBirth: '2009-01-15', name: 'Rangpur Girl' });
      for (let i = 0; i < 2; i++) await registerLearner(app, prisma, { division: 'Barishal', sex: 'MALE', dateOfBirth: '2004-01-15', name: 'Barishal Boy' });
      const rangpur = (await geo(prisma, 'Rangpur')).divisionId;
      const barishal = (await geo(prisma, 'Barishal')).divisionId;

      const exact = (await admin.get(`/admin/stats/dashboard?divisionId=${rangpur}&sex=FEMALE&ageGroup=15-19`).expect(200)).body;
      expect(exact.suppressedBelow).toBeNull();
      expect(exact.funnel).toMatchObject({ registered: 6, verified: 6, started: 0, certified: 0 });
      expect(exact.bySex.find((s: any) => s.key === 'FEMALE').registered).toBe(6);
      expect(exact.byAgeGroup.find((a: any) => a.key === '15-19').registered).toBe(6);
      expect(exact.byDivision.find((d: any) => d.nameEn === 'Rangpur').registered).toBe(6);

      const masked = (await analyst.get(`/admin/stats/dashboard?divisionId=${barishal}`).expect(200)).body;
      expect(masked.suppressedBelow).toBe(5);
      expect(masked.funnel.registered).toBeNull();
      expect(masked.byAgeGroup.find((a: any) => a.key === '20-24').registered).toBeNull();
      const visible = (await analyst.get(`/admin/stats/dashboard?divisionId=${rangpur}`).expect(200)).body;
      expect(visible.funnel.registered).toBe(6);

      const csv = (await analyst.get('/admin/stats/crosstab.csv').expect(200)).text;
      expect(csv.split('\n')[0]).toContain('division,division_bn,sex,age_group');
      expect(csv).not.toContain('+8801');
      const certified = (await admin.get('/admin/stats/dashboard').expect(200)).body.funnel;
      expect(certified.certified).toBeGreaterThanOrEqual(2);
      expect(certified.registered).toBeGreaterThanOrEqual(certified.verified);
      expect(certified.verified).toBeGreaterThanOrEqual(certified.started);
      expect(certified.started).toBeGreaterThanOrEqual(certified.completed);
      expect(certified.completed).toBeGreaterThanOrEqual(certified.passed);
      expect(certified.passed).toBeGreaterThanOrEqual(certified.certified);
    });

    it('serves the cached public numbers with small groups hidden', async () => {
      await admin.post('/admin/stats/refresh').expect(200);
      const pub = (await client(app).get('/public/stats').expect(200)).body;
      expect(pub.suppressedBelow).toBe(5);
      expect(pub.totals.registered).toBeGreaterThan(8);
      expect(pub.byDivision).toHaveLength(8);
      expect(JSON.stringify(pub)).not.toMatch(/phone|fullName|email/);
      await editor.post('/admin/stats/refresh').expect(403);
    });

    it('controls who may hand out which role', async () => {
      const target = await registerLearner(app, prisma);
      const syl = await geo(prisma, 'Sylhet');
      await editor.post(`/admin/users/${target.user.id}/roles`, { roleKey: 'ANALYST' }).expect(403);
      await admin.post(`/admin/users/${target.user.id}/roles`, { roleKey: 'ADMIN' }).expect(403);
      await admin.post(`/admin/users/${target.user.id}/roles`, { roleKey: 'LEARNER' }).expect(400);
      expect((await admin.post(`/admin/users/${target.user.id}/roles`, { roleKey: 'EDITOR', scopeType: 'DIVISION', scopeGeoId: syl.divisionId }).expect(400)).body.code).toBe('INVALID_SCOPE');
      expect((await admin.post(`/admin/users/${target.user.id}/roles`, { roleKey: 'COORDINATOR', scopeType: 'DISTRICT', scopeGeoId: syl.divisionId }).expect(400)).body.code).toBe('INVALID_SCOPE');
      await admin.post(`/admin/users/${target.user.id}/roles`, { roleKey: 'COORDINATOR', scopeType: 'DIVISION', scopeGeoId: syl.divisionId }).expect(201);
      const me = (await target.c.get('/auth/me').expect(200)).body;
      expect(me.roles.map((r: any) => r.key).sort()).toEqual(['COORDINATOR', 'LEARNER']);
      expect(me.permissions).toEqual(expect.arrayContaining(['user.read', 'report.view']));
      await target.c.get('/admin/users').expect(200); // takes effect immediately

      await superAdmin.post(`/admin/users/${target.user.id}/roles`, { roleKey: 'ADMIN' }).expect(201);
      const created = (await superAdmin.post('/admin/users', { fullName: 'New Editor', phone: '01799001122', password: 'Strong123', roleKey: 'EDITOR' }).expect(201)).body;
      expect(created.phone).toBe('+8801799001122');
      await client(app).post('/auth/login', { identifier: '01799001122', password: 'Strong123' }).expect(200);
      await admin.post('/admin/users', { fullName: 'Another Admin', phone: '01799001133', password: 'Strong123', roleKey: 'ADMIN' }).expect(403);

      const supers = await prisma.userRole.findMany({ where: { role: { key: 'SUPER_ADMIN' } } });
      expect(supers).toHaveLength(1);
      expect((await superAdmin.del(`/admin/users/${supers[0].userId}/roles/${supers[0].id}`).expect(409)).body.code).toBe('LAST_SUPER_ADMIN');
    });

    it('suspends a learner immediately and records it', async () => {
      const victim = await registerLearner(app, prisma);
      await victim.c.get('/auth/me').expect(200);
      await admin.patch(`/admin/users/${victim.user.id}/status`, { status: 'SUSPENDED', reason: 'test' }).expect(200);
      await victim.c.get('/auth/me').expect(401);
      await victim.c.post('/auth/refresh', {}).expect(401);
      expect((await client(app).post('/auth/login', { identifier: victim.phone, password: 'Passw0rd!x' }).expect(403)).body.code).toBe('ACCOUNT_SUSPENDED');
      await admin.patch(`/admin/users/${adminId}/status`, { status: 'SUSPENDED' }).expect(400);
      const audit = (await admin.get('/admin/audit?limit=100').expect(200)).body;
      const actions = audit.items.map((a: any) => a.action);
      expect(actions).toEqual(expect.arrayContaining(['user.suspend', 'lesson.publish']));
    });

    it('exports learners as a spreadsheet-safe CSV', async () => {
      const csv = (await admin.get('/admin/users/export.csv?search=ScopeProbe').expect(200)).text;
      const rows = csv.replace('\uFEFF', '').trim().split('\n');
      expect(rows[0]).toBe('id,name,phone,email,sex,age_group,division,district,status,registered_at,enrollment_status,completed_lessons');
      expect(rows).toHaveLength(3);
      expect(rows[1]).toMatch(/ScopeProbe/);
    });

    it('lets site managers edit homepage content but keeps certificate settings private', async () => {
      await editor.put('/admin/site/helplines', { value: { items: [] } }).expect(403);
      await admin.put('/admin/site/helplines', { value: { items: [{ nameEn: 'Child Helpline', phone: '1098' }] } }).expect(200);
      expect((await client(app).get('/site/helplines').expect(200)).body.value.items[0].phone).toBe('1098');
      await admin.put('/admin/site/helplines', { value: 'text' }).expect(400);
      await admin.put('/admin/site/certificate', { value: { programmeEn: 'Custom programme' } }).expect(200);
      await client(app).get('/site/certificate').expect(404);
    });
  });
});
