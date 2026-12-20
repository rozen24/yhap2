import { Injectable } from '@nestjs/common';
import { AuthUser, can, isStaff, userScopeWhere } from '../common/auth-user';
import { apiError } from '../common/errors';
import { AnalyticsService } from '../analytics/analytics.service';
import { HomeService } from '../home/home.service';
import { PrismaService } from '../prisma/prisma.service';

const DAY = 86_400_000;
const countBy = (rows: Array<{ status?: string; type?: string; _count: { _all: number } }>, key: 'status' | 'type' = 'status') =>
  Object.fromEntries(rows.map((r) => [String(r[key]), r._count._all])) as Record<string, number>;
const sum = (o: Record<string, number>) => Object.values(o).reduce((a, b) => a + b, 0);
const mask = (name: string) => name.split(/\s+/).map((p, i) => (i === 0 ? p : `${p.charAt(0)}.`)).join(' ');

/** One page that shows every kind of data the LMS holds. Each block appears only if the viewer's role may see it. */
@Injectable()
export class OverviewService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly analytics: AnalyticsService,
    private readonly homeContent: HomeService,
  ) {}

  async overview(u: AuthUser) {
    if (!isStaff(u)) throw apiError(403, 'FORBIDDEN', 'You do not have permission to do this');
    const everywhere = (perm: string) => {
      const w = userScopeWhere(u, perm);
      return w !== null && Object.keys(w).length === 0;
    };
    const since = (days: number) => new Date(Date.now() - days * DAY);
    const out: Record<string, unknown> = {
      generatedAt: new Date().toISOString(),
      me: { name: u.fullName, roles: [...new Set(u.grants.map((g) => g.roleKey))] },
    };

    // learners: the same scoped numbers as the Analytics page
    if (can(u, 'report.view')) {
      const d = await this.analytics.dashboard(u, {}).catch(() => null);
      if (d) {
        out.learners = {
          funnel: d.funnel, bySex: d.bySex, byAgeGroup: d.byAgeGroup, trend: d.trend,
          topDivisions: [...d.byDivision].sort((a, b) => (b.registered ?? 0) - (a.registered ?? 0)).slice(0, 5),
          scopedToRegion: !everywhere('report.view'),
        };
      }
    }

    const tasks: Array<Promise<void>> = [];

    if (can(u, 'user.manage')) {
      tasks.push((async () => {
        const learner = { roles: { some: { role: { key: 'LEARNER' } } } };
        const [learners, pending, suspended, week, month, roles] = await Promise.all([
          this.prisma.user.count({ where: learner }),
          this.prisma.user.count({ where: { ...learner, status: 'PENDING' } }),
          this.prisma.user.count({ where: { ...learner, status: 'SUSPENDED' } }),
          this.prisma.user.count({ where: { ...learner, createdAt: { gte: since(7) } } }),
          this.prisma.user.count({ where: { ...learner, createdAt: { gte: since(30) } } }),
          this.prisma.role.findMany({ where: { key: { not: 'LEARNER' } }, orderBy: { id: 'asc' }, select: { key: true, name: true, _count: { select: { users: true } } } }),
        ]);
        out.users = { learners, pending, suspended, newLast7Days: week, newLast30Days: month, staff: roles.map((r) => ({ key: r.key, name: r.name, people: r._count.users })) };
      })());
    }

    if (can(u, 'content.read_draft') || can(u, 'content.manage')) {
      tasks.push((async () => {
        const [courses, modules, lessons, assessments, questions, media, modulesTotal, modulesWithQuiz] = await Promise.all([
          this.prisma.course.groupBy({ by: ['status'], _count: { _all: true } }),
          this.prisma.courseModule.groupBy({ by: ['status'], _count: { _all: true } }),
          this.prisma.lesson.groupBy({ by: ['status'], _count: { _all: true } }),
          this.prisma.assessment.groupBy({ by: ['type', 'status'], _count: { _all: true } }),
          this.prisma.question.count(),
          this.prisma.media.count(),
          this.prisma.courseModule.count({ where: { status: 'PUBLISHED' } }),
          this.prisma.courseModule.count({ where: { status: 'PUBLISHED', assessments: { some: { type: 'MODULE_QUIZ', status: 'PUBLISHED' } } } }),
        ]);
        const quizRows = assessments.filter((a) => a.type === 'MODULE_QUIZ');
        const finalRows = assessments.filter((a) => a.type === 'FINAL');
        out.content = {
          courses: countBy(courses), modules: countBy(modules), lessons: countBy(lessons),
          quizzes: { ...countBy(quizRows), modulesWithPublishedQuiz: modulesWithQuiz, modulesPublished: modulesTotal, questions },
          finalAssessment: countBy(finalRows), images: media,
        };
      })());
    }

    if (can(u, 'report.view') && everywhere('report.view')) {
      tasks.push((async () => {
        const [done, done7, moduleTaken, modulePassed, finalTaken, finalPassed] = await Promise.all([
          this.prisma.lessonProgress.count({ where: { status: 'COMPLETED' } }),
          this.prisma.lessonProgress.count({ where: { status: 'COMPLETED', completedAt: { gte: since(7) } } }),
          this.prisma.attempt.count({ where: { status: 'SUBMITTED', assessment: { type: 'MODULE_QUIZ' } } }),
          this.prisma.attempt.count({ where: { status: 'SUBMITTED', passed: true, assessment: { type: 'MODULE_QUIZ' } } }),
          this.prisma.attempt.count({ where: { status: 'SUBMITTED', assessment: { type: 'FINAL' } } }),
          this.prisma.attempt.count({ where: { status: 'SUBMITTED', passed: true, assessment: { type: 'FINAL' } } }),
        ]);
        const rate = (p: number, t: number) => (t ? Math.round((p / t) * 100) : null);
        out.learning = {
          lessonCompletions: done, lessonCompletionsLast7Days: done7,
          moduleQuiz: { attempts: moduleTaken, passed: modulePassed, passRate: rate(modulePassed, moduleTaken) },
          finalAssessment: { attempts: finalTaken, passed: finalPassed, passRate: rate(finalPassed, finalTaken) },
        };
      })());
    }

    if (can(u, 'certificate.read')) {
      tasks.push((async () => {
        const [status, type, recent] = await Promise.all([
          this.prisma.certificate.groupBy({ by: ['status'], _count: { _all: true } }),
          this.prisma.certificate.groupBy({ by: ['type'], _count: { _all: true } }),
          this.prisma.certificate.count({ where: { issuedAt: { gte: since(30) } } }),
        ]);
        const s = countBy(status); const t = countBy(type, 'type');
        out.certificates = { total: sum(s), valid: s.VALID ?? 0, revoked: s.REVOKED ?? 0, expired: s.EXPIRED ?? 0, completion: t.COMPLETION ?? 0, final: t.FINAL ?? 0, last30Days: recent };
      })());
    }

    if (can(u, 'site.manage')) {
      tasks.push((async () => {
        const [sections, items, menu, last, status] = await Promise.all([
          this.prisma.homeSection.findMany({ select: { type: true, area: true, isVisible: true, _count: { select: { items: true } } } }),
          this.prisma.homeSectionItem.count(),
          this.prisma.menuItem.groupBy({ by: ['location'], _count: { _all: true } }),
          this.prisma.homeSection.findFirst({ orderBy: { updatedAt: 'desc' }, select: { updatedAt: true } }),
          this.homeContent.status(),
        ]);
        const byType: Record<string, number> = {};
        for (const s of sections) byType[s.type] = (byType[s.type] ?? 0) + 1;
        const m = Object.fromEntries(menu.map((x) => [x.location, x._count._all]));
        const logos = sections.filter((s) => s.type === 'LOGOS').reduce((n, s) => n + s._count.items, 0);
        out.home = {
          sections: { total: sections.length, visible: sections.filter((s) => s.isVisible).length, hidden: sections.filter((s) => !s.isVisible).length, byType },
          footerBlocks: sections.filter((s) => s.area === 'FOOTER').length, items, logos, menu: { header: m.HEADER ?? 0, footer: m.FOOTER ?? 0 }, lastEditedAt: last?.updatedAt ?? null,
          unpublished: status.hasChanges, publishedAt: status.publishedAt, publishedBy: status.publishedBy,
        };
      })());
    }

    if (can(u, 'identity.review')) {
      tasks.push((async () => {
        const scope = userScopeWhere(u, 'identity.review') ?? {};
        const [groups, oldest] = await Promise.all([
          this.prisma.identityVerification.groupBy({ by: ['status'], where: { user: scope }, _count: { _all: true } }),
          this.prisma.identityVerification.findFirst({ where: { status: 'PENDING', user: scope }, orderBy: { submittedAt: 'asc' }, select: { submittedAt: true } }),
        ]);
        const c = countBy(groups);
        out.identity = { pending: c.PENDING ?? 0, approved: c.APPROVED ?? 0, rejected: c.REJECTED ?? 0, oldestPendingAt: oldest?.submittedAt ?? null, scopedToRegion: !everywhere('identity.review') };
      })());
    }

    const recent: Record<string, unknown> = {};
    if (can(u, 'user.read')) {
      tasks.push((async () => {
        const scope = userScopeWhere(u, 'user.read') ?? {};
        const rows = await this.prisma.user.findMany({
          where: { AND: [scope, { roles: { some: { role: { key: 'LEARNER' } } } }] }, orderBy: { createdAt: 'desc' }, take: 6,
          select: { id: true, fullName: true, createdAt: true, status: true, division: { select: { nameBn: true, nameEn: true } } },
        });
        recent.registrations = rows.map((r) => ({ id: r.id, name: can(u, 'user.view_pii') ? r.fullName : mask(r.fullName), at: r.createdAt, status: r.status, division: r.division }));
      })());
    }
    if (can(u, 'certificate.read')) {
      tasks.push((async () => {
        const rows = await this.prisma.certificate.findMany({ orderBy: { issuedAt: 'desc' }, take: 5, select: { id: true, serial: true, type: true, status: true, issuedAt: true, snapshot: true } });
        recent.certificates = rows.map((r) => ({ id: r.id, serial: r.serial, type: r.type, status: r.status, at: r.issuedAt, holder: mask(String((r.snapshot as { holderName?: string } | null)?.holderName ?? '')) }));
      })());
    }
    if (can(u, 'audit.read')) {
      tasks.push((async () => {
        const rows = await this.prisma.auditLog.findMany({ orderBy: { createdAt: 'desc' }, take: 8, select: { id: true, action: true, entityType: true, entityId: true, createdAt: true, actorId: true } });
        const actors = await this.prisma.user.findMany({ where: { id: { in: [...new Set(rows.map((r) => r.actorId).filter((x): x is string => !!x))] } }, select: { id: true, fullName: true } });
        const name = new Map(actors.map((a) => [a.id, a.fullName]));
        recent.audit = rows.map((r) => ({ id: r.id, action: r.action, entity: r.entityType, at: r.createdAt, actor: r.actorId ? (name.get(r.actorId) ?? null) : null }));
      })());
    }
    await Promise.all(tasks);
    if (Object.keys(recent).length) out.recent = recent;

    const db = await this.prisma.$queryRaw<Array<{ ok: number }>>`SELECT 1 AS ok`.then(() => 'ok').catch(() => 'down');
    out.system = { database: db, uptimeSeconds: Math.round(process.uptime()), environment: process.env.NODE_ENV ?? 'development' };
    return out;
  }
}
