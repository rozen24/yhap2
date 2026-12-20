import { Injectable } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { randomUUID } from 'node:crypto';
import { PrismaService } from '../prisma/prisma.service';
import { getEnv } from '../config/env';
import { apiError } from '../common/errors';
import { currentRequest } from '../common/request-context';
import { randomToken, sha256 } from '../common/util';

export interface Session {
  accessToken: string;
  /** Absent when a second tab re-used a refresh token a moment after the first one rotated it. */
  refreshToken?: string;
  expiresIn: number;
}

const REUSE_GRACE_MS = 15_000;

@Injectable()
export class TokensService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly jwt: JwtService,
  ) {}

  private signAccess(userId: string) {
    const env = getEnv();
    return this.jwt.signAsync({ sub: userId }, { secret: env.jwtAccessSecret, expiresIn: env.accessTtlSeconds });
  }

  async issueSession(userId: string, familyId?: string): Promise<Session & { refreshId: string }> {
    const env = getEnv();
    const refreshToken = randomToken();
    const refreshId = randomUUID();
    const ctx = currentRequest();
    await this.prisma.refreshToken.create({
      data: {
        id: refreshId,
        userId,
        tokenHash: sha256(refreshToken),
        familyId: familyId ?? randomUUID(),
        userAgent: ctx?.userAgent?.slice(0, 300),
        ip: ctx?.ip,
        expiresAt: new Date(Date.now() + env.refreshTtlDays * 86_400_000),
      },
    });
    return { accessToken: await this.signAccess(userId), refreshToken, refreshId, expiresIn: env.accessTtlSeconds };
  }

  /** Swaps a refresh token for a new session; a token used twice outside the grace window kills its whole family. */
  async rotate(refreshToken: string): Promise<{ userId: string; session: Session }> {
    const rec = await this.prisma.refreshToken.findUnique({ where: { tokenHash: sha256(refreshToken) } });
    if (!rec) throw apiError(401, 'INVALID_REFRESH', 'Please sign in again');
    const now = new Date();

    if (rec.revokedAt) {
      if (rec.replacedById && now.getTime() - rec.revokedAt.getTime() < REUSE_GRACE_MS) {
        return {
          userId: rec.userId,
          session: { accessToken: await this.signAccess(rec.userId), expiresIn: getEnv().accessTtlSeconds },
        };
      }
      await this.prisma.refreshToken.updateMany({
        where: { familyId: rec.familyId, revokedAt: null },
        data: { revokedAt: now },
      });
      throw apiError(401, 'REFRESH_REUSED', 'Your session ended for safety. Please sign in again.');
    }
    if (rec.expiresAt < now) throw apiError(401, 'REFRESH_EXPIRED', 'Your session expired. Please sign in again.');

    const user = await this.prisma.user.findUnique({ where: { id: rec.userId }, select: { status: true } });
    if (!user || user.status !== 'ACTIVE') throw apiError(401, 'INVALID_REFRESH', 'Please sign in again');

    const next = await this.issueSession(rec.userId, rec.familyId);
    await this.prisma.refreshToken.update({ where: { id: rec.id }, data: { revokedAt: now, replacedById: next.refreshId } });
    return { userId: rec.userId, session: next };
  }

  async revoke(refreshToken: string) {
    await this.prisma.refreshToken.updateMany({
      where: { tokenHash: sha256(refreshToken), revokedAt: null },
      data: { revokedAt: new Date() },
    });
  }

  async revokeAll(userId: string) {
    await this.prisma.refreshToken.updateMany({ where: { userId, revokedAt: null }, data: { revokedAt: new Date() } });
  }
}
