import { BadRequestException, Body, Controller, Delete, Get, HttpException, Injectable, NotFoundException, Param, Patch, Post, Put, Query, Res } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { Prisma } from '@prisma/client';
import { BriefingSchema, SiteDoc, TEMPLATES, TEMPLATE_KEYS, TemplateKey, brokenLinks, generateSiteDoc, renderPage, seoCheck, validateSiteDoc } from '@walletz/site-engine';
import { createHash } from 'crypto';
import { z } from 'zod';
import { ADMIN, Auth, AuditService, CurrentAuth, EDIT, Public, PrismaService, Roles, STAFF, parse, slugify, uuid7, newToken } from './common';
import { MediaService } from './media';

export const API_URL = () => process.env.PUBLIC_API_URL ?? 'http://localhost:3020/v1';
export const hashDoc = (d: unknown) => createHash('sha256').update(JSON.stringify(d)).digest('hex').slice(0, 16);

@Injectable()
export class SitesService {
  constructor(public prisma: PrismaService, public audit: AuditService, public media: MediaService) {}

  async load(a: Auth, id: string) {
    const s = await this.prisma.site.findFirst({ where: { id, orgId: a.orgId, ...(a.clientId ? { clientId: a.clientId } : {}) }, include: { client: { select: { id: true, legalName: true, tradeName: true } } } });
    if (!s) throw new NotFoundException('Site não encontrado');
    return s;
  }
  async latest(siteId: string) {
    const v = await this.prisma.siteVersion.findFirst({ where: { siteId }, orderBy: { number: 'desc' } });
    if (!v) throw new NotFoundException('Site sem versões');
    return v;
  }
  async uniqueSlug(base: string) {
    let slug = slugify(base); let n = 1;
    while (await this.prisma.site.findUnique({ where: { slug } })) slug = `${slugify(base).slice(0, 34)}-${++n}`;
    return slug;
  }
  /** Cria a versão (ou atualiza o rascunho em autosave) com controle de concorrência por hash. */
  async saveDoc(a: Auth, siteId: string, docIn: unknown, o: { source: string; note?: string; baseHash?: string; autosave?: boolean }) {
    const v = validateSiteDoc(docIn);
    if (!v.ok) throw new BadRequestException({ message: 'Documento inválido: ' + v.errors.slice(0, 5).join('; '), details: v.errors });
    const doc = v.doc; const hash = hashDoc(doc);
    return this.prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM sites WHERE id = ${siteId} FOR UPDATE`;
      const site = await tx.site.findUniqueOrThrow({ where: { id: siteId } });
      const last = await tx.siteVersion.findFirst({ where: { siteId }, orderBy: { number: 'desc' } });
      if (o.baseHash && last && last.contentHash !== o.baseHash) throw new HttpException({ message: 'Conflito: o site foi alterado por outra sessão. Recarregue para ver a versão mais recente.', details: { currentHash: last.contentHash, currentVersion: last.number } }, 409);
      if (last && last.contentHash === hash) return { number: last.number, hash, changed: false };
      let number = (last?.number ?? 0) + 1;
      const refd = last ? (await tx.approvalRequest.count({ where: { siteId, versionNumber: last.number } })) + (await tx.deployment.count({ where: { siteId, versionNumber: last.number } })) : 1;
      if (o.autosave && last && last.source === 'MANUAL' && last.createdBy === a.userId && refd === 0) {
        await tx.siteVersion.update({ where: { id: last.id }, data: { doc: doc as object, contentHash: hash } });
        number = last.number;
      } else {
        await tx.siteVersion.create({ data: { id: uuid7(), orgId: a.orgId, siteId, number, doc: doc as object, source: o.source, note: o.note, contentHash: hash, createdBy: a.userId } });
        await tx.site.update({ where: { id: siteId }, data: { version: number } });
      }
      // Alteração material invalida aprovação anterior.
      if (['APPROVED', 'AWAITING_APPROVAL'].includes(site.status)) {
        await tx.approvalRequest.updateMany({ where: { siteId, status: 'PENDING' }, data: { status: 'REVOKED' } });
        await tx.site.update({ where: { id: siteId }, data: { status: 'READY_FOR_REVIEW' } });
      } else if (['ROLLED_BACK', 'FAILED'].includes(site.status)) await tx.site.update({ where: { id: siteId }, data: { status: 'READY_FOR_REVIEW' } });
      return { number, hash, changed: true };
    });
  }
  async renderDoc(orgId: string, doc: SiteDoc, slug: string, base: string, token?: string) {
    const resolved = await this.media.resolve(orgId, doc, 'signed');
    return resolved;
  }
}

const NewSite = z.object({
  clientId: z.string(), name: z.string().min(2).max(120),
  mode: z.enum(['template', 'briefing']),
  templateKey: z.enum(TEMPLATE_KEYS).optional(),
  briefing: z.unknown(),
});

@Controller()
export class SitesController {
  constructor(private s: SitesService, private jwt: JwtService) {}
  private get prisma() { return this.s.prisma; }

  @Roles(...STAFF) @Get('templates') templates() { return TEMPLATES; }

  @Get('sites') async list(@CurrentAuth() a: Auth, @Query('status') status?: string, @Query('clientId') clientId?: string, @Query('q') q?: string, @Query('archived') archived?: string) {
    const sites = await this.prisma.site.findMany({
      where: { orgId: a.orgId, ...(a.clientId ? { clientId: a.clientId } : clientId ? { clientId } : {}), ...(status ? { status: status as never } : {}), ...(archived === '1' ? { archivedAt: { not: null } } : { archivedAt: null }), ...(q ? { name: { contains: q, mode: 'insensitive' } } : {}) },
      orderBy: { updatedAt: 'desc' }, include: { client: { select: { id: true, legalName: true, tradeName: true } }, deployments: { where: { isCurrent: true }, take: 1 } },
    });
    return sites.map((x) => ({ id: x.id, name: x.name, slug: x.slug, status: x.status, templateKey: x.templateKey, version: x.version, client: x.client, updatedAt: x.updatedAt, publishedUrl: x.deployments[0]?.url ?? null, publishedAt: x.deployments[0]?.createdAt ?? null, responsibleId: x.responsibleId }));
  }

  @Roles(...EDIT) @Post('sites') async create(@CurrentAuth() a: Auth, @Body() body: unknown) {
    const d = parse(NewSite, body);
    const client = await this.prisma.client.findFirst({ where: { id: d.clientId, orgId: a.orgId, archivedAt: null } });
    if (!client) throw new NotFoundException('Cliente não encontrado ou arquivado');
    const raw = (d.briefing ?? {}) as Record<string, unknown>;
    const bp = BriefingSchema.safeParse({ companyName: client.tradeName ?? client.legalName, segment: d.templateKey ?? 'servicos', city: client.city ?? '', ...raw });
    if (!bp.success) throw new BadRequestException('Briefing inválido: ' + bp.error.issues.map((i) => `${i.path.join('.')} ${i.message}`).join('; '));
    const gen = generateSiteDoc(bp.data, d.templateKey as TemplateKey | undefined);
    const id = uuid7(); const slug = await this.s.uniqueSlug(d.name);
    await this.prisma.site.create({ data: { id, orgId: a.orgId, clientId: client.id, name: d.name, slug, templateKey: d.templateKey ?? bp.data.segment, briefing: bp.data as object, responsibleId: a.userId, status: 'DRAFT' } });
    await this.s.saveDoc(a, id, gen.doc, { source: d.mode === 'template' ? 'TEMPLATE' : 'BRIEFING', note: 'Versão inicial' });
    await this.s.audit.log(a, 'site.create', 'site', id, { clientId: client.id, mode: d.mode });
    return { id, slug, pendencies: gen.pendencies };
  }

  @Get('sites/:id') async get(@CurrentAuth() a: Auth, @Param('id') id: string) {
    const site = await this.s.load(a, id); const v = await this.s.latest(id);
    const appr = await this.prisma.approvalRequest.findFirst({ where: { siteId: id, versionNumber: v.number, status: 'APPROVED' } });
    const dep = await this.prisma.deployment.findFirst({ where: { siteId: id, isCurrent: true } });
    return { site: { id: site.id, name: site.name, slug: site.slug, status: site.status, client: site.client, templateKey: site.templateKey, version: v.number }, doc: v.doc, hash: v.contentHash, approved: !!appr, publishedVersion: dep?.versionNumber ?? null, publishedUrl: dep?.url ?? null };
  }

  @Roles(...EDIT) @Put('sites/:id/doc') async save(@CurrentAuth() a: Auth, @Param('id') id: string, @Body() body: unknown) {
    await this.s.load(a, id);
    const d = parse(z.object({ doc: z.unknown(), baseHash: z.string().optional(), autosave: z.boolean().optional(), note: z.string().max(200).optional() }), body);
    const r = await this.s.saveDoc(a, id, d.doc, { source: 'MANUAL', note: d.note, baseHash: d.baseHash, autosave: d.autosave });
    if (r.changed && !d.autosave) await this.s.audit.log(a, 'site.save', 'site', id, { version: r.number });
    return r;
  }

  @Roles(...EDIT) @Patch('sites/:id') async rename(@CurrentAuth() a: Auth, @Param('id') id: string, @Body() body: unknown) {
    await this.s.load(a, id);
    const d = parse(z.object({ name: z.string().min(2).max(120) }), body);
    await this.prisma.site.update({ where: { id }, data: { name: d.name } });
    await this.s.audit.log(a, 'site.rename', 'site', id, { name: d.name });
    return { ok: true };
  }
  @Roles(...EDIT) @Post('sites/:id/duplicate') async duplicate(@CurrentAuth() a: Auth, @Param('id') id: string) {
    const site = await this.s.load(a, id); const v = await this.s.latest(id);
    const nid = uuid7(); const slug = await this.s.uniqueSlug(site.name + ' copia');
    await this.prisma.site.create({ data: { id: nid, orgId: a.orgId, clientId: site.clientId, name: `${site.name} (cópia)`, slug, templateKey: site.templateKey, briefing: (site.briefing ?? undefined) as Prisma.InputJsonValue | undefined, responsibleId: a.userId } });
    await this.s.saveDoc(a, nid, v.doc, { source: 'DUPLICATE', note: `Copiado de ${site.name}` });
    await this.s.audit.log(a, 'site.duplicate', 'site', nid, { from: id });
    return { id: nid, slug };
  }
  @Roles(...ADMIN) @Post('sites/:id/archive') async archive(@CurrentAuth() a: Auth, @Param('id') id: string) {
    await this.s.load(a, id);
    await this.prisma.site.update({ where: { id }, data: { archivedAt: new Date(), status: 'ARCHIVED' } });
    await this.s.audit.log(a, 'site.archive', 'site', id); return { ok: true };
  }
  @Roles(...ADMIN) @Delete('sites/:id') async remove(@CurrentAuth() a: Auth, @Param('id') id: string) {
    const site = await this.s.load(a, id);
    if (await this.prisma.deployment.count({ where: { siteId: id, status: { in: ['PUBLISHED', 'SUPERSEDED', 'UNPUBLISHED'] } } })) throw new HttpException('Site já foi publicado. Arquive em vez de excluir.', 409);
    await this.prisma.$transaction([this.prisma.contact.deleteMany({ where: { siteId: id } }), this.prisma.analyticsEvent.deleteMany({ where: { siteId: id } }), this.prisma.approvalRequest.deleteMany({ where: { siteId: id } }), this.prisma.domain.deleteMany({ where: { siteId: id } }), this.prisma.site.delete({ where: { id } })]);
    await this.s.audit.log(a, 'site.delete', 'site', id, { name: site.name }); return { ok: true };
  }

  @Get('sites/:id/versions') async versions(@CurrentAuth() a: Auth, @Param('id') id: string) {
    await this.s.load(a, id);
    return this.prisma.siteVersion.findMany({ where: { siteId: id }, orderBy: { number: 'desc' }, select: { number: true, source: true, note: true, contentHash: true, createdAt: true, createdBy: true }, take: 100 });
  }
  @Get('sites/:id/versions/:n') async version(@CurrentAuth() a: Auth, @Param('id') id: string, @Param('n') n: string) {
    await this.s.load(a, id);
    const v = await this.prisma.siteVersion.findUnique({ where: { siteId_number: { siteId: id, number: +n } } });
    if (!v) throw new NotFoundException('Versão não encontrada'); return v;
  }
  @Get('sites/:id/diff') async diff(@CurrentAuth() a: Auth, @Param('id') id: string, @Query('from') from: string, @Query('to') to: string) {
    await this.s.load(a, id);
    const [x, y] = await Promise.all([from, to].map((n) => this.prisma.siteVersion.findUnique({ where: { siteId_number: { siteId: id, number: +n } } })));
    if (!x || !y) throw new NotFoundException('Versão não encontrada');
    const flat = (d: any) => { const m = new Map<string, string>(); d.pages.forEach((p: any) => { m.set(`página ${p.title}`, JSON.stringify({ t: p.title, s: p.seoTitle, d: p.seoDescription })); p.sections.forEach((s: any) => m.set(`${p.title} › ${s.type}#${s.id}`, JSON.stringify({ v: s.variant, h: s.hidden, p: s.props }))); }); m.set('tema', JSON.stringify(d.theme)); m.set('contato', JSON.stringify(d.contact)); m.set('marca', JSON.stringify(d.brand)); return m; };
    const A = flat(x.doc), B = flat(y.doc); const out: { item: string; change: string }[] = [];
    for (const [k, v] of B) { if (!A.has(k)) out.push({ item: k, change: 'adicionado' }); else if (A.get(k) !== v) out.push({ item: k, change: 'alterado' }); }
    for (const k of A.keys()) if (!B.has(k)) out.push({ item: k, change: 'removido' });
    return { from: +from, to: +to, changes: out };
  }
  @Roles(...EDIT) @Post('sites/:id/versions/:n/restore') async restore(@CurrentAuth() a: Auth, @Param('id') id: string, @Param('n') n: string) {
    await this.s.load(a, id);
    const v = await this.prisma.siteVersion.findUnique({ where: { siteId_number: { siteId: id, number: +n } } });
    if (!v) throw new NotFoundException('Versão não encontrada');
    const r = await this.s.saveDoc(a, id, v.doc, { source: 'RESTORE', note: `Restaurada da versão ${n}` });
    await this.s.audit.log(a, 'site.restore', 'site', id, { from: +n, to: r.number }); return r;
  }

