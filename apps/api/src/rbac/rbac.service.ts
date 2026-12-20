import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import type { AuthUser } from '../common/auth-user';

const TTL_MS = 15_000;

@Injectable()
export class RbacService {
  private cache = new Map<string, { at: number; user: AuthUser | null }>();
  constructor(private readonly prisma: PrismaService) {}

  /** Loads status + role grants for a user. Cached for a few seconds so a suspension or role change bites quickly. */
  async loadAuthUser(userId: string): Promise<AuthUser | null> {
    const hit = this.cache.get(userId);
    if (hit && Date.now() - hit.at < TTL_MS) return hit.user;
    const u = await this.prisma.user.findUnique({
      where: { id: userId },
      select: {
        id: true,
        fullName: true,
        status: true,
        roles: {
          select: {
            scopeType: true,
            scopeGeoId: true,
            role: { select: { key: true, permissions: { select: { permission: { select: { key: true } } } } } },
          },
        },
      },
    });
    const user: AuthUser | null = u
      ? {
          id: u.id,
          fullName: u.fullName,
          status: u.status,
          grants: u.roles.map((r) => ({
            roleKey: r.role.key,
            scopeType: r.scopeType,
            scopeGeoId: r.scopeGeoId,
            permissions: r.role.permissions.map((p) => p.permission.key),
          })),
        }
      : null;
    if (this.cache.size > 5000) this.cache.clear();
    this.cache.set(userId, { at: Date.now(), user });
    return user;
  }

  invalidate(userId?: string) {
    if (userId) this.cache.delete(userId);
    else this.cache.clear();
  }
}
