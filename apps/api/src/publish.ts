import { Body, Controller, Delete, Get, HttpException, Injectable, NotFoundException, Param, Post, Query } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { SiteDoc, brokenLinks, buildSite, seoCheck, validateSiteDoc } from '@walletz/site-engine';
import { promises as fs } from 'fs';
import * as path from 'path';
import * as dns from 'dns/promises';
import { z } from 'zod';
import { ADMIN, Auth, CurrentAuth, EDIT, PUBLISH, Public, REVIEW, Roles, STAFF, newToken, parse, sha256, uuid7 } from './common';
import { API_URL, SitesService } from './sites';
import { STORAGE } from './media';

export const PUBLISH_DIR = path.join(STORAGE, 'published');
const origin = () => process.env.PUBLIC_SITES_ORIGIN ?? `http://localhost:${process.env.PORT ?? 3020}`;

@Injectable()
export class PublishService {
  constructor(private s: SitesService) {}
  private get prisma() { return this.s.prisma; }
  private async log(depId: string, level: string, message: string) { await this.prisma.deploymentLog.create({ data: { id: uuid7(), deploymentId: depId, level, message } }); }

  async verify(url: string, depId: string): Promise<number> {
    if (process.env.NODE_ENV === 'test' && process.env.WALLETZ_TEST_FAIL_VERIFY === '1') return 503;
    const u = new URL(url); const internal = process.env.PUBLIC_SITES_ORIGIN ? url : `http://127.0.0.1:${process.env.PORT ?? 3020}${u.pathname}`;
    let r: Response;
    try { r = await fetch(internal, { redirect: 'follow' }); } catch (e) { throw new Error(`fetch falhou em ${internal}: ${String((e as any)?.cause?.code ?? '') + ' ' + String((e as any)?.cause?.message ?? (e as Error).message)}`); }
    const body = await r.text();
    if (r.status === 200 && !body.includes(`name="walletz-deploy" content="${depId}"`)) return 409;
    return r.status;
  }

