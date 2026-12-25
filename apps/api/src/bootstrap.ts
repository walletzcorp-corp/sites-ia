import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';
import { RequestMethod, INestApplication } from '@nestjs/common';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import * as express from 'express';
import { AppModule } from './app.module';

export async function createApp(opts: { swagger?: boolean } = {}): Promise<INestApplication> {
  const app = await NestFactory.create(AppModule, { logger: process.env.NODE_ENV === 'test' ? false : ['error', 'warn', 'log'] });
  (app as any).set?.('trust proxy', 1);
  app.setGlobalPrefix('v1', { exclude: [{ path: 's/:slug', method: RequestMethod.GET }, { path: 's/:slug/*', method: RequestMethod.GET }] });
  app.use(express.json({ limit: '2mb' }));
  app.use((_req: express.Request, res: express.Response, next: express.NextFunction) => { res.setHeader('X-Content-Type-Options', 'nosniff'); res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin'); next(); });
  const origins = (process.env.WEB_ORIGINS ?? 'http://localhost:3010').split(',');
  app.enableCors({ origin: (o, cb) => cb(null, true), credentials: false, methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'], allowedHeaders: ['Authorization', 'Content-Type', 'X-Trace-Id'] });
  void origins;
  if (opts.swagger) {
    const doc = SwaggerModule.createDocument(app, new DocumentBuilder().setTitle('Walletz Sites AI API').setVersion('0.1.0').addBearerAuth().build());
    SwaggerModule.setup('docs', app, doc);
  }
  return app;
}
