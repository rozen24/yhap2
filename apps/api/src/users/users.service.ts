import { Injectable } from '@nestjs/common';
import * as argon2 from 'argon2';
import type { Response } from 'express';
import { Prisma } from '../generated/prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { RbacService } from '../rbac/rbac.service';
import { AuditService } from '../audit/audit.service';
import { TokensService } from '../auth/tokens.service';
import { PRIVILEGED_ROLES, ROLE_DEFS } from '../rbac/permissions';
import { AuthUser, SUPER_ADMIN, can, userScopeWhere } from '../common/auth-user';
import { AGE_GROUPS, AgeGroup, ageGroupOf, ageInYears } from '../common/age';
import { apiError } from '../common/errors';
import { maskEmail, maskPhone, normalizeBdPhone } from '../common/phone';
import { pageParams } from '../common/util';
import { AssignRoleDto, CreateStaffDto } from './dto/users.dto';

export interface ListUsersQuery {
  page?: string; limit?: string; search?: string; divisionId?: string; districtId?: string; sex?: string;
  ageGroup?: string; status?: string; role?: string; enrollmentStatus?: string;
}

const geoSel = { select: { id: true, nameBn: true, nameEn: true } } as const;

function dobRange(group: AgeGroup, now = new Date()): Prisma.UserWhereInput {
  const yearsAgo = (n: number) => {
    const d = new Date(now);
    d.setUTCFullYear(d.getUTCFullYear() - n);
    return d;
  };
  const bounds: Record<AgeGroup, [number, number | null]> = {
    '<10': [0, 10], '10-14': [10, 15], '15-19': [15, 20], '20-24': [20, 25], '25+': [25, null], unknown: [0, null],
  };
  if (group === 'unknown') return { dateOfBirth: null };
  const [min, max] = bounds[group];
  return { dateOfBirth: { ...(max !== null ? { gt: yearsAgo(max) } : {}), ...(min > 0 ? { lte: yearsAgo(min) } : {}) } };
}

const csvCell = (v: unknown) => {
  let s = v == null ? '' : String(v);
  if (/^[=+\-@\t\r]/.test(s) && !/^\+\d{8,15}$/.test(s)) s = `'${s}`; // stop spreadsheet formula injection (plain phone numbers are fine)
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};

