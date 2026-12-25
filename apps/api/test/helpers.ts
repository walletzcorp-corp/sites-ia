import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import sharp from 'sharp';
import { PrismaClient } from '@prisma/client';
import { AppModule } from '../src/app.module';
import { LLM, LlmProvider } from '../src/ai';
import { createApp } from '../src/bootstrap';
import { DEV_PASSWORD, seed } from '../src/seed';

export class StubLlm implements LlmProvider {
  name = 'stub-test'; mode: 'ok' | 'fail' | 'badjson' | 'invented' | 'edit' | 'badedit' = 'ok'; calls = 0; on = true;
  configured() { return this.on; }
  async complete(system: string, user: string) {
    this.calls++;
    if (this.mode === 'fail') throw new Error('Provedor de IA respondeu 503');
    if (this.mode === 'badjson') return { text: 'não é json', inputTokens: 10, outputTokens: 5, model: 'stub' };
    if (system.includes('edita sites')) {
      const id = user.match(/"id":"(hero_[^"]+)"/)?.[1] ?? '';
      const ops = this.mode === 'badedit' ? [{ op: 'setProps', sectionId: id, props: { primaryCta: { label: 'x', href: 'javascript:alert(1)' } } }] : [{ op: 'setTheme', theme: { background: '#0a1f44', surface: '#10305f', text: '#ffffff', muted: '#c8d3e8' } }];
      return { text: JSON.stringify({ summary: 'Fundo azul-marinho', ops }), inputTokens: 100, outputTokens: 50, model: 'stub' };
    }
    const copy = this.mode === 'invented'
      ? { hero: { title: 'Há 25 anos atendendo 10.000 clientes', subtitle: 'Referência em qualidade.' }, about: { text: 'Fundada em 1999 por especialistas.' } }
      : { hero: { title: 'Sabor que acolhe', subtitle: 'Cozinha caseira com ingredientes selecionados.' }, about: { text: 'Uma casa dedicada à boa mesa.' }, services: [{ index: 0, text: 'Prato preparado na hora.' }], seo: { title: 'Casa Demo | Restaurante em Curitiba', description: 'Restaurante demonstrativo em Curitiba com cardápio, horários e reservas pelo WhatsApp.' } };
    return { text: JSON.stringify(copy), inputTokens: 800, outputTokens: 400, model: 'stub' };
  }
}

export interface Ctx { app: INestApplication; prisma: PrismaClient; llm: StubLlm; http: ReturnType<typeof request>; base: string }

export async function boot(): Promise<Ctx> {
  const llm = new StubLlm();
  const prisma = new PrismaClient();
  await prisma.$executeRawUnsafe('TRUNCATE organizations, users, memberships, clients, sites, site_versions, media_assets, contacts, deployments, deployment_logs, approval_requests, approval_comments, ai_generations, analytics_events, domains, audit_logs, plans CASCADE');
  await seed(prisma);
  const mod = await Test.createTestingModule({ imports: [AppModule] }).overrideProvider(LLM).useValue(llm).compile();
  const app = mod.createNestApplication();
  // replica o bootstrap (prefixo, json)
  const { RequestMethod } = await import('@nestjs/common');
  app.setGlobalPrefix('v1', { exclude: [{ path: 's/:slug', method: RequestMethod.GET }, { path: 's/:slug/*', method: RequestMethod.GET }] });
  app.enableCors();
  await app.listen(0);
  const port = (app.getHttpServer().address() as { port: number }).port;
  process.env.PORT = String(port);
  void createApp;
  return { app, prisma, llm, http: request(app.getHttpServer()), base: `http://localhost:${port}` };
}

export async function login(c: Ctx, email: string, password = DEV_PASSWORD) {
  const r = await c.http.post('/v1/auth/login').send({ email, password });
  return { token: r.body.token as string, res: r };
}
export const auth = (t: string) => ({ Authorization: `Bearer ${t}` });
export async function png(w = 300, h = 200) { return sharp({ create: { width: w, height: h, channels: 3, background: '#336699' } }).png().toBuffer(); }
export async function jpg() { return sharp({ create: { width: 300, height: 200, channels: 3, background: '#993333' } }).jpeg().toBuffer(); }
export async function webp() { return sharp({ create: { width: 300, height: 200, channels: 3, background: '#339933' } }).webp().toBuffer(); }
export const briefing = (o: Record<string, unknown> = {}) => ({ segment: 'restaurante', city: 'Curitiba', description: 'Restaurante demonstrativo.', services: [{ title: 'Prato A', text: '', price: 'R$ 10,00' }, { title: 'Prato B', text: 'Descrição B' }], differentials: ['Ambiente familiar'], about: 'Casa demonstrativa.', faq: [{ q: 'Aceitam reserva?', a: 'Sim, pelo WhatsApp.' }], contact: { whatsapp: '5541987654321', phone: '(41) 3222-1100', email: 'contato@casademo.test', address: 'Rua Demonstrativa, 100 - Curitiba', hours: [{ days: 'Seg a Sáb', time: '11h às 22h' }] }, assetsAuthorized: true, ...o });
