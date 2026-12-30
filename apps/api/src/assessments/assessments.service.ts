import { Injectable } from '@nestjs/common';
import { randomInt } from 'node:crypto';
import { PrismaService } from '../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import { EnrollmentService } from '../enrollment/enrollment.service';
import { MODULE_QUIZ_PASS_PERCENT, ModuleAccessService } from '../enrollment/module-access.service';
import { IdentityService } from '../identity/identity.service';
import { CertificatesService } from '../certificates/certificates.service';
import { AuthUser, can } from '../common/auth-user';
import { apiError } from '../common/errors';
import { seededShuffle } from '../common/util';
import { CreateAssessmentDto, QuestionDto, SubmitDto, UpdateAssessmentDto } from './dto/assessment.dto';
import { stripBr } from '../content/hero-layout';

type FullAssessment = NonNullable<Awaited<ReturnType<AssessmentsService['loadFull']>>>;

const round1 = (n: number) => Math.round(n * 10) / 10;

@Injectable()
export class AssessmentsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly enrollments: EnrollmentService,
    private readonly access: ModuleAccessService,
    private readonly identity: IdentityService,
    private readonly certs: CertificatesService,
  ) {}

  // ───────── admin ─────────

  private validateQuestions(qs: QuestionDto[]) {
    qs.forEach((q, i) => {
      const correct = q.options.filter((o) => o.isCorrect).length;
      if (correct < 1) throw apiError(400, 'INVALID_QUESTION', `Question ${i + 1} needs at least one correct answer`);
      if (q.type !== 'MULTI_CHOICE' && correct !== 1) throw apiError(400, 'INVALID_QUESTION', `Question ${i + 1} must have exactly one correct answer`);
      if (q.type === 'TRUE_FALSE' && q.options.length !== 2) throw apiError(400, 'INVALID_QUESTION', `Question ${i + 1} is true/false and needs exactly two options`);
    });
  }

  private questionData(qs: QuestionDto[]) {
    return qs.map((q, i) => ({
      position: i + 1, type: q.type, textBn: q.textBn, textEn: q.textEn, explanationBn: q.explanationBn, explanationEn: q.explanationEn, points: q.points ?? 1,
      options: { create: q.options.map((o, j) => ({ position: j + 1, textBn: o.textBn, textEn: o.textEn, isCorrect: o.isCorrect })) },
    }));
  }

  private async assertPublishable(actor: AuthUser, a: { id?: number; courseId: number; type: string }, questionCount: number) {
    if (!can(actor, 'lesson.publish')) throw apiError(403, 'FORBIDDEN', 'Only a publisher can make an assessment live');
    if (questionCount < 1) throw apiError(400, 'NO_QUESTIONS', 'Add at least one question before publishing');
    if (a.type === 'FINAL') {
      const other = await this.prisma.assessment.findFirst({ where: { courseId: a.courseId, type: 'FINAL', status: 'PUBLISHED', ...(a.id ? { NOT: { id: a.id } } : {}) } });
      if (other) throw apiError(409, 'FINAL_EXISTS', 'This course already has a published final assessment');
    }
  }

  async create(actor: AuthUser, dto: CreateAssessmentDto) {
    const course = await this.prisma.course.findUnique({ where: { id: dto.courseId } });
    if (!course) throw apiError(404, 'NOT_FOUND', 'Course not found');
    if (dto.type === 'MODULE_QUIZ') {
      if (!dto.moduleId || !(await this.prisma.courseModule.findFirst({ where: { id: dto.moduleId, courseId: dto.courseId } }))) {
        throw apiError(400, 'INVALID_MODULE', 'A module quiz must belong to a module of this course');
      }
      if (await this.prisma.assessment.findFirst({ where: { moduleId: dto.moduleId, type: 'MODULE_QUIZ', NOT: { status: 'ARCHIVED' } } })) {
        throw apiError(409, 'QUIZ_EXISTS', 'This module already has a quiz. Edit it instead.');
      }
    } else if (dto.moduleId) {
      throw apiError(400, 'INVALID_MODULE', 'The final assessment belongs to the course, not a module');
    }
    const questions = dto.questions ?? [];
    this.validateQuestions(questions);
    const status = dto.status ?? 'DRAFT';
    if (status === 'PUBLISHED') await this.assertPublishable(actor, dto, questions.length);
    const { questions: _q, ...rest } = dto;
    const a = await this.prisma.assessment.create({
      data: {
        ...rest,
        // Every module quiz needs 80% and can be retaken as often as the learner likes.
        passMarkPercent: dto.type === 'MODULE_QUIZ' ? MODULE_QUIZ_PASS_PERCENT : (dto.passMarkPercent ?? course.passMarkPercent),
        maxAttempts: dto.type === 'MODULE_QUIZ' ? null : dto.maxAttempts,
        status,
        questions: { create: this.questionData(questions) },
      },
    });
    await this.audit.log({ actorId: actor.id, action: 'assessment.create', entityType: 'Assessment', entityId: a.id, after: { type: a.type, questions: questions.length } });
    return this.adminGet(a.id);
  }

  async update(actor: AuthUser, id: number, dto: UpdateAssessmentDto) {
    const cur = await this.prisma.assessment.findUnique({ where: { id }, include: { _count: { select: { questions: true } } } });
    if (!cur) throw apiError(404, 'NOT_FOUND', 'Assessment not found');
    if (dto.status && dto.status !== cur.status) {
      if (dto.status === 'PUBLISHED') await this.assertPublishable(actor, cur, cur._count.questions);
      else if (!can(actor, 'lesson.publish')) throw apiError(403, 'FORBIDDEN', 'Only a publisher can change what is live');
    }
    if (cur.type === 'MODULE_QUIZ') {
      dto.passMarkPercent = undefined;
      dto.maxAttempts = undefined;
    }
    await this.prisma.assessment.update({ where: { id }, data: dto });
    await this.audit.log({ actorId: actor.id, action: 'assessment.update', entityType: 'Assessment', entityId: id, after: dto });
    return this.adminGet(id);
  }

  async replaceQuestions(actor: AuthUser, id: number, qs: QuestionDto[]) {
    const cur = await this.prisma.assessment.findUnique({ where: { id }, include: { _count: { select: { attempts: true } } } });
    if (!cur) throw apiError(404, 'NOT_FOUND', 'Assessment not found');
    if (cur._count.attempts > 0 && cur.type === 'FINAL') throw apiError(409, 'HAS_ATTEMPTS', 'Learners have already taken this assessment. Archive it and create a new one.');
    this.validateQuestions(qs);
    if (cur.status === 'PUBLISHED' && qs.length === 0) throw apiError(400, 'NO_QUESTIONS', 'A published assessment needs questions');
    // A module quiz can be corrected at any time. Quizzes someone is halfway through end, results already recorded stay.
    if (cur.type === 'MODULE_QUIZ') await this.prisma.attempt.updateMany({ where: { assessmentId: id, status: 'IN_PROGRESS' }, data: { status: 'EXPIRED' } });
    await this.prisma.$transaction([
      this.prisma.question.deleteMany({ where: { assessmentId: id } }),
      this.prisma.assessment.update({ where: { id }, data: { questions: { create: this.questionData(qs) } } }),
    ]);
    await this.audit.log({ actorId: actor.id, action: 'assessment.questions', entityType: 'Assessment', entityId: id, after: { questions: qs.length } });
    return this.adminGet(id);
  }

  async remove(actor: AuthUser, id: number) {
    const n = await this.prisma.attempt.count({ where: { assessmentId: id } });
    if (n) throw apiError(409, 'HAS_ATTEMPTS', 'Learners have taken this assessment. Archive it instead.');
    await this.prisma.assessment.delete({ where: { id } }).catch(() => {
      throw apiError(404, 'NOT_FOUND', 'Assessment not found');
    });
    await this.audit.log({ actorId: actor.id, action: 'assessment.delete', entityType: 'Assessment', entityId: id });
    return { deleted: true };
  }

  adminList(courseId?: number) {
    return this.prisma.assessment.findMany({
      where: courseId ? { courseId } : {}, orderBy: [{ type: 'desc' }, { id: 'asc' }],
      include: { module: { select: { id: true, titleBn: true, titleEn: true } }, _count: { select: { questions: true, attempts: true } } },
    });
  }

  async adminGet(id: number) {
    const a = await this.prisma.assessment.findUnique({
      where: { id },
      include: { questions: { orderBy: { position: 'asc' }, include: { options: { orderBy: { position: 'asc' } } } }, _count: { select: { attempts: true } } },
    });
    if (!a) throw apiError(404, 'NOT_FOUND', 'Assessment not found');
    return a;
  }

  // ───────── learner ─────────

  private async loadFull(id: number) {
    return this.prisma.assessment.findFirst({ where: { id, status: 'PUBLISHED' }, include: { questions: { orderBy: { position: 'asc' }, include: { options: { orderBy: { position: 'asc' } } } } } });
  }

  async listForCourse(userId: string, slug: string) {
    const course = await this.enrollments.publishedCourse(slug);
    const states = await this.access.states(userId, course.id);
    const idGate = await this.identity.gate(userId);
    const [list, enrollment, attempts] = await Promise.all([
      this.prisma.assessment.findMany({
        where: { courseId: course.id, status: 'PUBLISHED' }, orderBy: [{ type: 'desc' }, { id: 'asc' }],
        include: { module: { select: { id: true, titleBn: true, titleEn: true } }, _count: { select: { questions: true } } },
      }),
      this.prisma.enrollment.findUnique({ where: { userId_courseId: { userId, courseId: course.id } } }),
      this.prisma.attempt.findMany({ where: { userId, assessment: { courseId: course.id } }, select: { assessmentId: true, status: true, scorePercent: true, passed: true, id: true, submittedAt: true } }),
    ]);
    return list.map((a) => {
      const mine = attempts.filter((t) => t.assessmentId === a.id);
      const used = mine.filter((t) => t.status !== 'IN_PROGRESS').length;
      const done = enrollment && ['PASSED', 'CERTIFIED', 'EXPIRED'].includes(enrollment.status);
      let locked: string | null = null;
      const ms = a.moduleId ? states.find((x) => x.moduleId === a.moduleId) : undefined;
      if (a.type === 'FINAL') {
        if (done) locked = 'ALREADY_PASSED';
        else if (!enrollment || enrollment.status !== 'COMPLETED') locked = 'LESSONS_INCOMPLETE';
        else if (states.some((x) => !x.cleared)) locked = 'QUIZZES_INCOMPLETE';
        else if (idGate.required && !idGate.approved) locked = 'IDENTITY_REQUIRED';
      } else if (ms?.locked) locked = 'MODULE_LOCKED';
      else if (ms && ms.lessonsDone < ms.lessonsTotal) locked = 'LESSONS_INCOMPLETE';
      if (!locked && a.maxAttempts != null && used >= a.maxAttempts) locked = 'NO_ATTEMPTS_LEFT';
      return {
        id: a.id, type: a.type, titleBn: a.titleBn, titleEn: a.titleEn, instructionsBn: a.instructionsBn, instructionsEn: a.instructionsEn,
        moduleId: a.moduleId, lessonsDone: ms?.lessonsDone ?? null, lessonsTotal: ms?.lessonsTotal ?? null, lockedByModuleId: ms?.lockedByModuleId ?? null,
        module: a.module && { ...a.module, titleBn: stripBr(a.module.titleBn), titleEn: stripBr(a.module.titleEn) }, passMarkPercent: a.passMarkPercent, timeLimitMinutes: a.timeLimitMinutes, maxAttempts: a.maxAttempts,
        questionCount: a.questionsPerAttempt ? Math.min(a.questionsPerAttempt, a._count.questions) : a._count.questions,
        attemptsUsed: used, bestScore: mine.reduce<number | null>((m, t) => (t.scorePercent != null && (m == null || t.scorePercent > m) ? t.scorePercent : m), null),
        passed: mine.some((t) => t.passed === true), inProgressAttemptId: mine.find((t) => t.status === 'IN_PROGRESS')?.id ?? null, locked,
      };
    });
  }

  private payload(a: FullAssessment, attempt: { id: string; startedAt: Date; expiresAt: Date | null; questionIds: number[] }) {
    const byId = new Map(a.questions.map((q) => [q.id, q]));
    return {
      attemptId: attempt.id, startedAt: attempt.startedAt, expiresAt: attempt.expiresAt,
      assessment: { id: a.id, type: a.type, titleBn: a.titleBn, titleEn: a.titleEn, instructionsBn: a.instructionsBn, instructionsEn: a.instructionsEn, passMarkPercent: a.passMarkPercent, timeLimitMinutes: a.timeLimitMinutes },
      questions: attempt.questionIds.flatMap((qid) => {
        const q = byId.get(qid);
        if (!q) return [];
        const opts = a.shuffleOptions && q.type !== 'TRUE_FALSE' ? seededShuffle(q.options, `${attempt.id}:${q.id}`) : q.options;
        return [{ id: q.id, type: q.type, textBn: q.textBn, textEn: q.textEn, points: q.points, options: opts.map((o) => ({ id: o.id, textBn: o.textBn, textEn: o.textEn })) }];
      }),
    };
  }

  async start(userId: string, assessmentId: number) {
    const a = await this.loadFull(assessmentId);
    if (!a) throw apiError(404, 'NOT_FOUND', 'Assessment not found');
    if (a.questions.length === 0) throw apiError(409, 'NO_QUESTIONS', 'This assessment is not ready yet');
    let enrollment = await this.prisma.enrollment.findUnique({ where: { userId_courseId: { userId, courseId: a.courseId } } });
    if (a.type === 'FINAL') {
      if (enrollment && ['PASSED', 'CERTIFIED', 'EXPIRED'].includes(enrollment.status)) throw apiError(409, 'ALREADY_PASSED', 'You have already passed the final assessment');
      if (!enrollment || enrollment.status !== 'COMPLETED') throw apiError(403, 'LESSONS_INCOMPLETE', 'Finish all lessons before the final assessment');
    } else if (!enrollment) {
      enrollment = await this.enrollments.ensure(userId, a.courseId);
    }

    const states = await this.access.states(userId, a.courseId);
    if (a.type === 'FINAL') {
      if (states.some((x) => !x.cleared)) throw apiError(403, 'QUIZZES_INCOMPLETE', 'Pass every module quiz before the final assessment');
      await this.identity.assertForFinal(userId);
    } else {
      const ms = states.find((x) => x.moduleId === a.moduleId);
      if (ms?.locked) throw apiError(403, 'MODULE_LOCKED', 'Pass the quiz of the previous module first', { lockedByModuleId: ms.lockedByModuleId });
      if (ms && ms.lessonsDone < ms.lessonsTotal) {
        throw apiError(403, 'LESSONS_INCOMPLETE', 'Finish every lesson in this module to unlock its quiz', { lessonsDone: ms.lessonsDone, lessonsTotal: ms.lessonsTotal });
      }
    }

    const now = new Date();
    const open = await this.prisma.attempt.findFirst({ where: { userId, assessmentId, status: 'IN_PROGRESS' } });
    if (open) {
      if (open.expiresAt && open.expiresAt.getTime() + 60_000 < now.getTime()) {
        await this.prisma.attempt.update({ where: { id: open.id }, data: { status: 'EXPIRED' } });
      } else {
        return this.payload(a, open);
      }
    }
    if (a.maxAttempts != null) {
      const used = await this.prisma.attempt.count({ where: { userId, assessmentId, NOT: { status: 'IN_PROGRESS' } } });
      if (used >= a.maxAttempts) throw apiError(403, 'NO_ATTEMPTS_LEFT', 'You have used all attempts for this assessment');
    }

    let picked = [...a.questions];
    if (a.questionsPerAttempt && picked.length > a.questionsPerAttempt) {
      for (let i = picked.length - 1; i > 0; i--) {
        const j = randomInt(0, i + 1);
        [picked[i], picked[j]] = [picked[j], picked[i]];
      }
      picked = picked.slice(0, a.questionsPerAttempt).sort((x, y) => x.position - y.position);
    }
    const attempt = await this.prisma.attempt.create({
      data: {
        assessmentId, userId, questionIds: picked.map((q) => q.id),
        expiresAt: a.timeLimitMinutes ? new Date(now.getTime() + a.timeLimitMinutes * 60_000) : null,
        pointsTotal: picked.reduce((n, q) => n + q.points, 0),
      },
    });
    return this.payload(a, attempt);
  }

  async submit(userId: string, attemptId: string, dto: SubmitDto) {
    const attempt = await this.prisma.attempt.findFirst({ where: { id: attemptId, userId }, include: { assessment: true } });
    if (!attempt) throw apiError(404, 'NOT_FOUND', 'Attempt not found');
    if (attempt.status !== 'IN_PROGRESS') throw apiError(409, 'ALREADY_SUBMITTED', 'This attempt was already submitted');
    const now = new Date();
    if (attempt.expiresAt && now.getTime() > attempt.expiresAt.getTime() + 60_000) {
      await this.prisma.attempt.update({ where: { id: attemptId }, data: { status: 'EXPIRED' } });
      throw apiError(409, 'ATTEMPT_EXPIRED', 'Time ran out for this attempt');
    }

    const questions = await this.prisma.question.findMany({ where: { id: { in: attempt.questionIds } }, include: { options: true } });
    const byId = new Map(questions.map((q) => [q.id, q]));
    const given = new Map(dto.answers.map((a) => [a.questionId, new Set(a.optionIds)]));

    let earned = 0;
    let total = 0;
    const graded = attempt.questionIds.flatMap((qid) => {
      const q = byId.get(qid);
      if (!q) return [];
      const valid = new Set(q.options.map((o) => o.id));
      const chosen = [...(given.get(qid) ?? [])].filter((id) => valid.has(id));
      const correctIds = q.options.filter((o) => o.isCorrect).map((o) => o.id);
      const ok = chosen.length === correctIds.length && correctIds.every((id) => chosen.includes(id));
      total += q.points;
      earned += ok ? q.points : 0;
      return [{ q, chosen, correctIds, ok }];
    });
    const scorePercent = total ? round1((earned / total) * 100) : 0;
    const passed = scorePercent >= attempt.assessment.passMarkPercent;

    await this.prisma.$transaction(async (tx) => {
      const won = await tx.attempt.updateMany({
        where: { id: attemptId, status: 'IN_PROGRESS' },
        data: { status: 'SUBMITTED', submittedAt: now, pointsEarned: earned, pointsTotal: total, scorePercent, passed },
      });
      if (won.count === 0) throw apiError(409, 'ALREADY_SUBMITTED', 'This attempt was already submitted');
      await tx.attemptAnswer.createMany({
        data: graded.map((g) => ({ attemptId, questionId: g.q.id, selectedOptionIds: g.chosen, isCorrect: g.ok, pointsAwarded: g.ok ? g.q.points : 0 })),
      });
      if (passed && attempt.assessment.type === 'FINAL') {
        const e = await tx.enrollment.findUnique({ where: { userId_courseId: { userId, courseId: attempt.assessment.courseId } } });
        if (e && e.status === 'COMPLETED') {
          await this.enrollments.transition(tx, e, 'PASSED', { passedAt: now });
          await this.certs.issue(tx, e.id, 'COMPLETION', { scorePercent });
        }
      }
    });
    return this.result(userId, attemptId);
  }

  async result(userId: string, attemptId: string) {
    const attempt = await this.prisma.attempt.findFirst({ where: { id: attemptId, userId }, include: { assessment: true, answers: true } });
    if (!attempt) throw apiError(404, 'NOT_FOUND', 'Attempt not found');
    if (attempt.status === 'IN_PROGRESS') throw apiError(409, 'NOT_SUBMITTED', 'This attempt is still open');
    const reveal = attempt.assessment.type === 'MODULE_QUIZ';
    const questions = await this.prisma.question.findMany({ where: { id: { in: attempt.questionIds } }, include: { options: true } });
    const answers = new Map(attempt.answers.map((a) => [a.questionId, a]));
    const enrollment = await this.prisma.enrollment.findUnique({ where: { userId_courseId: { userId, courseId: attempt.assessment.courseId } }, select: { status: true } });
    return {
      attemptId, assessmentId: attempt.assessmentId, moduleId: attempt.assessment.moduleId, type: attempt.assessment.type, status: attempt.status,
      scorePercent: attempt.scorePercent, passed: attempt.passed, passMarkPercent: attempt.assessment.passMarkPercent,
      pointsEarned: attempt.pointsEarned, pointsTotal: attempt.pointsTotal, submittedAt: attempt.submittedAt,
      enrollmentStatus: enrollment?.status ?? null,
      review: attempt.questionIds.flatMap((qid) => {
        const q = questions.find((x) => x.id === qid);
        const a = answers.get(qid);
        if (!q) return [];
        return [{
          questionId: qid, correct: a?.isCorrect ?? false, selectedOptionIds: a?.selectedOptionIds ?? [],
          ...(reveal ? { correctOptionIds: q.options.filter((o) => o.isCorrect).map((o) => o.id), explanationBn: q.explanationBn, explanationEn: q.explanationEn } : {}),
        }];
      }),
    };
  }
}