  async publish(a: Auth, siteId: string) {
    const site = await this.s.load(a, siteId);
    const v = await this.s.latest(siteId);
    const approved = await this.prisma.approvalRequest.findFirst({ where: { siteId, versionNumber: v.number, status: 'APPROVED' } });
    if (!approved) throw new HttpException('A versão atual não está aprovada. Solicite/registre a aprovação antes de publicar.', 409);
    const parsed = validateSiteDoc(v.doc);
    if (!parsed.ok) throw new HttpException({ message: 'Build inválido: ' + parsed.errors.slice(0, 3).join('; '), details: parsed.errors }, 422);
    const doc = parsed.doc;
    const bl = brokenLinks(doc); if (bl.length) throw new HttpException({ message: 'Build bloqueado: links internos quebrados: ' + bl.slice(0, 3).join(', '), details: bl }, 422);
    if (seoCheck(doc).some((i) => i.level === 'erro')) throw new HttpException({ message: 'Build bloqueado: corrija os erros de SEO (title/description/alt).', details: seoCheck(doc) }, 422);
    if (doc.contact.whatsappEnabled && doc.contact.whatsapp && /(\d)\1{8,}|9999999|0000000/.test(doc.contact.whatsapp)) throw new HttpException('Build bloqueado: o número de WhatsApp parece ser de exemplo.', 422);
    const busy = await this.prisma.deployment.findFirst({ where: { siteId, status: { in: ['BUILDING', 'DEPLOYING'] }, createdAt: { gt: new Date(Date.now() - 5 * 60000) } } });
    if (busy) throw new HttpException('Já existe uma publicação em andamento para este site.', 409);

    const depId = uuid7(); const t0 = Date.now();
    await this.prisma.deployment.create({ data: { id: depId, orgId: a.orgId, siteId, versionNumber: v.number, status: 'BUILDING', createdBy: a.userId } });
    const prevStatus = site.status;
    await this.prisma.site.update({ where: { id: siteId }, data: { status: 'BUILDING' } });
    await this.log(depId, 'info', `Build iniciado da versão ${v.number}`);
    const prev = await this.prisma.deployment.findFirst({ where: { siteId, isCurrent: true } });
    try {
      const used = new Set<string>();
      const resolved = await this.s.media.resolve(a.orgId, doc as SiteDoc, 'build', used);
      const base = `/s/${site.slug}`;
      const files = buildSite(resolved, { siteId, apiBase: API_URL(), basePath: base, siteUrl: `${origin()}${base}` });
      for (const k of Object.keys(files)) files[k] = files[k].replace('</head>', `<meta name="walletz-deploy" content="${depId}"></head>`);
      const dir = path.join(PUBLISH_DIR, siteId, depId); await fs.mkdir(dir, { recursive: true });
      let bytes = 0;
      for (const [rel, content] of Object.entries(files)) { const p = path.join(dir, rel); await fs.mkdir(path.dirname(p), { recursive: true }); await fs.writeFile(p, content); bytes += Buffer.byteLength(content); }
      if (used.size) {
        await fs.mkdir(path.join(dir, 'assets'), { recursive: true });
        for (const id of used) { const m = await this.prisma.mediaAsset.findUnique({ where: { id } }); if (m) { await fs.copyFile(path.join(STORAGE, m.storagePath), path.join(dir, 'assets', `${id}.webp`)); bytes += m.sizeBytes; } }
      }
      await this.log(depId, 'info', `Build concluído: ${Object.keys(files).length} arquivos, ${bytes} bytes`);
      await this.prisma.deployment.update({ where: { id: depId }, data: { status: 'DEPLOYING', buildPath: dir, fileCount: Object.keys(files).length, buildBytes: bytes, buildMs: Date.now() - t0 } });
      await this.prisma.site.update({ where: { id: siteId }, data: { status: 'DEPLOYING' } });
      const url = `${origin()}${base}/`;
      // Ativa a nova versão (troca atômica de ponteiro) e verifica; reverte se falhar.
      await this.prisma.$transaction([
        this.prisma.deployment.updateMany({ where: { siteId, isCurrent: true }, data: { isCurrent: false, status: 'SUPERSEDED' } }),
        this.prisma.deployment.update({ where: { id: depId }, data: { isCurrent: true, url } }),
      ]);
      Hosting.invalidate(site.slug);
      const code = await this.verify(url, depId);
      await this.log(depId, code === 200 ? 'info' : 'error', `Verificação HTTP ${url} → ${code}`);
      if (code !== 200) throw new Error(`Verificação HTTP falhou (status ${code})`);
      await this.prisma.deployment.update({ where: { id: depId }, data: { status: 'PUBLISHED', verifiedStatus: code, verifiedAt: new Date() } });
      await this.prisma.site.update({ where: { id: siteId }, data: { status: 'PUBLISHED', currentDeploymentId: depId } });
      await this.s.audit.log(a, 'site.publish', 'site', siteId, { deploymentId: depId, version: v.number });
      return { deploymentId: depId, url, status: 'PUBLISHED', verifiedStatus: code, https: false, note: 'Ambiente de homologação local (HTTP). HTTPS depende de destino externo autorizado.' };
    } catch (e) {
      const msg = (e as Error).message;
      await this.log(depId, 'error', msg);
      await this.prisma.$transaction([
        this.prisma.deployment.update({ where: { id: depId }, data: { status: 'FAILED', isCurrent: false, error: msg } }),
        ...(prev ? [this.prisma.deployment.update({ where: { id: prev.id }, data: { isCurrent: true, status: 'PUBLISHED' } })] : []),
        this.prisma.site.update({ where: { id: siteId }, data: { status: prev ? 'PUBLISHED' : 'FAILED' } }),
      ]);
      Hosting.invalidate(site.slug);
      await this.s.audit.log(a, 'site.publish_failed', 'site', siteId, { deploymentId: depId, error: msg, previousKept: !!prev });
      void prevStatus;
      throw new HttpException({ message: `Falha na publicação: ${msg}.${prev ? ' A versão anterior permanece no ar.' : ''}`, details: { deploymentId: depId } }, 502);
    }
  }

