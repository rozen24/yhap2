import { CanActivate, ExecutionContext, Injectable } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { JwtService } from '@nestjs/jwt';
import type { Request } from 'express';
import { getEnv } from '../../config/env';
import { RbacService } from '../../rbac/rbac.service';
import { apiError } from '../errors';
import { IS_PUBLIC, PERMISSIONS_KEY } from '../decorators';
import { AuthUser, can } from '../auth-user';

export type AuthedRequest = Request & { user?: AuthUser };

export const ACCESS_COOKIE = 'yhap_at';
export const REFRESH_COOKIE = 'yhap_rt';
const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);

/** Cookie-authenticated writes must come from one of our own web origins (CSRF defence). */
export function assertSameOrigin(req: Request) {
  const allowed = getEnv().webOrigins;
  let origin = req.headers.origin as string | undefined;
  if (!origin && req.headers.referer) {
    try {
      origin = new URL(req.headers.referer).origin;
    } catch {
      /* ignore malformed referer */
    }
  }
  if (!origin || !allowed.includes(origin)) {
    throw apiError(403, 'CSRF_ORIGIN', 'This request did not come from an allowed website');
  }
}

function extractToken(req: Request): { token?: string; via?: 'header' | 'cookie' } {
  const h = req.headers.authorization;
  if (h?.startsWith('Bearer ')) return { token: h.slice(7).trim(), via: 'header' };
  const c = (req as Request & { cookies?: Record<string, string> }).cookies?.[ACCESS_COOKIE];
  return c ? { token: c, via: 'cookie' } : {};
}

@Injectable()
export class JwtAuthGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly jwt: JwtService,
    private readonly rbac: RbacService,
  ) {}

  async canActivate(ctx: ExecutionContext): Promise<boolean> {
    const isPublic = this.reflector.getAllAndOverride<boolean>(IS_PUBLIC, [ctx.getHandler(), ctx.getClass()]);
    const req = ctx.switchToHttp().getRequest<AuthedRequest>();
    const { token, via } = extractToken(req);

    let user: AuthUser | undefined;
    if (token) {
      try {
        const payload = await this.jwt.verifyAsync<{ sub: string }>(token, { secret: getEnv().jwtAccessSecret });
        const loaded = await this.rbac.loadAuthUser(payload.sub);
        if (loaded && loaded.status === 'ACTIVE') user = { ...loaded, authVia: via };
      } catch {
        /* expired or invalid token: treated as signed out */
      }
    }

    if (user) {
      if (via === 'cookie' && !SAFE_METHODS.has(req.method)) assertSameOrigin(req);
      req.user = user;
    } else if (!isPublic) {
      throw apiError(401, 'UNAUTHENTICATED', 'Please sign in to continue');
    }
    return true;
  }
}

@Injectable()
export class PermissionsGuard implements CanActivate {
  constructor(private readonly reflector: Reflector) {}

  canActivate(ctx: ExecutionContext): boolean {
    const needed = this.reflector.getAllAndOverride<string[] | undefined>(PERMISSIONS_KEY, [
      ctx.getHandler(),
      ctx.getClass(),
    ]);
    if (!needed?.length) return true;
    const user = ctx.switchToHttp().getRequest<AuthedRequest>().user;
    if (!user) throw apiError(401, 'UNAUTHENTICATED', 'Please sign in to continue');
    if (!needed.every((p) => can(user, p))) {
      throw apiError(403, 'FORBIDDEN', 'You do not have permission to do this');
    }
    return true;
  }
}
