import { Prisma, ScopeType, UserStatus } from '../generated/prisma/client';

export interface Grant {
  roleKey: string;
  scopeType: ScopeType;
  scopeGeoId: number | null;
  permissions: string[];
}

export interface AuthUser {
  id: string;
  fullName: string;
  status: UserStatus;
  grants: Grant[];
  authVia?: 'header' | 'cookie';
}

export const SUPER_ADMIN = 'SUPER_ADMIN';

const grantsFor = (user: AuthUser, perm: string) =>
  user.grants.filter((g) => g.roleKey === SUPER_ADMIN || g.permissions.includes(perm));

export const can = (user: AuthUser, perm: string) => grantsFor(user, perm).length > 0;
export const isStaff = (user: AuthUser) => user.grants.some((g) => g.roleKey !== 'LEARNER');
export const hasRole = (user: AuthUser, roleKey: string) => user.grants.some((g) => g.roleKey === roleKey);

/**
 * Which learners may this actor see for a permission?
 * null = none, {} = all, otherwise a filter limited to their division / district / upazila.
 */
export function userScopeWhere(user: AuthUser, perm: string): Prisma.UserWhereInput | null {
  const grants = grantsFor(user, perm);
  if (!grants.length) return null;
  if (grants.some((g) => g.scopeType === 'GLOBAL')) return {};
  return {
    OR: grants.map((g) =>
      g.scopeType === 'DIVISION'
        ? { divisionId: g.scopeGeoId! }
        : g.scopeType === 'DISTRICT'
          ? { districtId: g.scopeGeoId! }
          : { upazilaId: g.scopeGeoId! },
    ),
  };
}

/** Same as userScopeWhere but as a SQL fragment for raw queries (user table aliased as `u`). */
export function userScopeSql(user: AuthUser, perm: string): Prisma.Sql | null {
  const grants = grantsFor(user, perm);
  if (!grants.length) return null;
  if (grants.some((g) => g.scopeType === 'GLOBAL')) return Prisma.sql`TRUE`;
  const parts = grants.map((g) =>
    g.scopeType === 'DIVISION'
      ? Prisma.sql`u."divisionId" = ${g.scopeGeoId}`
      : g.scopeType === 'DISTRICT'
        ? Prisma.sql`u."districtId" = ${g.scopeGeoId}`
        : Prisma.sql`u."upazilaId" = ${g.scopeGeoId}`,
  );
  return Prisma.sql`(${Prisma.join(parts, ' OR ')})`;
}