  async activate(a: Auth, siteId: string, depId: string, action: 'rollback') {
    const site = await this.s.load(a, siteId);
    const dep = await this.prisma.deployment.findFirst({ where: { id: depId, siteId, orgId: a.orgId, status: { in: ['SUPERSEDED', 'UNPUBLISHED', 'PUBLISHED'] } } });
    if (!dep || !dep.buildPath) throw new NotFoundException('Publicação não encontrada ou não restaurável');
    try { await fs.access(dep.buildPath); } catch { throw new HttpException('Arquivos desta publicação não estão mais disponíveis', 410); }
    const url = `${origin()}/s/${site.slug}/`;
    await this.prisma.$transaction([
      this.prisma.deployment.updateMany({ where: { siteId, isCurrent: true, id: { not: depId } }, data: { isCurrent: false, status: 'SUPERSEDED' } }),
      this.prisma.deployment.update({ where: { id: depId }, data: { isCurrent: true, status: 'PUBLISHED', url } }),
    ]);
    Hosting.invalidate(site.slug);
    const code = await this.verify(url, depId);
    await this.log(depId, code === 200 ? 'info' : 'error', `${action}: verificação ${url} → ${code}`);
    if (code !== 200) throw new HttpException(`Rollback aplicado mas a verificação falhou (status ${code})`, 502);
    await this.prisma.deployment.update({ where: { id: depId }, data: { verifiedStatus: code, verifiedAt: new Date() } });
    await this.prisma.site.update({ where: { id: siteId }, data: { status: 'ROLLED_BACK', currentDeploymentId: depId } });
    await this.s.audit.log(a, 'site.rollback', 'site', siteId, { deploymentId: depId, version: dep.versionNumber });
    return { deploymentId: depId, url, version: dep.versionNumber, verifiedStatus: code };
  }
}

/** Servidor estático dos sites publicados (homologação local). */
export class Hosting {
  static cache = new Map<string, { dir: string; at: number }>();
  static invalidate(slug: string) { Hosting.cache.delete(slug); }
}

@Controller()
export class PublishController {
  constructor(private p: PublishService, private s: SitesService, private jwt: JwtService) {}
  private get prisma() { return this.s.prisma; }

  @Roles(...PUBLISH) @Post('sites/:id/publish') publish(@CurrentAuth() a: Auth, @Param('id') id: string) { return this.p.publish(a, id); }
  @Roles(...PUBLISH) @Post('sites/:id/deployments/:dep/rollback') rollback(@CurrentAuth() a: Auth, @Param('id') id: string, @Param('dep') dep: string) { return this.p.activate(a, id, dep, 'rollback'); }
  @Roles(...PUBLISH) @Post('sites/:id/unpublish') async unpublish(@CurrentAuth() a: Auth, @Param('id') id: string) {
    const site = await this.s.load(a, id);
    const cur = await this.prisma.deployment.findFirst({ where: { siteId: id, isCurrent: true } });
    if (!cur) throw new HttpException('Site não está publicado', 409);
    await this.prisma.deployment.update({ where: { id: cur.id }, data: { isCurrent: false, status: 'UNPUBLISHED' } });
    await this.prisma.site.update({ where: { id }, data: { status: 'APPROVED', currentDeploymentId: null } });
    Hosting.invalidate(site.slug);
    await this.s.audit.log(a, 'site.unpublish', 'site', id, { deploymentId: cur.id });
    return { ok: true };
  }
  @Get('sites/:id/deployments') async deployments(@CurrentAuth() a: Auth, @Param('id') id: string) {
    await this.s.load(a, id);
    return this.prisma.deployment.findMany({ where: { siteId: id }, orderBy: { createdAt: 'desc' }, take: 50, include: { logs: { orderBy: { createdAt: 'asc' } } } });
  }

