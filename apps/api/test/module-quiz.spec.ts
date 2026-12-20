import { INestApplication } from '@nestjs/common';
import { PrismaService } from '../src/prisma/prisma.service';
import { Client, createApp, registerLearner, staff } from './helpers';

const opt = (en: string, isCorrect = false) => ({ textBn: `${en}-bn`, textEn: en, isCorrect });
const questions = (n: number) =>
  Array.from({ length: n }, (_, i) => ({
    type: 'SINGLE_CHOICE', textBn: `প্রশ্ন ${i + 1}`, textEn: `Question ${i + 1}`, explanationEn: 'because', options: [opt('Right', true), opt('Wrong 1'), opt('Wrong 2')],
  }));

describe('module quizzes: 80% to pass, retake as often as needed, and the next module stays locked until passed', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let admin: Client, editor: Client;
  const slug = 'quiz-course';
  let courseId: number;
  const modules: number[] = [];
  const lessons: number[][] = []; // lessons[module][lesson]
  let quiz1: number, quiz3: number, finalId: number;

  beforeAll(async () => {
    ({ app, prisma } = await createApp());
    admin = (await staff(app, prisma, 'ADMIN')).c;
    editor = (await staff(app, prisma, 'EDITOR')).c;

    courseId = (await admin.post('/admin/courses', { slug, titleBn: 'কুইজ কোর্স', titleEn: 'Quiz course', passMarkPercent: 60 }).expect(201)).body.id;
    for (const [m, count] of [2, 1, 1].entries()) {
      const id = (await admin.post('/admin/modules', { courseId, titleBn: `মডিউল ${m + 1}`, titleEn: `Module ${m + 1}` }).expect(201)).body.id;
      modules.push(id);
      lessons.push([]);
      for (let l = 0; l < count; l++) {
        const lesson = (await admin.post('/admin/lessons', { moduleId: id, titleBn: `পাঠ ${l + 1}`, titleEn: `Lesson ${l + 1}`, bodyBn: '<p>বাংলা</p>', bodyEn: '<p>English</p>' }).expect(201)).body.id;
        await admin.post(`/admin/lessons/${lesson}/publish`).expect(201);
        lessons[m].push(lesson);
      }
      await admin.patch(`/admin/modules/${id}`, { status: 'PUBLISHED' }).expect(200);
    }
    await admin.patch(`/admin/courses/${courseId}`, { status: 'PUBLISHED' }).expect(200);
  });
  afterAll(async () => {
    // other spec files count "the first published course", so leave this one unpublished
    await prisma.course.update({ where: { id: courseId }, data: { status: 'DRAFT' } });
    await app.close();
  });

  /** Starts a quiz and answers `correct` questions right and the rest wrong. */
  const takeQuiz = async (c: Client, assessmentId: number, correct: number) => {
    const bank = await prisma.question.findMany({ where: { assessmentId }, include: { options: true }, orderBy: { position: 'asc' } });
    const start = (await c.post(`/assessments/${assessmentId}/start`).expect(200)).body;
    const answers = bank.map((q, i) => ({ questionId: q.id, optionIds: [q.options.find((o) => o.isCorrect === i < correct)!.id] }));
    return (await c.post(`/assessments/attempts/${start.attemptId}/submit`, { answers }).expect(200)).body;
  };
  const states = async (c: Client) => (await c.get(`/learning/courses/${slug}`).expect(200)).body.moduleStates as any[];
  const completeAll = async (c: Client, ids: number[]) => { for (const id of ids) await c.post(`/learning/lessons/${id}/complete`).expect(200); };

  it('lets editors write a quiz for each module, always at 80% with unlimited attempts, one per module', async () => {
    const made = (await editor.post('/admin/assessments', { courseId, moduleId: modules[0], type: 'MODULE_QUIZ', titleBn: 'মডিউল ১ কুইজ', titleEn: 'Module 1 quiz', passMarkPercent: 50, maxAttempts: 3, questions: questions(5) }).expect(201)).body;
    quiz1 = made.id;
    expect(made).toMatchObject({ passMarkPercent: 80, maxAttempts: null, status: 'DRAFT', moduleId: modules[0] });
    const patched = (await editor.patch(`/admin/assessments/${quiz1}`, { passMarkPercent: 30, maxAttempts: 1, titleEn: 'Module 1 quiz (edited)' }).expect(200)).body;
    expect(patched).toMatchObject({ passMarkPercent: 80, maxAttempts: null, titleEn: 'Module 1 quiz (edited)' });

    expect((await editor.post('/admin/assessments', { courseId, moduleId: modules[0], type: 'MODULE_QUIZ', titleBn: 'আরেক', titleEn: 'Another', questions: questions(2) }).expect(409)).body.code).toBe('QUIZ_EXISTS');
    expect((await editor.post('/admin/assessments', { courseId, type: 'MODULE_QUIZ', titleBn: 'x', titleEn: 'x', questions: questions(1) }).expect(400)).body.code).toBe('INVALID_MODULE');
    await editor.patch(`/admin/assessments/${quiz1}`, { status: 'PUBLISHED' }).expect(403);
    await admin.patch(`/admin/assessments/${quiz1}`, { status: 'PUBLISHED' }).expect(200);

    quiz3 = (await editor.post('/admin/assessments', { courseId, moduleId: modules[2], type: 'MODULE_QUIZ', titleBn: 'মডিউল ৩ কুইজ', titleEn: 'Module 3 quiz', questions: questions(5) }).expect(201)).body.id;
    await admin.patch(`/admin/assessments/${quiz3}`, { status: 'PUBLISHED' }).expect(200);
    finalId = (await editor.post('/admin/assessments', { courseId, type: 'FINAL', titleBn: 'চূড়ান্ত', titleEn: 'Final', questions: questions(2) }).expect(201)).body.id;
    await admin.patch(`/admin/assessments/${finalId}`, { status: 'PUBLISHED' }).expect(200);

    const tree = (await admin.get(`/admin/courses/${courseId}/tree`).expect(200)).body.modules;
    expect(tree.map((m: any) => m.assessments.map((a: any) => [a.status, a._count.questions]))).toEqual([[['PUBLISHED', 5]], [], [['PUBLISHED', 5]]]);
  });

  it('opens the quiz only after every lesson of the module, and holds the next module until the learner scores 80%', async () => {
    const learner = await registerLearner(app, prisma);
    const c = learner.c;
    const summary = async () => (await c.get(`/assessments/course/${slug}`).expect(200)).body.find((a: any) => a.id === quiz1);

    expect(await summary()).toMatchObject({ locked: 'LESSONS_INCOMPLETE', passMarkPercent: 80, maxAttempts: null, lessonsDone: 0, lessonsTotal: 2 });
    const early = await c.post(`/assessments/${quiz1}/start`).expect(403);
    expect(early.body).toMatchObject({ code: 'LESSONS_INCOMPLETE', lessonsDone: 0, lessonsTotal: 2 });
    await c.post(`/learning/lessons/${lessons[0][0]}/complete`).expect(200);
    expect((await summary()).locked).toBe('LESSONS_INCOMPLETE');
    await c.post(`/learning/lessons/${lessons[0][1]}/complete`).expect(200);
    expect((await summary()).locked).toBeNull();

    let s = await states(c);
    expect(s[0]).toMatchObject({ lessonsDone: 2, lessonsTotal: 2, locked: false, cleared: false });
    expect(s[0].quiz).toMatchObject({ id: quiz1, questionCount: 5, passed: false, attemptsUsed: 0, bestScore: null });
    expect(s[1]).toMatchObject({ locked: true, lockedByModuleId: modules[0] });
    expect(s[2]).toMatchObject({ locked: true, lockedByModuleId: modules[0] });

    // The next module is closed everywhere, not just hidden in the menu.
    const blocked = await c.get(`/lessons/${lessons[1][0]}?lang=en`).expect(403);
    expect(blocked.body).toMatchObject({ code: 'MODULE_LOCKED', lockedByModuleId: modules[0] });
    await c.post(`/learning/lessons/${lessons[1][0]}/open`).expect(403);
    await c.post(`/learning/lessons/${lessons[1][0]}/complete`).expect(403);

    const fail = await takeQuiz(c, quiz1, 3); // 3 of 5 = 60%
    expect(fail).toMatchObject({ scorePercent: 60, passed: false, passMarkPercent: 80, type: 'MODULE_QUIZ', moduleId: modules[0] });
    expect(fail.review[0].correctOptionIds).toBeDefined(); // learners see the right answers to learn from them
    await c.get(`/lessons/${lessons[1][0]}`).expect(403);

    const pass = await takeQuiz(c, quiz1, 4); // 4 of 5 = 80%, exactly the pass mark
    expect(pass).toMatchObject({ scorePercent: 80, passed: true });
    expect((await c.get(`/lessons/${lessons[1][0]}?lang=en`).expect(200)).body.titleEn).toBe('Lesson 1');
    await c.post(`/learning/lessons/${lessons[1][0]}/complete`).expect(200);

    s = await states(c);
    expect(s[0]).toMatchObject({ cleared: true, locked: false });
    expect(s[0].quiz).toMatchObject({ passed: true, bestScore: 80, attemptsUsed: 2 });
    expect(s[1]).toMatchObject({ locked: false, cleared: true });
    expect(s[2]).toMatchObject({ locked: false, cleared: false }); // its own quiz is still to do

    const retake = await takeQuiz(c, quiz1, 5); // retaking after passing is allowed and improves the best score
    expect(retake.scorePercent).toBe(100);
    expect((await states(c))[0].quiz).toMatchObject({ bestScore: 100, attemptsUsed: 3 });
  });

  it('lets learners retake a failed quiz as many times as they like', async () => {
    const learner = await registerLearner(app, prisma);
    await completeAll(learner.c, lessons[0]);
    for (let i = 0; i < 6; i++) expect((await takeQuiz(learner.c, quiz1, 0)).passed).toBe(false);
    expect((await states(learner.c))[0].quiz).toMatchObject({ attemptsUsed: 6, passed: false });
    await learner.c.post(`/assessments/${quiz1}/start`).expect(200);
  });

  it('keeps the final assessment closed until every module quiz is passed', async () => {
    const learner = await registerLearner(app, prisma);
    const c = learner.c;
    await completeAll(c, lessons[0]);
    await takeQuiz(c, quiz1, 5);
    await completeAll(c, [lessons[1][0], lessons[2][0]]); // every lesson done; the module 3 quiz is still open
    expect((await c.get(`/learning/courses/${slug}`).expect(200)).body.enrollment.status).toBe('COMPLETED');

    const list = (await c.get(`/assessments/course/${slug}`).expect(200)).body;
    expect(list.find((a: any) => a.id === finalId).locked).toBe('QUIZZES_INCOMPLETE');
    expect((await c.post(`/assessments/${finalId}/start`).expect(403)).body.code).toBe('QUIZZES_INCOMPLETE');

    expect((await takeQuiz(c, quiz3, 5)).passed).toBe(true);
    const final = await takeQuiz(c, finalId, 2);
    expect(final).toMatchObject({ passed: true, enrollmentStatus: 'PASSED' });
  });

  it('lets an editor correct a quiz after learners have taken it, without undoing anyone\'s pass', async () => {
    const taker = await registerLearner(app, prisma);
    await completeAll(taker.c, lessons[0]);
    const open = (await taker.c.post(`/assessments/${quiz1}/start`).expect(200)).body; // halfway through when the quiz is edited
    const earlier = await registerLearner(app, prisma);
    await completeAll(earlier.c, lessons[0]);
    await takeQuiz(earlier.c, quiz1, 5);

    const edited = (await editor.put(`/admin/assessments/${quiz1}/questions`, { questions: questions(4) }).expect(200)).body;
    expect(edited.questions).toHaveLength(4);
    expect((await prisma.attempt.findUniqueOrThrow({ where: { id: open.attemptId } })).status).toBe('EXPIRED');
    await earlier.c.get(`/lessons/${lessons[1][0]}`).expect(200); // an earlier pass still counts
    expect((await states(earlier.c))[0].quiz).toMatchObject({ passed: true, questionCount: 4 });
    expect((await takeQuiz(taker.c, quiz1, 4)).scorePercent).toBe(100);
  });

  it('opens the way again if a quiz is unpublished', async () => {
    const learner = await registerLearner(app, prisma);
    await learner.c.get(`/lessons/${lessons[1][0]}`).expect(403);
    await admin.patch(`/admin/assessments/${quiz1}`, { status: 'DRAFT' }).expect(200);
    await learner.c.get(`/lessons/${lessons[1][0]}`).expect(200);
    expect((await states(learner.c))[0]).toMatchObject({ quiz: null, cleared: true });
    await admin.patch(`/admin/assessments/${quiz1}`, { status: 'PUBLISHED' }).expect(200);
    await learner.c.get(`/lessons/${lessons[1][0]}`).expect(403);
  });
});
