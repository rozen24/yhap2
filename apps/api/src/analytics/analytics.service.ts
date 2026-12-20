import { Injectable, Logger } from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import type { Response } from 'express';
import { Prisma } from '../generated/prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import { AGE_GROUPS, AGE_GROUP_SQL, AgeGroup } from '../common/age';
import { AuthUser, can, userScopeSql } from '../common/auth-user';
import { apiError } from '../common/errors';

export interface StatsFilters {
  divisionId?: number; districtId?: number; sex?: 'MALE' | 'FEMALE' | 'OTHER'; ageGroup?: AgeGroup; from?: Date; to?: Date;
}
export interface StatsQuery {
  divisionId?: string; districtId?: string; sex?: string; ageGroup?: string; from?: string; to?: string;
}

/** Groups smaller than this are hidden from people who may not see individual learners. */
export const SMALL_CELL = 5;

const LEARNER = Prisma.sql`EXISTS (SELECT 1 FROM "UserRole" ur JOIN "Role" r ON r.id = ur."roleId" WHERE ur."userId" = u.id AND r.key = 'LEARNER')`;
const FUNNEL_COLS = Prisma.sql`COUNT(u.id)::int AS registered,
  COUNT(*) FILTER (WHERE u."phoneVerifiedAt" IS NOT NULL)::int AS verified,
  COUNT(*) FILTER (WHERE e."startedAt" IS NOT NULL)::int AS started,
  COUNT(*) FILTER (WHERE e."completedAt" IS NOT NULL)::int AS completed,
  COUNT(*) FILTER (WHERE e."passedAt" IS NOT NULL)::int AS passed,
  COUNT(*) FILTER (WHERE e."certifiedAt" IS NOT NULL)::int AS certified`;

type Funnel = { registered: number; verified: number; started: number; completed: number; passed: number; certified: number };
type Row = Funnel & { key: string | number | null };

const ZERO: Funnel = { registered: 0, verified: 0, started: 0, completed: 0, passed: 0, certified: 0 };
const SEXES = ['MALE', 'FEMALE', 'OTHER'] as const;

export function parseFilters(q: StatsQuery): StatsFilters {
  const f: StatsFilters = {};
  if (q.divisionId && Number(q.divisionId)) f.divisionId = Number(q.divisionId);
  if (q.districtId && Number(q.districtId)) f.districtId = Number(q.districtId);
  if (q.sex && (SEXES as readonly string[]).includes(q.sex)) f.sex = q.sex as StatsFilters['sex'];
  if (q.ageGroup && (AGE_GROUPS as readonly string[]).includes(q.ageGroup)) f.ageGroup = q.ageGroup as AgeGroup;
  const day = (s?: string) => (s && /^\d{4}-\d{2}-\d{2}$/.test(s) ? new Date(`${s}T00:00:00Z`) : undefined);
  f.from = day(q.from);
  const to = day(q.to);
  if (to) f.to = new Date(to.getTime() + 86_400_000); // inclusive end date
  return f;
}

const keyed = <T extends { key: string | number | null }>(key: string, row: T) => {
  const { key: _ignored, ...rest } = row;
  return { key, ...rest };
};

const hide = <T extends Funnel>(row: T, on: boolean): T => {
  if (!on) return row;
  const out = { ...row } as Record<string, unknown>;
  for (const k of Object.keys(ZERO)) {
    const v = (row as unknown as Record<string, number>)[k];
    if (v > 0 && v < SMALL_CELL) out[k] = null;
  }
  return out as T;
};

@Injectable()
export class AnalyticsService {
  private readonly logger = new Logger(AnalyticsService.name);
  private refreshing?: Promise<unknown>;

  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  private async courseId(): Promise<number> {
    const c = (await this.prisma.course.findFirst({ where: { status: 'PUBLISHED' }, orderBy: { id: 'asc' } })) ?? (await this.prisma.course.findFirst({ orderBy: { id: 'asc' } }));
    return c?.id ?? 0;
  }

  private where(f: StatsFilters, scope: Prisma.Sql): Prisma.Sql {
    const parts: Prisma.Sql[] = [LEARNER, scope];
    if (f.divisionId) parts.push(Prisma.sql`u."divisionId" = ${f.divisionId}`);
    if (f.districtId) parts.push(Prisma.sql`u."districtId" = ${f.districtId}`);
    if (f.sex) parts.push(Prisma.sql`u."sex" = ${f.sex}::"Sex"`);
    if (f.ageGroup) parts.push(Prisma.sql`${AGE_GROUP_SQL} = ${f.ageGroup}`);
    if (f.from) parts.push(Prisma.sql`u."createdAt" >= ${f.from}`);
    if (f.to) parts.push(Prisma.sql`u."createdAt" < ${f.to}`);
    return Prisma.join(parts, ' AND ');
  }