  @Get('sites/:id/checks') async checks(@CurrentAuth() a: Auth, @Param('id') id: string) {
    await this.s.load(a, id); const doc = (await this.s.latest(id)).doc as unknown as SiteDoc;
    const flags: string[] = [];
    if (doc.contact.whatsappEnabled && doc.contact.whatsapp && /^55(41)?9{8,9}$|^(\d)\1{10,}$|9999999|0000000/.test(doc.contact.whatsapp)) flags.push('O número de WhatsApp parece ser de exemplo.');
    if (doc.contact.whatsappEnabled && !doc.contact.whatsapp) flags.push('WhatsApp ativado sem número.');
    return { seo: seoCheck(doc), brokenLinks: brokenLinks(doc), pendencies: doc.pendencies, warnings: flags, ok: !seoCheck(doc).some((i) => i.level === 'erro') && brokenLinks(doc).length === 0 && !flags.length };
  }

  @Post('sites/:id/preview-token') async previewToken(@CurrentAuth() a: Auth, @Param('id') id: string) {
    await this.s.load(a, id);
    const token = await this.jwt.signAsync({ typ: 'preview', site: id, org: a.orgId }, { expiresIn: '4h' });
    return { token, base: `${API_URL()}/public/preview/${token}` };
  }
}

@Controller('public/preview')
export class PreviewController {
  constructor(private s: SitesService, private jwt: JwtService) {}
  @Public() @Get(':token') async root(@Param('token') t: string, @Res() res: any) { return this.page(t, '', res); }
  @Public() @Get(':token/*') async sub(@Param('token') t: string, @Param() p: Record<string, string>, @Res() res: any) { return this.page(t, (p['0'] ?? '').replace(/\/$/, ''), res); }
  private async page(t: string, slug: string, res: any) {
    let p: any; try { p = await this.jwt.verifyAsync(t); } catch { throw new HttpException('Link de pré-visualização expirado', 403); }
    if (p.typ !== 'preview') throw new HttpException('Token inválido', 403);
    const site = await this.s.prisma.site.findFirst({ where: { id: p.site, orgId: p.org } });
    if (!site) throw new NotFoundException();
    const v = await this.s.latest(site.id);
    const doc = await this.s.media.resolve(site.orgId, v.doc as unknown as SiteDoc, 'signed');
    const page = doc.pages.find((x) => x.slug === slug);
    if (!page) throw new NotFoundException('Página não encontrada');
    const html = renderPage(doc, page, { siteId: site.id, apiBase: API_URL(), basePath: `/v1/public/preview/${t}`, preview: true });
    res.set({ 'Content-Type': 'text/html; charset=utf-8', 'X-Robots-Tag': 'noindex, nofollow', 'Cache-Control': 'no-store', 'Content-Security-Policy': "default-src 'none'; img-src 'self' data: http: https:; style-src 'unsafe-inline'; script-src 'unsafe-inline'; connect-src 'self'; frame-ancestors *" });
    res.send(html);
  }
}
void newToken;
