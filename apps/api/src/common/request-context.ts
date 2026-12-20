import { AsyncLocalStorage } from 'node:async_hooks';
import type { NextFunction, Request, Response } from 'express';

export interface RequestCtx {
  ip?: string;
  userAgent?: string;
}

export const requestStorage = new AsyncLocalStorage<RequestCtx>();
export const currentRequest = (): RequestCtx | undefined => requestStorage.getStore();

export function requestContextMiddleware(req: Request, _res: Response, next: NextFunction) {
  requestStorage.run({ ip: req.ip, userAgent: req.headers['user-agent'] }, next);
}
