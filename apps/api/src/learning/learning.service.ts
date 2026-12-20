import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { EnrollmentService } from '../enrollment/enrollment.service';
import { ModuleAccessService } from '../enrollment/module-access.service';
import { CertificatesService } from '../certificates/certificates.service';
import { apiError } from '../common/errors';

@Injectable()
export class LearningService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly enrollments: EnrollmentService,
    private readonly access: ModuleAccessService,
    private readonly certs: CertificatesService,
  ) {}

  async enroll(userId: string, slug: string) {
    const course = await this.enrollments.publishedCourse(slug);
    return this.enrollments.ensure(userId, course.id);
  }

  async overview(userId: string, slug: string) {
    const course = await this.enrollments.publishedCourse(slug);
    const visible = this.enrollments.visibleLessonWhere(course.id);
    const [enrollment, order, rows, certificates] = await Promise.all([
      this.prisma.enrollment.findUnique({ where: { userId_courseId: { userId, courseId: course.id } } }),
      this.prisma.lesson.findMany({ where: visible, select: { id: true }, orderBy: [{ module: { position: 'asc' } }, { position: 'asc' }] }),
      this.prisma.lessonProgress.findMany({ where: { userId, lesson: visible }, select: { lessonId: true, status: true } }),
      this.prisma.certificate.findMany({ where: { userId, enrollment: { courseId: course.id } }, select: { id: true, serial: true, type: true, status: true, issuedAt: true, expiresAt: true } }),
    ]);
    const status = new Map(rows.map((r) => [r.lessonId, r.status]));
    const next = order.find((l) => status.get(l.id) !== 'COMPLETED');
    return {
      course: { id: course.id, slug: course.slug, passMarkPercent: course.passMarkPercent, validityMonths: course.validityMonths },
      moduleStates: await this.access.states(userId, course.id),
      enrollment: enrollment && {
        id: enrollment.id, status: enrollment.status, completedLessons: enrollment.completedLessons, lastLessonId: enrollment.lastLessonId,
        enrolledAt: enrollment.enrolledAt, startedAt: enrollment.startedAt, completedAt: enrollment.completedAt, passedAt: enrollment.passedAt,
        oathTakenAt: enrollment.oathTakenAt, certifiedAt: enrollment.certifiedAt, expiresAt: enrollment.expiresAt,
      },
      totalLessons: order.length,
      nextLessonId: next?.id ?? null,
      lessons: Object.fromEntries(rows.map((r) => [r.lessonId, r.status])),
      canTakeOath: enrollment?.status === 'PASSED',
      certificates,
    };
  }

  private async visibleLesson(userId: string, lessonId: number) {
    const lesson = await this.prisma.lesson.findFirst({
      where: { id: lessonId, publishedVersion: { not: null }, module: { status: 'PUBLISHED', course: { status: 'PUBLISHED' } } },
      include: { module: { select: { courseId: true } } },
    });
    if (!lesson) throw apiError(404, 'LESSON_NOT_FOUND', 'Lesson not found');
    await this.access.assertOpen(userId, lesson.module.courseId, lesson.moduleId);
    return lesson;
  }

  /** Learner opened a lesson: remember where they are and start the course clock on the first open. */
  async open(userId: string, lessonId: number) {
    const lesson = await this.visibleLesson(userId, lessonId);
    const courseId = lesson.module.courseId;
    const enrollment = await this.enrollments.ensure(userId, courseId);
    await this.prisma.$transaction(async (tx) => {
      await tx.lessonProgress.upsert({
        where: { userId_lessonId: { userId, lessonId } },
        create: { userId, lessonId },
        update: { lastOpenedAt: new Date() },
      });
      if (enrollment.status === 'ENROLLED') {
        await this.enrollments.transition(tx, enrollment, 'IN_PROGRESS', { startedAt: new Date(), lastLessonId: lessonId });
      } else {
        await tx.enrollment.update({ where: { id: enrollment.id }, data: { lastLessonId: lessonId } });
      }
    });
    return { lessonId, status: 'IN_PROGRESS' as const };
  }

  async complete(userId: string, lessonId: number) {
    const lesson = await this.visibleLesson(userId, lessonId);
    const courseId = lesson.module.courseId;
    const enrollment = await this.enrollments.ensure(userId, courseId);
    const visible = this.enrollments.visibleLessonWhere(courseId);
    return this.prisma.$transaction(async (tx) => {
      const now = new Date();
      await tx.lessonProgress.upsert({
        where: { userId_lessonId: { userId, lessonId } },
        create: { userId, lessonId, status: 'COMPLETED', completedAt: now },
        update: { status: 'COMPLETED', completedAt: now, lastOpenedAt: now },
      });
      const [done, total] = await Promise.all([
        tx.lessonProgress.count({ where: { userId, status: 'COMPLETED', lesson: visible } }),
        tx.lesson.count({ where: visible }),
      ]);
      let current = await tx.enrollment.update({ where: { id: enrollment.id }, data: { completedLessons: done, lastLessonId: lessonId } });
      if (current.status === 'ENROLLED') {
        current = await this.enrollments.transition(tx, current, 'IN_PROGRESS', { startedAt: now });
      }
      if (total > 0 && done >= total && current.status === 'IN_PROGRESS') {
        current = await this.enrollments.transition(tx, current, 'COMPLETED', { completedAt: now });
      }
      return { lessonId, completedLessons: done, totalLessons: total, enrollmentStatus: current.status };
    });
  }

  async takeOath(userId: string, slug: string) {
    const course = await this.enrollments.publishedCourse(slug);
    const e = await this.prisma.enrollment.findUnique({ where: { userId_courseId: { userId, courseId: course.id } } });
    if (!e) throw apiError(409, 'NOT_ELIGIBLE', 'You are not enrolled in this course');
    const cert = await this.certs.completeOath(e.id, 'ONLINE', userId);
    return { status: 'CERTIFIED' as const, certificate: { id: cert.id, serial: cert.serial, type: cert.type, issuedAt: cert.issuedAt, expiresAt: cert.expiresAt } };
  }
}