  // ---- Aprovação ----
  @Roles(...STAFF) @Post('sites/:id/approvals') async request(@CurrentAuth() a: Auth, @Param('id') id: string, @Body() body: unknown) {
    const d = parse(z.object({ validDays: z.number().int().min(1).max(60).default(14) }), body ?? {});
    const site = await this.s.load(a, id); const v = await this.s.latest(id);
    await this.prisma.approvalRequest.updateMany({ where: { siteId: id, status: 'PENDING' }, data: { status: 'REVOKED' } });
    const token = newToken(); const rid = uuid7();
    await this.prisma.approvalRequest.create({ data: { id: rid, orgId: a.orgId, siteId: id, versionNumber: v.number, tokenHash: sha256(token), expiresAt: new Date(Date.now() + (d.validDays ?? 14) * 86400_000), createdBy: a.userId } });
    await this.prisma.site.update({ where: { id }, data: { status: 'AWAITING_APPROVAL' } });
    await this.s.audit.log(a, 'approval.request', 'site', id, { version: v.number, requestId: rid });
    void site;
    return { id: rid, token, reviewUrl: `${process.env.WEB_URL ?? 'http://localhost:3010'}/review/${token}`, expiresAt: new Date(Date.now() + (d.validDays ?? 14) * 86400_000), version: v.number };
  }
  @Roles(...REVIEW) @Post('sites/:id/approvals/internal') async internal(@CurrentAuth() a: Auth, @Param('id') id: string) {
    await this.s.load(a, id); const v = await this.s.latest(id);
    await this.prisma.approvalRequest.updateMany({ where: { siteId: id, status: 'PENDING' }, data: { status: 'REVOKED' } });
    await this.prisma.approvalRequest.create({ data: { id: uuid7(), orgId: a.orgId, siteId: id, versionNumber: v.number, tokenHash: sha256(newToken()), status: 'APPROVED', expiresAt: new Date(Date.now() + 86400_000), decidedAt: new Date(), decidedBy: `interno:${a.userId}`, createdBy: a.userId } });
    await this.prisma.site.update({ where: { id }, data: { status: 'APPROVED' } });
    await this.s.audit.log(a, 'approval.internal', 'site', id, { version: v.number });
    return { ok: true, version: v.number };
  }
  @Get('sites/:id/approvals') async listApprovals(@CurrentAuth() a: Auth, @Param('id') id: string) {
    await this.s.load(a, id);
    return this.prisma.approvalRequest.findMany({ where: { siteId: id }, orderBy: { createdAt: 'desc' }, select: { id: true, versionNumber: true, status: true, expiresAt: true, decidedAt: true, decidedBy: true, createdAt: true, comments: { orderBy: { createdAt: 'asc' } } } });
  }
  @Roles(...STAFF) @Post('approvals/:rid/revoke') async revoke(@CurrentAuth() a: Auth, @Param('rid') rid: string) {
    const r = await this.prisma.approvalRequest.updateMany({ where: { id: rid, orgId: a.orgId, status: 'PENDING' }, data: { status: 'REVOKED' } });
    if (!r.count) throw new NotFoundException('Solicitação pendente não encontrada');
    await this.s.audit.log(a, 'approval.revoke', 'approval', rid); return { ok: true };
  }

  private async byToken(token: string) {
    const r = await this.prisma.approvalRequest.findUnique({ where: { tokenHash: sha256(token) } });
    if (!r) throw new NotFoundException('Link de revisão inválido');
    if (r.status === 'REVOKED') throw new HttpException('Este link foi revogado', 410);
    if (r.expiresAt < new Date()) throw new HttpException('Este link expirou', 410);
    return r;
  }
  @Public() @Get('public/review/:token') async reviewInfo(@Param('token') token: string) {
    const r = await this.byToken(token);
    const site = await this.prisma.site.findUniqueOrThrow({ where: { id: r.siteId }, include: { client: true } });
    const latest = await this.s.latest(site.id);
    const pv = await this.jwt.signAsync({ typ: 'preview', site: site.id, org: site.orgId }, { expiresIn: '2h' });
    return { siteName: site.name, client: site.client.tradeName ?? site.client.legalName, version: r.versionNumber, status: r.status, stale: latest.number !== r.versionNumber, expiresAt: r.expiresAt, previewBase: `${API_URL()}/public/preview/${pv}`, comments: await this.prisma.approvalComment.findMany({ where: { requestId: r.id }, orderBy: { createdAt: 'asc' } }) };
  }
  @Public() @Post('public/review/:token/comments') async comment(@Param('token') token: string, @Body() body: unknown) {
    const r = await this.byToken(token);
    const d = parse(z.object({ author: z.string().min(2).max(80), text: z.string().min(2).max(1500) }), body);
    await this.prisma.approvalComment.create({ data: { id: uuid7(), requestId: r.id, author: d.author, text: d.text } });
    return { ok: true };
  }
  @Public() @Post('public/review/:token/decision') async decide(@Param('token') token: string, @Body() body: unknown) {
    const r = await this.byToken(token);
    if (r.status !== 'PENDING') throw new HttpException('Esta solicitação já foi respondida', 409);
    const d = parse(z.object({ decision: z.enum(['approve', 'reject', 'changes']), name: z.string().min(2).max(80), comment: z.string().max(1500).optional() }), body);
    const latest = await this.s.latest(r.siteId);
    if (latest.number !== r.versionNumber) throw new HttpException('O site foi alterado após esta solicitação. Peça um novo link de revisão.', 409);
    const status = d.decision === 'approve' ? 'APPROVED' : d.decision === 'reject' ? 'REJECTED' : 'CHANGES_REQUESTED';
    await this.prisma.approvalRequest.update({ where: { id: r.id }, data: { status, decidedAt: new Date(), decidedBy: d.name } });
    if (d.comment) await this.prisma.approvalComment.create({ data: { id: uuid7(), requestId: r.id, author: d.name, text: d.comment } });
    await this.prisma.site.update({ where: { id: r.siteId }, data: { status: status === 'APPROVED' ? 'APPROVED' : 'READY_FOR_REVIEW' } });
    await this.s.audit.log({ orgId: r.orgId, userId: null }, `approval.${d.decision}`, 'site', r.siteId, { version: r.versionNumber, by: d.name });
    return { ok: true, status };
  }

