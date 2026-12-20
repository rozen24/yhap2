import { HttpException } from '@nestjs/common';

/** Error with a stable machine-readable `code` the web app can switch on. */
export function apiError(status: number, code: string, message: string, extra: Record<string, unknown> = {}) {
  return new HttpException({ statusCode: status, code, message, ...extra }, status);
}
