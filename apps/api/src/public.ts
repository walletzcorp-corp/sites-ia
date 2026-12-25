import { Body, Controller, Get, Headers, HttpException, Ip, NotFoundException, Param, Patch, Post, Query, Req, Res } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { promises as fs } from 'fs';
import * as path from 'path';
import { createHash } from 'crypto';
import { z } from 'zod';
import { ADMIN, Auth, AuditService, CurrentAuth, EDIT, Public, PrismaService, RL, Roles, STAFF, parse, sha256, uuid7 } from './common';
import { Hosting } from './publish';

const MIME: Record<string, string> = { '.html': 'text/html; charset=utf-8', '.css': 'text/css', '.js': 'text/javascript', '.xml': 'application/xml', '.txt': 'text/plain; charset=utf-8', '.webp': 'image/webp', '.png': 'image/png', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml', '.ico': 'image/x-icon' };

@Controller()
export class HostingController {
  constructor(private prisma: PrismaService) {}
  private async dirFor(slug: string): Promise<string | null> {
    const hit = Hosting.cache.get(slug);
    if (hit && Date.now() - hit.at < 30_000) return hit.dir;
    const site = await this.prisma.site.findUnique({ where: { slug }, select: { id: true } });
    if (!site) return null;
    const dep = await this.prisma.deployment.findFirst({ where: { siteId: site.id, isCurrent: true } });
    if (!dep?.buildPath) return null;
    Hosting.cache.set(slug, { dir: dep.buildPath, at: Date.now() });
    return dep.buildPath;
  }
  @Public() @Get('s/:slug') async root(@Param('slug') slug: string, @Req() req: any, @Res() res: any) {
    if (String(req.originalUrl).split('?')[0].endsWith('/')) return this.serve(slug, { '0': '' }, res);
    return res.redirect(301, `/s/${slug}/`);
  }
  @Public() @Get('s/:slug/*') async serve(@Param('slug') slug: string, @Param() p: Record<string, string>, @Res() res: any) {
    const dir = await this.dirFor(slug);
    if (!dir) return res.status(404).type('text/plain').send('Site não publicado');
    const rel = decodeURIComponent(p['0'] ?? '');
    let target = path.resolve(dir, rel || 'index.html');
    if (!target.startsWith(path.resolve(dir) + path.sep) && target !== path.resolve(dir)) return res.status(403).send('Acesso negado');
    try { const st = await fs.stat(target); if (st.isDirectory()) target = path.join(target, 'index.html'); await fs.access(target); }
    catch { res.status(404).type('text/html; charset=utf-8'); try { return res.send(await fs.readFile(path.join(dir, '404.html'))); } catch { return res.send('Não encontrado'); } }
    res.set({ 'Content-Type': MIME[path.extname(target)] ?? 'application/octet-stream', 'X-Content-Type-Options': 'nosniff', 'Cache-Control': target.endsWith('.html') ? 'no-cache' : 'public, max-age=3600' });
    return res.send(await fs.readFile(target));
  }
}

const FormIn = z.object({ name: z.string().max(200).optional(), phone: z.string().max(40).optional(), email: z.string().max(200).optional(), service: z.string().max(120).optional(), message: z.string().max(2000).optional(), subject: z.string().max(200).optional(), page: z.string().max(300).optional(), utm: z.string().max(500).optional(), website: z.string().optional(), _elapsed: z.number().optional() });

@Controller('public')
export class PublicFormsController {
  constructor(private prisma: PrismaService, private audit: AuditService) {}
  private async liveSite(id: string) {
    if (!/^[0-9a-f-]{36}$/.test(id)) throw new NotFoundException('Site não encontrado');
    const s = await this.prisma.site.findUnique({ where: { id } });
    if (!s || !(await this.prisma.deployment.findFirst({ where: { siteId: id, isCurrent: true } }))) throw new NotFoundException('Site não encontrado');
    return s;
  }
  @Public() @Throttle({ default: { limit: RL(15), ttl: 60000 } }) @Post('forms/:siteId')
  async submit(@Param('siteId') siteId: string, @Body() body: unknown) {
    const site = await this.liveSite(siteId);
    const d = parse(FormIn, body);
    if (d.website) throw new HttpException('Envio rejeitado', 400);
    if ((d._elapsed ?? 99999) < 1500) throw new HttpException('Envio rápido demais. Tente novamente.', 400);
    const email = d.email?.trim().toLowerCase(); const phone = d.phone?.replace(/\D/g, '');
    if (!d.name?.trim() && !phone && !email) throw new HttpException('Informe ao menos nome, telefone ou e-mail', 400);
    if (email && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) throw new HttpException('E-mail inválido', 400);
    if (phone && (phone.length < 10 || phone.length > 13)) throw new HttpException('Telefone inválido', 400);
    const bucket = new Date().toISOString().slice(0, 13); // 1 envio idêntico por hora
    const dedupeKey = sha256([email, phone, d.name?.trim().toLowerCase(), d.message?.trim(), d.service, bucket].join('|'));
    const exist = await this.prisma.contact.findUnique({ where: { siteId_dedupeKey: { siteId, dedupeKey } } });
    if (exist) return { ok: true, id: exist.id, duplicate: true };
    const c = await this.prisma.contact.create({ data: { id: uuid7(), orgId: site.orgId, clientId: site.clientId, siteId, name: d.name?.trim(), phone: d.phone?.trim(), email, service: d.service, message: [d.subject, d.message].filter(Boolean).join(' — ') || undefined, page: d.page, utm: d.utm, dedupeKey } });
    await this.prisma.analyticsEvent.create({ data: { id: uuid7(), orgId: site.orgId, siteId, type: 'form_submit_confirmed', path: d.page } });
    return { ok: true, id: c.id };
  }
  @Public() @Throttle({ default: { limit: RL(120), ttl: 60000 } }) @Post('sites/:siteId/events')
  async event(@Param('siteId') siteId: string, @Body() body: unknown, @Headers('user-agent') ua = '') {
    const site = await this.liveSite(siteId);
    const d = parse(z.object({ type: z.enum(['page_view', 'click_whatsapp', 'click_phone', 'click_email', 'click_social', 'click_maps', 'click_cta', 'form_submit']), path: z.string().max(300).optional(), detail: z.string().max(300).nullish(), ref: z.string().max(300).nullish() }), body);
    if (d.type === 'form_submit') return { ok: true }; // tentativa de envio não é conversão; confirmada pelo registro do contato
    const device = /mobile|android|iphone/i.test(ua) ? 'mobile' : /ipad|tablet/i.test(ua) ? 'tablet' : 'desktop';
    await this.prisma.analyticsEvent.create({ data: { id: uuid7(), orgId: site.orgId, siteId, type: d.type, path: d.path, detail: d.detail ?? undefined, referrer: d.ref ? (() => { try { return new URL(d.ref!).hostname; } catch { return undefined; } })() : undefined, device } });
    return { ok: true };
  }
}

@Controller()
export class InboxController {
  constructor(private prisma: PrismaService, private audit: AuditService) {}
  private scope(a: Auth) { return { orgId: a.orgId, ...(a.clientId ? { clientId: a.clientId } : {}) }; }
  @Get('contacts') list(@CurrentAuth() a: Auth, @Query('status') status?: string, @Query('siteId') siteId?: string, @Query('q') q?: string) {
    return this.prisma.contact.findMany({ where: { ...this.scope(a), ...(status ? { status } : {}), ...(siteId ? { siteId } : {}), ...(q ? { OR: [{ name: { contains: q, mode: 'insensitive' } }, { email: { contains: q, mode: 'insensitive' } }, { phone: { contains: q } }, { message: { contains: q, mode: 'insensitive' } }] } : {}) }, orderBy: { createdAt: 'desc' }, take: 300 });
  }
  @Roles(...STAFF) @Patch('contacts/:id') async update(@CurrentAuth() a: Auth, @Param('id') id: string, @Body() body: unknown) {
    const d = parse(z.object({ status: z.enum(['NEW', 'IN_PROGRESS', 'DONE', 'SPAM']).optional(), assigneeId: z.string().nullable().optional(), notes: z.string().max(2000).optional() }), body);
    if (d.assigneeId && !(await this.prisma.membership.findUnique({ where: { userId_orgId: { userId: d.assigneeId, orgId: a.orgId } } }))) throw new HttpException('Responsável não pertence à organização', 400);
    const r = await this.prisma.contact.updateMany({ where: { id, ...this.scope(a) }, data: d });
    if (!r.count) throw new NotFoundException('Contato não encontrado');
    await this.audit.log(a, 'contact.update', 'contact', id, d as Record<string, unknown>); return { ok: true };
  }
  @Roles(...STAFF) @Get('contacts-export') async export(@CurrentAuth() a: Auth, @Res() res: any, @Query('siteId') siteId?: string) {
    const rows = await this.prisma.contact.findMany({ where: { ...this.scope(a), ...(siteId ? { siteId } : {}) }, orderBy: { createdAt: 'desc' }, take: 5000 });
    const safe = (v: unknown) => { let s = String(v ?? ''); if (/^[=+\-@\t\r]/.test(s)) s = "'" + s; return `"${s.replace(/"/g, '""')}"`; };
    const csv = ['data,site,nome,telefone,email,servico,mensagem,status,origem'].concat(rows.map((r) => [r.createdAt.toISOString(), r.siteId, r.name, r.phone, r.email, r.service, r.message, r.status, r.page].map(safe).join(','))).join('\n');
    await this.audit.log(a, 'contact.export', 'contact', undefined, { count: rows.length });
    res.set({ 'Content-Type': 'text/csv; charset=utf-8', 'Content-Disposition': 'attachment; filename="contatos.csv"' }); res.send('\ufeff' + csv);
  }
  @Get('sites/:id/analytics') async analytics(@CurrentAuth() a: Auth, @Param('id') id: string, @Query('days') days = '30') {
    const site = await this.prisma.site.findFirst({ where: { id, ...this.scope(a) } });
    if (!site) throw new NotFoundException('Site não encontrado');
    const since = new Date(Date.now() - (Math.min(+days || 30, 365)) * 86400000);
    const g = await this.prisma.analyticsEvent.groupBy({ by: ['type'], where: { siteId: id, createdAt: { gte: since } }, _count: true });
    const t = Object.fromEntries(g.map((x) => [x.type, x._count]));
    const paths = await this.prisma.analyticsEvent.groupBy({ by: ['path'], where: { siteId: id, type: 'page_view', createdAt: { gte: since } }, _count: true, orderBy: { _count: { path: 'desc' } }, take: 10 });
    const devices = await this.prisma.analyticsEvent.groupBy({ by: ['device'], where: { siteId: id, type: 'page_view', createdAt: { gte: since } }, _count: true });
    const refs = await this.prisma.analyticsEvent.groupBy({ by: ['referrer'], where: { siteId: id, type: 'page_view', createdAt: { gte: since } }, _count: true, orderBy: { _count: { referrer: 'desc' } }, take: 10 });
    return { days: +days, pageViews: t.page_view ?? 0, whatsappClicks: t.click_whatsapp ?? 0, phoneClicks: t.click_phone ?? 0, socialClicks: t.click_social ?? 0, formsConfirmed: t.form_submit_confirmed ?? 0, topPages: paths.map((p) => ({ path: p.path, views: p._count })), devices: devices.map((d) => ({ device: d.device, views: d._count })), referrers: refs.map((r) => ({ referrer: r.referrer ?? 'direto', views: r._count })), note: 'Cliques em WhatsApp e envios de formulário não equivalem a vendas; conversão confirmada = contato registrado.' };
  }
}

@Controller('dashboard')
export class DashboardController {
  constructor(private prisma: PrismaService) {}
  @Get() async get(@CurrentAuth() a: Auth) {
    const scope = { orgId: a.orgId, ...(a.clientId ? { clientId: a.clientId } : {}) };
    const [clients, sites, byStatus, pubs, contacts, views, conv, ai, noDomain, recent, clientsList] = await Promise.all([
      a.clientId ? 1 : this.prisma.client.count({ where: { orgId: a.orgId, archivedAt: null } }),
      this.prisma.site.count({ where: { ...scope, archivedAt: null } }),
      this.prisma.site.groupBy({ by: ['status'], where: { ...scope, archivedAt: null }, _count: true }),
      this.prisma.deployment.count({ where: { orgId: a.orgId, status: { in: ['PUBLISHED', 'SUPERSEDED'] } } }),
      this.prisma.contact.count({ where: scope }),
      this.prisma.analyticsEvent.count({ where: { orgId: a.orgId, type: 'page_view' } }),
      this.prisma.analyticsEvent.count({ where: { orgId: a.orgId, type: 'form_submit_confirmed' } }),
      this.prisma.aiGeneration.aggregate({ where: { orgId: a.orgId, status: 'SUCCEEDED', createdAt: { gte: new Date(new Date().getFullYear(), new Date().getMonth(), 1) } }, _sum: { inputTokens: true, outputTokens: true }, _count: true }),
      this.prisma.site.count({ where: { ...scope, archivedAt: null, status: 'PUBLISHED', NOT: { id: { in: (await this.prisma.domain.findMany({ where: { orgId: a.orgId, status: 'VERIFIED' }, select: { siteId: true } })).map((d) => d.siteId) } } } }),
      this.prisma.auditLog.findMany({ where: { orgId: a.orgId }, orderBy: { createdAt: 'desc' }, take: 10 }),
      a.clientId ? [] : this.prisma.client.findMany({ where: { orgId: a.orgId, archivedAt: null, contractValueCents: { not: null } }, select: { contractValueCents: true } }),
    ]);
    const st = Object.fromEntries(byStatus.map((x) => [x.status, x._count]));
    return {
      clients, sites, published: await this.prisma.deployment.count({ where: { ...(a.clientId ? { site: { clientId: a.clientId } } : {}), orgId: a.orgId, isCurrent: true } }), inDevelopment: (st.DRAFT ?? 0) + (st.GENERATING ?? 0) + (st.READY_FOR_REVIEW ?? 0), awaitingApproval: st.AWAITING_APPROVAL ?? 0, failed: st.FAILED ?? 0, withoutDomain: noDomain,
      deployments: pubs, contacts, visits: views, conversions: conv,
      ai: { generations: ai._count, inputTokens: ai._sum.inputTokens ?? 0, outputTokens: ai._sum.outputTokens ?? 0, costUsd: null as number | null },
      recurringRevenueCents: (clientsList as { contractValueCents: number | null }[]).reduce((s, c) => s + (c.contractValueCents ?? 0), 0),
      recent: recent.map((r) => ({ id: r.id, action: r.action, entity: r.entity, entityId: r.entityId, at: r.createdAt })), byStatus: st,
    };
  }
}
void ADMIN; void EDIT; void Ip; void Req; void createHash;