@Injectable()
export class UsersService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly rbac: RbacService,
    private readonly audit: AuditService,
    private readonly tokens: TokensService,
  ) {}

  private buildWhere(actor: AuthUser, q: ListUsersQuery): Prisma.UserWhereInput {
    const scope = userScopeWhere(actor, 'user.read');
    if (!scope) throw apiError(403, 'FORBIDDEN', 'You do not have permission to do this');
    const and: Prisma.UserWhereInput[] = [scope];
    const s = q.search?.trim();
    if (s) {
      const phone = normalizeBdPhone(s);
      const digits = s.replace(/\D/g, '');
      and.push({
        OR: [
          { fullName: { contains: s, mode: 'insensitive' } },
          { email: { contains: s, mode: 'insensitive' } },
          ...(phone ? [{ phone }] : digits.length >= 4 ? [{ phone: { contains: digits } }] : []),
        ],
      });
    }
    if (q.divisionId) and.push({ divisionId: Number(q.divisionId) });
    if (q.districtId) and.push({ districtId: Number(q.districtId) });
    if (q.sex && ['MALE', 'FEMALE', 'OTHER'].includes(q.sex)) and.push({ sex: q.sex as 'MALE' | 'FEMALE' | 'OTHER' });
    if (q.status && ['PENDING', 'ACTIVE', 'SUSPENDED'].includes(q.status)) and.push({ status: q.status as 'PENDING' });
    if (q.ageGroup && (AGE_GROUPS as readonly string[]).includes(q.ageGroup)) and.push(dobRange(q.ageGroup as AgeGroup));
    if (q.role) and.push({ roles: { some: { role: { key: q.role } } } });
    if (q.enrollmentStatus) and.push({ enrollments: { some: { status: q.enrollmentStatus as 'ENROLLED' } } });
    return { AND: and };
  }

  async list(actor: AuthUser, q: ListUsersQuery) {
    const where = this.buildWhere(actor, q);
    const { page, limit, skip, take } = pageParams(q);
    const pii = can(actor, 'user.view_pii');
    const [total, rows] = await Promise.all([
      this.prisma.user.count({ where }),
      this.prisma.user.findMany({
        where, skip, take, orderBy: { createdAt: 'desc' },
        select: {
          id: true, fullName: true, phone: true, email: true, sex: true, dateOfBirth: true, status: true, createdAt: true, lastLoginAt: true,
          division: geoSel, district: geoSel,
          roles: { select: { role: { select: { key: true } }, scopeType: true } },
          enrollments: { select: { status: true, completedLessons: true }, take: 1 },
        },
      }),
    ]);
    return {
      total, page, limit, canViewPii: pii,
      items: rows.map((u) => ({
        id: u.id, fullName: u.fullName, sex: u.sex, status: u.status, createdAt: u.createdAt, lastLoginAt: u.lastLoginAt,
        phone: pii ? u.phone : maskPhone(u.phone), email: pii ? u.email : maskEmail(u.email),
        age: u.dateOfBirth ? ageInYears(u.dateOfBirth) : null, ageGroup: ageGroupOf(u.dateOfBirth),
        division: u.division, district: u.district, roles: u.roles.map((r) => r.role.key),
        enrollment: u.enrollments[0] ?? null,
      })),
    };
  }

  async detail(actor: AuthUser, id: string) {
    const scope = userScopeWhere(actor, 'user.read');
    if (!scope) throw apiError(403, 'FORBIDDEN', 'You do not have permission to do this');
    const u = await this.prisma.user.findFirst({
      where: { AND: [{ id }, scope] },
      include: {
        division: geoSel, district: geoSel, upazila: geoSel,
        roles: { include: { role: { select: { key: true, name: true } }, scopeGeo: geoSel } },
        enrollments: { include: { course: { select: { slug: true, titleBn: true, titleEn: true } } } },
        certificates: { select: { id: true, serial: true, type: true, status: true, issuedAt: true, expiresAt: true } },
      },
    });
    if (!u) throw apiError(404, 'NOT_FOUND', 'User not found');
    const pii = can(actor, 'user.view_pii');
    const { passwordHash: _ph, phone, email, guardianPhone, ...rest } = u;
    return {
      ...rest, canViewPii: pii,
      phone: pii ? phone : maskPhone(phone), email: pii ? email : maskEmail(email), guardianPhone: pii ? guardianPhone : maskPhone(guardianPhone),
      age: u.dateOfBirth ? ageInYears(u.dateOfBirth) : null, ageGroup: ageGroupOf(u.dateOfBirth),
    };
  }

  async setStatus(actor: AuthUser, id: string, status: 'ACTIVE' | 'SUSPENDED', reason?: string) {
    if (id === actor.id) throw apiError(400, 'SELF_ACTION', 'You cannot change your own status');
    const target = await this.prisma.user.findUnique({ where: { id }, include: { roles: { include: { role: true } } } });
    if (!target) throw apiError(404, 'NOT_FOUND', 'User not found');
    if (target.roles.some((r) => PRIVILEGED_ROLES.includes(r.role.key)) && !can(actor, 'role.manage')) {
      throw apiError(403, 'FORBIDDEN', 'Only a Super Admin can change an administrator account');
    }
    if (target.status === 'PENDING') throw apiError(409, 'NOT_VERIFIED', 'This person has not verified their phone yet');
    await this.prisma.user.update({ where: { id }, data: { status } });
    if (status === 'SUSPENDED') await this.tokens.revokeAll(id);
    this.rbac.invalidate(id);
    await this.audit.log({
      actorId: actor.id, action: status === 'SUSPENDED' ? 'user.suspend' : 'user.activate', entityType: 'User', entityId: id,
      before: { status: target.status }, after: { status, reason },
    });
    return { id, status };
  }

  // ───────── roles ─────────

  async listRoles() {
    const roles = await this.prisma.role.findMany({
      orderBy: { id: 'asc' },
      include: { permissions: { select: { permission: { select: { key: true, group: true, description: true } } } } },
    });
    const scopable = new Map(ROLE_DEFS.map((r) => [r.key, r.scopable]));
    return roles.map((r) => ({
      key: r.key, name: r.name, description: r.description, scopable: scopable.get(r.key) ?? false,
      privileged: PRIVILEGED_ROLES.includes(r.key), permissions: r.permissions.map((p) => p.permission),
    }));
  }

  private assertMayAssign(actor: AuthUser, roleKey: string) {
    const needed = PRIVILEGED_ROLES.includes(roleKey) ? 'role.manage' : 'role.assign';
    if (!can(actor, needed)) throw apiError(403, 'FORBIDDEN', 'You do not have permission to give this role');
    if (roleKey === 'LEARNER') throw apiError(400, 'INVALID_ROLE', 'Learners get this role when they register');
  }

  private async resolveScope(roleKey: string, dto: AssignRoleDto) {
    const def = ROLE_DEFS.find((r) => r.key === roleKey);
    const scopeType = dto.scopeType ?? 'GLOBAL';
    if (scopeType === 'GLOBAL') return { scopeType, scopeGeoId: null, scopeKey: 'GLOBAL' };
    if (!def?.scopable) throw apiError(400, 'INVALID_SCOPE', 'This role cannot be limited to an area');
    if (!dto.scopeGeoId) throw apiError(400, 'INVALID_SCOPE', 'Choose the area this role is limited to');
    const geo = await this.prisma.geoUnit.findUnique({ where: { id: dto.scopeGeoId } });
    if (!geo || geo.level !== scopeType) throw apiError(400, 'INVALID_SCOPE', `The area must be a ${scopeType.toLowerCase()}`);
    return { scopeType, scopeGeoId: geo.id, scopeKey: `${scopeType}:${geo.id}` };
  }

  async assignRole(actor: AuthUser, userId: string, dto: AssignRoleDto) {
    this.assertMayAssign(actor, dto.roleKey);
    const [user, role] = await Promise.all([
      this.prisma.user.findUnique({ where: { id: userId } }),
      this.prisma.role.findUnique({ where: { key: dto.roleKey } }),
    ]);
    if (!user) throw apiError(404, 'NOT_FOUND', 'User not found');
    if (!role) throw apiError(400, 'INVALID_ROLE', 'Unknown role');
    if (user.status !== 'ACTIVE') throw apiError(409, 'NOT_ACTIVE', 'Only active accounts can get a staff role');
    const scope = await this.resolveScope(dto.roleKey, dto);
    const created = await this.prisma.userRole.upsert({
      where: { userId_roleId_scopeKey: { userId, roleId: role.id, scopeKey: scope.scopeKey } },
      create: { userId, roleId: role.id, ...scope, assignedById: actor.id },
      update: {},
    });
    this.rbac.invalidate(userId);
    await this.audit.log({ actorId: actor.id, action: 'role.assign', entityType: 'User', entityId: userId, after: { role: dto.roleKey, scope: scope.scopeKey } });
    return created;
  }

  async removeRole(actor: AuthUser, userId: string, userRoleId: number) {
    const ur = await this.prisma.userRole.findFirst({ where: { id: userRoleId, userId }, include: { role: true } });
    if (!ur) throw apiError(404, 'NOT_FOUND', 'Role assignment not found');
    this.assertMayAssign(actor, ur.role.key);
    if (ur.role.key === SUPER_ADMIN) {
      const others = await this.prisma.userRole.count({ where: { roleId: ur.roleId, NOT: { id: ur.id }, user: { status: 'ACTIVE' } } });
      if (others === 0) throw apiError(409, 'LAST_SUPER_ADMIN', 'There must always be at least one Super Admin');
    }
    await this.prisma.userRole.delete({ where: { id: ur.id } });
    this.rbac.invalidate(userId);
    await this.audit.log({ actorId: actor.id, action: 'role.remove', entityType: 'User', entityId: userId, before: { role: ur.role.key, scope: ur.scopeKey } });
    return { removed: true };
  }

  /** Creates an already-verified staff account. */
  async createStaff(actor: AuthUser, dto: CreateStaffDto) {
    this.assertMayAssign(actor, dto.roleKey);
    const phone = normalizeBdPhone(dto.phone);
    if (!phone) throw apiError(400, 'INVALID_PHONE', 'Enter a valid Bangladeshi mobile number');
    if (await this.prisma.user.findUnique({ where: { phone } })) throw apiError(409, 'PHONE_TAKEN', 'This phone number is already registered');
    const email = dto.email?.toLowerCase() ?? null;
    if (email && (await this.prisma.user.findUnique({ where: { email } }))) throw apiError(409, 'EMAIL_TAKEN', 'This email is already in use');
    const role = await this.prisma.role.findUnique({ where: { key: dto.roleKey } });
    if (!role) throw apiError(400, 'INVALID_ROLE', 'Unknown role');
    const scope = await this.resolveScope(dto.roleKey, dto);
    const user = await this.prisma.user.create({
      data: {
        phone, email, fullName: dto.fullName, status: 'ACTIVE', phoneVerifiedAt: new Date(), consentAcceptedAt: new Date(),
        passwordHash: await argon2.hash(dto.password, { type: argon2.argon2id }),
        roles: { create: { roleId: role.id, ...scope, assignedById: actor.id } },
      },
      select: { id: true, fullName: true, phone: true },
    });
    await this.audit.log({ actorId: actor.id, action: 'user.create_staff', entityType: 'User', entityId: user.id, after: { role: dto.roleKey, scope: scope.scopeKey } });
    return user;
  }

  // ───────── export ─────────

  async exportCsv(actor: AuthUser, q: ListUsersQuery, res: Response) {
    const where = this.buildWhere(actor, q);
    const pii = can(actor, 'user.view_pii');
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="learners-${new Date().toISOString().slice(0, 10)}.csv"`);
    res.write('\uFEFF'); // lets Excel open Bengali text correctly
    res.write(['id', 'name', 'phone', 'email', 'sex', 'age_group', 'division', 'district', 'status', 'registered_at', 'enrollment_status', 'completed_lessons'].join(',') + '\n');
    let cursor: string | undefined;
    for (;;) {
      const rows = await this.prisma.user.findMany({
        where, take: 1000, orderBy: { id: 'asc' }, ...(cursor ? { cursor: { id: cursor }, skip: 1 } : {}),
        select: {
          id: true, fullName: true, phone: true, email: true, sex: true, dateOfBirth: true, status: true, createdAt: true,
          division: { select: { nameEn: true } }, district: { select: { nameEn: true } },
          enrollments: { select: { status: true, completedLessons: true }, take: 1 },
        },
      });
      if (!rows.length) break;
      for (const u of rows) {
        res.write(
          [u.id, u.fullName, pii ? u.phone : maskPhone(u.phone), pii ? u.email : maskEmail(u.email), u.sex, ageGroupOf(u.dateOfBirth),
           u.division?.nameEn, u.district?.nameEn, u.status, u.createdAt.toISOString(), u.enrollments[0]?.status, u.enrollments[0]?.completedLessons]
            .map(csvCell).join(',') + '\n',
        );
      }
      cursor = rows[rows.length - 1].id;
    }
    await this.audit.log({ actorId: actor.id, action: 'user.export', entityType: 'User', after: { filters: q, pii } });
    res.end();
  }
}
