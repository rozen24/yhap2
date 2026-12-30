import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import { AuthUser, can } from '../common/auth-user';
import { apiError } from '../common/errors';
import { sanitizeLessonHtml } from '../common/html';
import { CreateCourseDto, CreateLessonDto, CreateModuleDto, UpdateCourseDto, UpdateLessonDto, UpdateModuleDto } from './dto/content.dto';
import { Prisma } from '../generated/prisma/client';
import { sanitizeHeroLayout } from './hero-layout';

const MAX_REVISIONS = 50;
const heroField = (dto: { heroImageUrl?: string; heroImageUrlEn?: string; heroLayout?: Record<string, unknown> }) => ({
  ...('heroImageUrl' in dto ? { heroImageUrl: dto.heroImageUrl || null } : {}),
  ...('heroImageUrlEn' in dto ? { heroImageUrlEn: dto.heroImageUrlEn || null } : {}),
  ...('heroLayout' in dto ? { heroLayout: sanitizeHeroLayout(dto.heroLayout) ?? Prisma.DbNull } : {}),
});

@Injectable()
export class ContentAdminService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  private needPublish(actor: AuthUser, status?: string) {
    if (status && !can(actor, 'lesson.publish')) throw apiError(403, 'FORBIDDEN', 'Only a publisher can change what is live');
  }

  // ───────── courses ─────────

  listCourses() {
    return this.prisma.course.findMany({
      orderBy: { id: 'asc' },
      include: { _count: { select: { modules: true, enrollments: true } } },
    });
  }

  async tree(courseId: number) {
    const course = await this.prisma.course.findUnique({
      where: { id: courseId },
      include: {
        modules: {
          orderBy: { position: 'asc' },
          include: {
            lessons: {
              orderBy: { position: 'asc' },
              select: { id: true, position: true, titleBn: true, titleEn: true, status: true, version: true, publishedVersion: true, updatedAt: true, widgets: true },
            },
            assessments: {
              where: { type: 'MODULE_QUIZ', NOT: { status: 'ARCHIVED' } },
              take: 1,
              select: { id: true, status: true, _count: { select: { questions: true, attempts: true } } },
            },
          },
        },
      },
    });
    if (!course) throw apiError(404, 'NOT_FOUND', 'Course not found');
    return course;
  }

  async createCourse(actor: AuthUser, dto: CreateCourseDto) {
    if (await this.prisma.course.findUnique({ where: { slug: dto.slug } })) throw apiError(409, 'SLUG_TAKEN', 'This course address is already used');
    const c = await this.prisma.course.create({ data: dto });
    await this.audit.log({ actorId: actor.id, action: 'course.create', entityType: 'Course', entityId: c.id, after: { slug: c.slug } });
    return c;
  }

  async updateCourse(actor: AuthUser, id: number, dto: UpdateCourseDto) {
    this.needPublish(actor, dto.status);
    const before = await this.prisma.course.findUnique({ where: { id } });
    if (!before) throw apiError(404, 'NOT_FOUND', 'Course not found');
    if (dto.slug && dto.slug !== before.slug && (await this.prisma.course.findUnique({ where: { slug: dto.slug } }))) {
      throw apiError(409, 'SLUG_TAKEN', 'This course address is already used');
    }
    const c = await this.prisma.course.update({ where: { id }, data: dto });
    await this.audit.log({ actorId: actor.id, action: 'course.update', entityType: 'Course', entityId: id, before, after: dto });
    return c;
  }

  // ───────── modules ─────────

  async createModule(actor: AuthUser, dto: CreateModuleDto) {
    if (!(await this.prisma.course.findUnique({ where: { id: dto.courseId } }))) throw apiError(404, 'NOT_FOUND', 'Course not found');
    const last = await this.prisma.courseModule.aggregate({ where: { courseId: dto.courseId }, _max: { position: true } });
    const { heroLayout: _heroLayout, ...fields } = dto;
    void _heroLayout;
    const m = await this.prisma.courseModule.create({ data: { ...fields, ...heroField(dto), position: (last._max.position ?? 0) + 1 } });
    await this.audit.log({ actorId: actor.id, action: 'module.create', entityType: 'CourseModule', entityId: m.id, after: { titleEn: m.titleEn } });
    return m;
  }

  async updateModule(actor: AuthUser, id: number, dto: UpdateModuleDto) {
    this.needPublish(actor, dto.status);
    const before = await this.prisma.courseModule.findUnique({ where: { id } });
    if (!before) throw apiError(404, 'NOT_FOUND', 'Module not found');
    const { heroLayout: _heroLayout, ...fields } = dto;
    void _heroLayout;
    const m = await this.prisma.courseModule.update({ where: { id }, data: { ...fields, ...heroField(dto) } });
    await this.audit.log({ actorId: actor.id, action: 'module.update', entityType: 'CourseModule', entityId: id, before: { titleEn: before.titleEn, status: before.status }, after: dto });
    return m;
  }

  async deleteModule(actor: AuthUser, id: number) {
    const used = await this.prisma.lessonProgress.count({ where: { lesson: { moduleId: id } } });
    if (used) throw apiError(409, 'HAS_PROGRESS', 'Learners have already worked in this module. Archive it instead of deleting it.');
    await this.prisma.courseModule.delete({ where: { id } }).catch(() => {
      throw apiError(404, 'NOT_FOUND', 'Module not found');
    });
    await this.audit.log({ actorId: actor.id, action: 'module.delete', entityType: 'CourseModule', entityId: id });
    return { deleted: true };
  }

  async reorderModules(actor: AuthUser, courseId: number, ids: number[]) {
    const mods = await this.prisma.courseModule.findMany({ where: { courseId }, select: { id: true } });
    if (mods.length !== ids.length || !mods.every((m) => ids.includes(m.id))) throw apiError(400, 'INVALID_ORDER', 'The list must contain every module of the course exactly once');
    await this.prisma.$transaction(ids.map((id, i) => this.prisma.courseModule.update({ where: { id }, data: { position: i + 1 } })));
    await this.audit.log({ actorId: actor.id, action: 'module.reorder', entityType: 'Course', entityId: courseId });
    return { ok: true };
  }

  // ───────── lessons ─────────

  async getLesson(id: number) {
    const l = await this.prisma.lesson.findUnique({ where: { id }, include: { module: { select: { id: true, titleBn: true, titleEn: true, courseId: true, status: true } } } });
    if (!l) throw apiError(404, 'NOT_FOUND', 'Lesson not found');
    return l;
  }

  async createLesson(actor: AuthUser, dto: CreateLessonDto) {
    if (!(await this.prisma.courseModule.findUnique({ where: { id: dto.moduleId } }))) throw apiError(404, 'NOT_FOUND', 'Module not found');
    const last = await this.prisma.lesson.aggregate({ where: { moduleId: dto.moduleId }, _max: { position: true } });
    const data = { ...dto, bodyBn: sanitizeLessonHtml(dto.bodyBn), bodyEn: sanitizeLessonHtml(dto.bodyEn) };
    const l = await this.prisma.$transaction(async (tx) => {
      const created = await tx.lesson.create({ data: { ...data, position: (last._max.position ?? 0) + 1, createdById: actor.id, updatedById: actor.id } });
      await tx.lessonRevision.create({
        data: { lessonId: created.id, version: 1, titleBn: created.titleBn, titleEn: created.titleEn, bodyBn: created.bodyBn, bodyEn: created.bodyEn, createdById: actor.id, note: 'Created' },
      });
      return created;
    });
    await this.audit.log({ actorId: actor.id, action: 'lesson.create', entityType: 'Lesson', entityId: l.id, after: { titleEn: l.titleEn } });
    return l;
  }

  async updateLesson(actor: AuthUser, id: number, dto: UpdateLessonDto) {
    const cur = await this.prisma.lesson.findUnique({ where: { id } });
    if (!cur) throw apiError(404, 'NOT_FOUND', 'Lesson not found');
    const { note, ...fields } = dto;
    // Class fields exist (as undefined) on every DTO instance, so keep only what the editor actually sent.
    const next: Record<string, unknown> = Object.fromEntries(Object.entries(fields).filter(([, v]) => v !== undefined));
    if (dto.bodyBn !== undefined) next.bodyBn = sanitizeLessonHtml(dto.bodyBn);
    if (dto.bodyEn !== undefined) next.bodyEn = sanitizeLessonHtml(dto.bodyEn);
    const changed = Object.entries(next).some(([k, v]) => JSON.stringify((cur as Record<string, unknown>)[k]) !== JSON.stringify(v));
    if (!changed) return cur;

    const version = cur.version + 1;
    const updated = await this.prisma.$transaction(async (tx) => {
      const l = await tx.lesson.update({
        where: { id },
        // Editing a lesson sends it back to Draft; learners keep seeing the last published copy.
        data: { ...next, version, updatedById: actor.id, status: cur.status === 'ARCHIVED' ? 'ARCHIVED' : 'DRAFT' },
      });
      await tx.lessonRevision.create({
        data: { lessonId: id, version, titleBn: l.titleBn, titleEn: l.titleEn, bodyBn: l.bodyBn, bodyEn: l.bodyEn, createdById: actor.id, note },
      });
      const old = await tx.lessonRevision.findMany({ where: { lessonId: id }, orderBy: { version: 'desc' }, skip: MAX_REVISIONS, select: { id: true, version: true } });
      const prune = old.filter((r) => r.version !== l.publishedVersion).map((r) => r.id);
      if (prune.length) await tx.lessonRevision.deleteMany({ where: { id: { in: prune } } });
      return l;
    });
    await this.audit.log({ actorId: actor.id, action: 'lesson.update', entityType: 'Lesson', entityId: id, after: { version, fields: Object.keys(next) } });
    return updated;
  }

  async deleteLesson(actor: AuthUser, id: number) {
    const used = await this.prisma.lessonProgress.count({ where: { lessonId: id } });
    if (used) throw apiError(409, 'HAS_PROGRESS', 'Learners have already opened this lesson. Unpublish or archive it instead of deleting it.');
    await this.prisma.lesson.delete({ where: { id } }).catch(() => {
      throw apiError(404, 'NOT_FOUND', 'Lesson not found');
    });
    await this.audit.log({ actorId: actor.id, action: 'lesson.delete', entityType: 'Lesson', entityId: id });
    return { deleted: true };
  }

  async reorderLessons(actor: AuthUser, moduleId: number, ids: number[]) {
    const items = await this.prisma.lesson.findMany({ where: { moduleId }, select: { id: true } });
    if (items.length !== ids.length || !items.every((l) => ids.includes(l.id))) throw apiError(400, 'INVALID_ORDER', 'The list must contain every lesson of the module exactly once');
    await this.prisma.$transaction(ids.map((id, i) => this.prisma.lesson.update({ where: { id }, data: { position: i + 1 } })));
    await this.audit.log({ actorId: actor.id, action: 'lesson.reorder', entityType: 'CourseModule', entityId: moduleId });
    return { ok: true };
  }

  // ───────── workflow ─────────

  async submit(actor: AuthUser, id: number) {
    const l = await this.getLesson(id);
    if (l.status !== 'DRAFT') throw apiError(409, 'INVALID_STATE', 'Only a draft can be sent for review');
    const u = await this.prisma.lesson.update({ where: { id }, data: { status: 'IN_REVIEW' } });
    await this.audit.log({ actorId: actor.id, action: 'lesson.submit', entityType: 'Lesson', entityId: id });
    return u;
  }

  async reject(actor: AuthUser, id: number, note?: string) {
    const l = await this.getLesson(id);
    if (l.status !== 'IN_REVIEW') throw apiError(409, 'INVALID_STATE', 'Only a lesson in review can be sent back');
    const u = await this.prisma.lesson.update({ where: { id }, data: { status: 'DRAFT' } });
    await this.audit.log({ actorId: actor.id, action: 'lesson.reject', entityType: 'Lesson', entityId: id, after: { note } });
    return u;
  }

  async publish(actor: AuthUser, id: number) {
    const l = await this.getLesson(id);
    if (!l.bodyBn.trim() && !l.bodyEn.trim()) throw apiError(400, 'EMPTY_LESSON', 'Add some content before publishing');
    const u = await this.prisma.lesson.update({
      where: { id },
      data: {
        liveTitleBn: l.titleBn, liveTitleEn: l.titleEn, liveBodyBn: l.bodyBn, liveBodyEn: l.bodyEn,
        publishedVersion: l.version, publishedAt: new Date(), status: 'PUBLISHED',
      },
    });
    await this.audit.log({ actorId: actor.id, action: 'lesson.publish', entityType: 'Lesson', entityId: id, after: { version: l.version } });
    return u;
  }

  async unpublish(actor: AuthUser, id: number) {
    await this.getLesson(id);
    const u = await this.prisma.lesson.update({
      where: { id },
      data: { liveTitleBn: null, liveTitleEn: null, liveBodyBn: null, liveBodyEn: null, publishedVersion: null, publishedAt: null, status: 'DRAFT' },
    });
    await this.audit.log({ actorId: actor.id, action: 'lesson.unpublish', entityType: 'Lesson', entityId: id });
    return u;
  }

  revisions(lessonId: number) {
    return this.prisma.lessonRevision.findMany({
      where: { lessonId }, orderBy: { version: 'desc' },
      select: { id: true, version: true, titleBn: true, titleEn: true, note: true, createdById: true, createdAt: true },
    });
  }

  async restoreRevision(actor: AuthUser, lessonId: number, version: number) {
    const rev = await this.prisma.lessonRevision.findUnique({ where: { lessonId_version: { lessonId, version } } });
    if (!rev) throw apiError(404, 'NOT_FOUND', 'Revision not found');
    return this.updateLesson(actor, lessonId, { titleBn: rev.titleBn, titleEn: rev.titleEn, bodyBn: rev.bodyBn, bodyEn: rev.bodyEn, note: `Restored version ${version}` });
  }
}