  // ---- Domínios ----
  @Roles(...ADMIN) @Post('sites/:id/domains') async addDomain(@CurrentAuth() a: Auth, @Param('id') id: string, @Body() body: unknown) {
    await this.s.load(a, id);
    const d = parse(z.object({ hostname: z.string().toLowerCase().regex(/^(?=.{4,253}$)([a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,}$/, 'Domínio inválido') }), body);
    if (await this.prisma.domain.findUnique({ where: { hostname: d.hostname } })) throw new HttpException('Domínio já vinculado a outro site', 409);
    const token = 'walletz-verify=' + newToken().slice(0, 24);
    const dom = await this.prisma.domain.create({ data: { id: uuid7(), orgId: a.orgId, siteId: id, hostname: d.hostname, verifyToken: token } });
    await this.s.audit.log(a, 'domain.add', 'domain', dom.id, { hostname: d.hostname });
    return { id: dom.id, hostname: d.hostname, status: dom.status, dns: [{ type: 'TXT', name: `_walletz.${d.hostname}`, value: token, purpose: 'Verificação de propriedade' }], note: 'A Walletz não altera DNS automaticamente. Configure o registro no provedor do domínio e execute a verificação. Instruções de CNAME/A e certificado dependem do destino de publicação externo (não configurado).' };
  }
  @Get('sites/:id/domains') async listDomains(@CurrentAuth() a: Auth, @Param('id') id: string) { await this.s.load(a, id); return this.prisma.domain.findMany({ where: { siteId: id, orgId: a.orgId } }); }
  @Roles(...ADMIN) @Post('domains/:did/verify') async verifyDomain(@CurrentAuth() a: Auth, @Param('did') did: string) {
    const d = await this.prisma.domain.findFirst({ where: { id: did, orgId: a.orgId } });
    if (!d) throw new NotFoundException('Domínio não encontrado');
    let found = false; let detail = 'Registro TXT não encontrado';
    try { const recs = (await dns.resolveTxt(`_walletz.${d.hostname}`)).map((r) => r.join('')); found = recs.includes(d.verifyToken); detail = found ? 'Registro encontrado' : 'TXT presente, mas o valor não confere'; } catch { /* sem registro */ }
    if (found) await this.prisma.domain.update({ where: { id: did }, data: { status: 'VERIFIED', verifiedAt: new Date() } });
    await this.s.audit.log(a, 'domain.verify', 'domain', did, { found });
    return { verified: found, detail };
  }
  @Roles(...ADMIN) @Delete('domains/:did') async delDomain(@CurrentAuth() a: Auth, @Param('did') did: string) {
    const r = await this.prisma.domain.deleteMany({ where: { id: did, orgId: a.orgId } });
    if (!r.count) throw new NotFoundException('Domínio não encontrado'); return { ok: true };
  }
}
void EDIT; void Query;
