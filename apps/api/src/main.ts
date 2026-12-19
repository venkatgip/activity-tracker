import 'dotenv/config';
import { Logger } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { API_PREFIX } from '@tracker/shared';
import cookieParser from 'cookie-parser';
import type { NextFunction, Request, Response } from 'express';
import helmet from 'helmet';
import { AppModule } from './app.module.js';
import { requestInfo } from './common/audit.service.js';
import { loadEnv } from './config/env.js';

async function bootstrap() {
  const env = loadEnv(); // fails fast with a readable list of what is wrong
  const app = await NestFactory.create<NestExpressApplication>(AppModule);

  app.set('trust proxy', 1); // behind Caddy in production
  app.setGlobalPrefix(API_PREFIX.replace(/^\//, ''));
  app.use(helmet());
  app.use(cookieParser());
  // Remember where each request came from, so the activity log can record the IP address and browser.
  app.use((req: Request, _res: Response, next: NextFunction) => {
    requestInfo.run({ ip: req.ip, userAgent: String(req.headers['user-agent'] ?? '').slice(0, 300) }, next);
  });
  app.enableShutdownHooks();

  await app.listen(env.PORT);
  new Logger('Bootstrap').log(`API listening on http://localhost:${env.PORT}${API_PREFIX}`);
}

await bootstrap();
