import 'reflect-metadata';
import { Logger } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import { AppModule } from './app.module';
import { configureApp } from './bootstrap';
import { getEnv } from './config/env';

async function bootstrap() {
  const env = getEnv();
  const app = await NestFactory.create<NestExpressApplication>(AppModule, { bodyParser: true });
  configureApp(app);

  if (env.swaggerEnabled) {
    const config = new DocumentBuilder()
      .setTitle('YHAP LMS API')
      .setDescription('Backend for the Young Health Ambassador Programme LMS')
      .setVersion('0.1')
      .addBearerAuth()
      .addCookieAuth('yhap_at')
      .build();
    SwaggerModule.setup('api/docs', app, SwaggerModule.createDocument(app, config));
  }

  await app.listen(env.port);
  new Logger('Bootstrap').log(`API ready on http://localhost:${env.port}/api/v1` + (env.swaggerEnabled ? ` (docs: /api/docs)` : ''));
}
bootstrap();
