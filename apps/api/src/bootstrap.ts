import { ValidationPipe } from '@nestjs/common';
import type { NestExpressApplication } from '@nestjs/platform-express';
import cookieParser from 'cookie-parser';
import helmet from 'helmet';
import { getEnv } from './config/env';
import { requestContextMiddleware } from './common/request-context';

/** Shared by main.ts and the end-to-end tests so both run the same middleware. */
export function configureApp(app: NestExpressApplication) {
  const env = getEnv();
  if (env.trustProxy) app.set('trust proxy', env.trustProxy);
  app.useBodyParser('json', { limit: '5mb' });
  app.use(helmet({ crossOriginResourcePolicy: { policy: 'cross-origin' } }));
  app.use(cookieParser());
  app.use(requestContextMiddleware);
  app.enableCors({ origin: env.webOrigins, credentials: true });
  app.setGlobalPrefix('api/v1');
  app.useGlobalPipes(new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true }));
  app.enableShutdownHooks();
  return app;
}
