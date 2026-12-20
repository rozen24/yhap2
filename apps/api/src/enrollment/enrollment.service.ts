import { Injectable } from '@nestjs/common';
import { Prisma } from '../generated/prisma/client';
import { EnrollmentStatus } from '../generated/prisma/enums';
import { PrismaService } from '../prisma/prisma.service';
import { apiError } from '../common/errors';

export type Tx = Prisma.TransactionClient;

export const isUniqueViolation = (e: unknown) => (e as { code?: string })?.code === 'P2002';

@Injectable()
export class EnrollmentService {
  constructor(private readonly prisma: PrismaService) {}

  /** Lessons learners can currently see in a course. */
  visibleLessonWhere(courseId: number): Prisma.LessonWhereInput {
    return { publishedVersion: { not: null }, module: { courseId, status: 'PUBLISHED' } };
  }

  async publishedCourse(slug: string) {
    const course = await this.prisma.course.findFirst({ where: { slug, status: 'PUBLISHED' } });
    if (!course) throw apiError(404, 'COURSE_NOT_FOUND', 'This course is not available');
    return course;
  }

  /** Creates the enrollment on first use (safe to call repeatedly and concurrently). */
  async ensure(userId: string, courseId: number) {
    const found = await this.prisma.enrollment.findUnique({ where: { userId_courseId: { userId, courseId } } });
    if (found) return found;
    try {
      return await this.prisma.$transaction(async (tx) => {
        const e = await tx.enrollment.create({ data: { userId, courseId } });
        await tx.enrollmentEvent.create({ data: { enrollmentId: e.id, userId, fromStatus: null, toStatus: 'ENROLLED' } });
        return e;
      });
    } catch (e) {
      if (isUniqueViolation(e)) return this.prisma.enrollment.findUniqueOrThrow({ where: { userId_courseId: { userId, courseId } } });
      throw e;
    }
  }

  /** Moves an enrollment to a new status and records the event used by the funnel report. */
  async transition(
    tx: Tx,
    e: { id: string; userId: string; status: EnrollmentStatus },
    to: EnrollmentStatus,
    patch: Prisma.EnrollmentUpdateInput = {},
  ) {
    const updated = await tx.enrollment.update({ where: { id: e.id }, data: { ...patch, status: to } });
    await tx.enrollmentEvent.create({ data: { enrollmentId: e.id, userId: e.userId, fromStatus: e.status, toStatus: to } });
    return updated;
  }
}
