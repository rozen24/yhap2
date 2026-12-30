import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { EnrollmentService } from '../enrollment/enrollment.service';
import { ModuleAccessService } from '../enrollment/module-access.service';
import { AuthUser, can } from '../common/auth-user';
import { apiError } from '../common/errors';
import { sanitizeHeroLayout, stripBr, stripBrOrNull } from './hero-layout';

export type Lang = 'bn' | 'en' | 'both';
export const parseLang = (v?: string): Lang => (v === 'en' || v === 'both' ? v : 'bn');

/** What learners see: only published courses, modules and lessons, using the live copy of each lesson. */
@Injectable()
export class CatalogService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly enrollment: EnrollmentService,
    private readonly access: ModuleAccessService,
  ) {}

  async listCourses() {
    const courses = await this.prisma.course.findMany({ where: { status: 'PUBLISHED' }, orderBy: { id: 'asc' } });
    return Promise.all(
      courses.map(async (c) => ({
        id: c.id, slug: c.slug, titleBn: c.titleBn, titleEn: c.titleEn, descriptionBn: c.descriptionBn, descriptionEn: c.descriptionEn,
        validityMonths: c.validityMonths,
        moduleCount: await this.prisma.courseModule.count({ where: { courseId: c.id, status: 'PUBLISHED' } }),
        lessonCount: await this.prisma.lesson.count({ where: this.enrollment.visibleLessonWhere(c.id) }),
      })),
    );
  }

  async outline(slug: string, userId?: string) {
    const course = await this.enrollment.publishedCourse(slug);
    const modules = await this.prisma.courseModule.findMany({
      where: { courseId: course.id, status: 'PUBLISHED' },
      orderBy: { position: 'asc' },
      include: {
        lessons: {
          where: { publishedVersion: { not: null } },
          orderBy: { position: 'asc' },
          select: { id: true, position: true, liveTitleBn: true, liveTitleEn: true, estimatedMinutes: true, widgets: true },
        },
      },
    });
    let progress: unknown = null;
    if (userId) {
      const [enrollment, rows] = await Promise.all([
        this.prisma.enrollment.findUnique({ where: { userId_courseId: { userId, courseId: course.id } } }),
        this.prisma.lessonProgress.findMany({
          where: { userId, lesson: this.enrollment.visibleLessonWhere(course.id) },
          select: { lessonId: true, status: true },
        }),
      ]);
      progress = {
        enrollment: enrollment && { status: enrollment.status, completedLessons: enrollment.completedLessons, lastLessonId: enrollment.lastLessonId },
        lessons: Object.fromEntries(rows.map((r) => [r.lessonId, r.status])),
      };
    }
    return {
      course: { id: course.id, slug: course.slug, titleBn: course.titleBn, titleEn: course.titleEn, descriptionBn: course.descriptionBn, descriptionEn: course.descriptionEn, validityMonths: course.validityMonths },
      totalLessons: modules.reduce((n, m) => n + m.lessons.length, 0),
      modules: modules.map((m) => ({
        id: m.id, position: m.position, icon: m.icon,
        heroImageUrl: m.heroImageUrl, heroImageUrlEn: m.heroImageUrlEn, heroMode: m.heroMode, heroOverlay: m.heroOverlay,
        heroStatShow: m.heroStatShow, heroStatBg: m.heroStatBg, heroStatColor: m.heroStatColor, heroStatX: m.heroStatX, heroStatY: m.heroStatY,
        heroLayout: sanitizeHeroLayout(m.heroLayout),
        titleBn: stripBr(m.titleBn), titleEn: stripBr(m.titleEn),
        descriptionBn: stripBrOrNull(m.descriptionBn), descriptionEn: stripBrOrNull(m.descriptionEn),
        heroTitleBn: m.titleBn, heroTitleEn: m.titleEn, heroDescBn: m.descriptionBn, heroDescEn: m.descriptionEn,
        lessons: m.lessons.map((l) => ({
          id: l.id, position: l.position, titleBn: l.liveTitleBn ?? '', titleEn: l.liveTitleEn ?? '', estimatedMinutes: l.estimatedMinutes, interactive: l.widgets.length > 0,
        })),
      })),
      progress,
    };
  }

  async lesson(actor: AuthUser, id: number, lang: Lang, preview: boolean) {
    const lesson = await this.prisma.lesson.findUnique({ where: { id }, include: { module: { include: { course: true } } } });
    if (!lesson) throw apiError(404, 'LESSON_NOT_FOUND', 'Lesson not found');
    const course = lesson.module.course;
    const live = lesson.publishedVersion !== null && lesson.module.status === 'PUBLISHED' && course.status === 'PUBLISHED';
    if (preview) {
      if (!can(actor, 'content.read_draft')) throw apiError(403, 'FORBIDDEN', 'You do not have permission to preview drafts');
    } else if (!live) {
      throw apiError(404, 'LESSON_NOT_FOUND', 'Lesson not found');
    } else {
      await this.access.assertOpen(actor.id, course.id, lesson.moduleId); // the previous module's quiz must be passed first
    }
    const src = preview
      ? { titleBn: lesson.titleBn, titleEn: lesson.titleEn, bodyBn: lesson.bodyBn, bodyEn: lesson.bodyEn }
      : { titleBn: lesson.liveTitleBn ?? '', titleEn: lesson.liveTitleEn ?? '', bodyBn: lesson.liveBodyBn ?? '', bodyEn: lesson.liveBodyEn ?? '' };

    const order = await this.prisma.lesson.findMany({
      where: this.enrollment.visibleLessonWhere(course.id),
      select: { id: true },
      orderBy: [{ module: { position: 'asc' } }, { position: 'asc' }],
    });
    const idx = order.findIndex((l) => l.id === id);
    const progress = await this.prisma.lessonProgress.findUnique({ where: { userId_lessonId: { userId: actor.id, lessonId: id } }, select: { status: true } });
    return {
      id: lesson.id, moduleId: lesson.moduleId, position: lesson.position, courseSlug: course.slug,
      moduleTitleBn: stripBr(lesson.module.titleBn), moduleTitleEn: stripBr(lesson.module.titleEn),
      titleBn: src.titleBn, titleEn: src.titleEn,
      ...(lang !== 'en' ? { bodyBn: src.bodyBn } : {}), ...(lang !== 'bn' ? { bodyEn: src.bodyEn } : {}),
      widgets: lesson.widgets, estimatedMinutes: lesson.estimatedMinutes, preview,
      prevId: idx > 0 ? order[idx - 1].id : null, nextId: idx >= 0 && idx < order.length - 1 ? order[idx + 1].id : null,
      progress: progress?.status ?? null,
    };
  }
}