  private async funnel(where: Prisma.Sql, courseId: number): Promise<Funnel> {
    const [row] = await this.prisma.$queryRaw<Funnel[]>(Prisma.sql`
      SELECT ${FUNNEL_COLS} FROM "User" u LEFT JOIN "Enrollment" e ON e."userId" = u.id AND e."courseId" = ${courseId} WHERE ${where}`);
    return row ?? { ...ZERO };
  }

  private grouped(expr: Prisma.Sql, where: Prisma.Sql, courseId: number) {
    return this.prisma.$queryRaw<Row[]>(Prisma.sql`
      SELECT ${expr} AS key, ${FUNNEL_COLS} FROM "User" u LEFT JOIN "Enrollment" e ON e."userId" = u.id AND e."courseId" = ${courseId}
      WHERE ${where} GROUP BY 1`);
  }

  private async trend(where: Prisma.Sql, courseId: number, months = 12) {
    const labels: string[] = [];
    const now = new Date();
    for (let i = months - 1; i >= 0; i--) {
      const d = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - i, 1));
      labels.push(`${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`);
    }
    const since = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - (months - 1), 1));
    const [reg, cert] = await Promise.all([
      this.prisma.$queryRaw<{ month: string; n: number }[]>(Prisma.sql`
        SELECT to_char(u."createdAt" AT TIME ZONE 'UTC', 'YYYY-MM') AS month, COUNT(*)::int AS n FROM "User" u
        WHERE ${where} AND u."createdAt" >= ${since} GROUP BY 1`),
      this.prisma.$queryRaw<{ month: string; n: number }[]>(Prisma.sql`
        SELECT to_char(e."certifiedAt" AT TIME ZONE 'UTC', 'YYYY-MM') AS month, COUNT(*)::int AS n
        FROM "Enrollment" e JOIN "User" u ON u.id = e."userId"
        WHERE e."courseId" = ${courseId} AND e."certifiedAt" >= ${since} AND ${where} GROUP BY 1`),
    ]);
    const r = new Map(reg.map((x) => [x.month, x.n]));
    const c = new Map(cert.map((x) => [x.month, x.n]));
    return labels.map((month) => ({ month, registered: r.get(month) ?? 0, certified: c.get(month) ?? 0 }));
  }

  /** Everything the admin dashboard shows, in one round trip. */
  async dashboard(actor: AuthUser, f: StatsFilters) {
    const scope = userScopeSql(actor, 'report.view');
    if (!scope) throw apiError(403, 'FORBIDDEN', 'You do not have permission to do this');
    return this.compute(f, scope, !can(actor, 'user.view_pii'));
  }

  private async compute(f: StatsFilters, scope: Prisma.Sql, suppress: boolean) {
    const where = this.where(f, scope);
    const courseId = await this.courseId();
    const [funnel, div, dis, sex, age, trend, divisions, districts] = await Promise.all([
      this.funnel(where, courseId),
      this.grouped(Prisma.sql`u."divisionId"`, where, courseId),
      f.divisionId ? this.grouped(Prisma.sql`u."districtId"`, where, courseId) : Promise.resolve([] as Row[]),
      this.grouped(Prisma.sql`COALESCE(u."sex"::text, 'UNKNOWN')`, where, courseId),
      this.grouped(AGE_GROUP_SQL, where, courseId),
      this.trend(where, courseId),
      this.prisma.geoUnit.findMany({ where: { level: 'DIVISION' }, select: { id: true, nameBn: true, nameEn: true }, orderBy: { nameEn: 'asc' } }),
      f.divisionId ? this.prisma.geoUnit.findMany({ where: { parentId: f.divisionId }, select: { id: true, nameBn: true, nameEn: true }, orderBy: { nameEn: 'asc' } }) : Promise.resolve([]),
    ]);
    const lookup = (rows: Row[], key: string | number) => rows.find((r) => String(r.key) === String(key)) ?? { key, ...ZERO };
    const sexKeys = [...SEXES, 'UNKNOWN'].filter((k) => k !== 'UNKNOWN' || sex.some((r) => r.key === 'UNKNOWN'));
    return {
      filters: { ...f, from: f.from?.toISOString().slice(0, 10), to: f.to ? new Date(f.to.getTime() - 86_400_000).toISOString().slice(0, 10) : undefined },
      suppressedBelow: suppress ? SMALL_CELL : null,
      funnel: hide(funnel, suppress && funnel.registered < SMALL_CELL),
      byDivision: divisions.map((d) => ({ ...d, ...hide(lookup(div, d.id), suppress) })).map(({ key: _k, ...rest }) => rest),
      byDistrict: districts.map((d) => ({ ...d, ...hide(lookup(dis, d.id), suppress) })).map(({ key: _k, ...rest }) => rest),
      bySex: sexKeys.map((k) => keyed(k, hide(lookup(sex, k), suppress))),
      byAgeGroup: AGE_GROUPS.filter((g) => g !== 'unknown' || age.some((r) => r.key === 'unknown')).map((g) => keyed(g, hide(lookup(age, g), suppress))),
      trend: trend.map((t) => (suppress ? { ...t, registered: t.registered > 0 && t.registered < SMALL_CELL ? null : t.registered, certified: t.certified > 0 && t.certified < SMALL_CELL ? null : t.certified } : t)),
      computedAt: new Date().toISOString(),
    };
  }

  /** Division × sex × age group table, the cut people most often ask for in reports. */
  private async crosstabRows(actor: AuthUser, f: StatsFilters) {
    const scope = userScopeSql(actor, 'report.view');
    if (!scope) throw apiError(403, 'FORBIDDEN', 'You do not have permission to do this');
    const suppress = !can(actor, 'user.view_pii');
    const where = this.where(f, scope);
    const courseId = await this.courseId();
    const rows = await this.prisma.$queryRaw<Array<{ division: number | null; sex: string | null; age: string } & Funnel>>(Prisma.sql`
      SELECT u."divisionId" AS division, u."sex"::text AS sex, ${AGE_GROUP_SQL} AS age, ${FUNNEL_COLS}
      FROM "User" u LEFT JOIN "Enrollment" e ON e."userId" = u.id AND e."courseId" = ${courseId}
      WHERE ${where} GROUP BY 1, 2, 3 ORDER BY 1, 2, 3`);
    const divisions = new Map((await this.prisma.geoUnit.findMany({ where: { level: 'DIVISION' } })).map((d) => [d.id, d]));
    return {
      suppressedBelow: suppress ? SMALL_CELL : null,
      rows: rows.map((r) => ({
        divisionId: r.division, division: r.division ? divisions.get(r.division)?.nameEn ?? null : null, divisionBn: r.division ? divisions.get(r.division)?.nameBn ?? null : null,
        sex: r.sex, ageGroup: r.age, ...hide({ registered: r.registered, verified: r.verified, started: r.started, completed: r.completed, passed: r.passed, certified: r.certified }, suppress),
      })),
    };
  }

  crosstab(actor: AuthUser, f: StatsFilters) {
    return this.crosstabRows(actor, f);
  }

  async crosstabCsv(actor: AuthUser, f: StatsFilters, res: Response) {
    const { rows, suppressedBelow } = await this.crosstabRows(actor, f);
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="yhap-report-${new Date().toISOString().slice(0, 10)}.csv"`);
    const header = ['division', 'division_bn', 'sex', 'age_group', 'registered', 'verified', 'started', 'completed', 'passed', 'certified'];
    const lines = rows.map((r) => [r.division, r.divisionBn, r.sex, r.ageGroup, r.registered, r.verified, r.started, r.completed, r.passed, r.certified]
      .map((v) => (v == null ? '' : /[",\n]/.test(String(v)) ? `"${String(v).replace(/"/g, '""')}"` : String(v))).join(','));
    res.send('\uFEFF' + [header.join(','), ...lines].join('\n') + (suppressedBelow ? `\n# groups smaller than ${suppressedBelow} are left blank\n` : '\n'));
    await this.audit.log({ actorId: actor.id, action: 'report.export', entityType: 'Report', after: { filters: f } });
  }

  // ───────── public dashboard ─────────

  /** Public numbers are always computed for everyone, with small groups hidden. */
  async refreshPublic() {
    this.refreshing ??= (async () => {
      try {
        const d = await this.compute({}, Prisma.sql`TRUE`, true);
        const data = {
          totals: d.funnel, byDivision: d.byDivision.map((x) => ({ id: x.id, nameBn: x.nameBn, nameEn: x.nameEn, registered: x.registered, certified: x.certified })),
          bySex: d.bySex.map((x) => ({ key: x.key, registered: x.registered })), byAgeGroup: d.byAgeGroup.map((x) => ({ key: x.key, registered: x.registered })),
          trend: d.trend, suppressedBelow: SMALL_CELL,
        };
        const row = await this.prisma.statsSnapshot.upsert({
          where: { key: 'public' }, create: { key: 'public', data }, update: { data, computedAt: new Date() },
        });
        return row;
      } finally {
        this.refreshing = undefined;
      }
    })();
    return this.refreshing as Promise<{ key: string; data: unknown; computedAt: Date }>;
  }

  async publicStats() {
    const snap = await this.prisma.statsSnapshot.findUnique({ where: { key: 'public' } });
    const fresh = snap && Date.now() - snap.computedAt.getTime() < 6 * 3600_000;
    const row = fresh ? snap : await this.refreshPublic();
    return { ...(row.data as object), computedAt: row.computedAt };
  }

  @Cron(CronExpression.EVERY_HOUR)
  async hourly() {
    try {
      await this.refreshPublic();
    } catch (e) {
      this.logger.warn(`public stats refresh failed: ${(e as Error).message}`);
    }
  }
}
