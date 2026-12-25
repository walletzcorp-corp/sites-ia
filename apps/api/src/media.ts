import { BadRequestException, Body, Controller, Delete, Get, HttpException, Injectable, NotFoundException, Param, Patch, Post, Query, Res, UploadedFile, UseInterceptors } from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { createHmac, timingSafeEqual } from 'crypto';
import { promises as fs } from 'fs';
import * as path from 'path';
import * as multer from 'multer';
import sharp from 'sharp';
import { z } from 'zod';
import { Auth, AuditService, CurrentAuth, EDIT, Public, PrismaService, Roles, STAFF, parse, uuid7 } from './common';

export const STORAGE = path.resolve(process.env.STORAGE_DIR ?? './storage');
const SECRET = () => process.env.JWT_SECRET ?? 'dev';
const MAX = 8 * 1024 * 1024;

export function signMedia(id: string, ttlSec = 3600) {
  const exp = Math.floor(Date.now() / 1000) + ttlSec;
  const sig = createHmac('sha256', SECRET()).update(`${id}.${exp}`).digest('base64url');
  return `/v1/public/media/${id}?exp=${exp}&sig=${sig}`;
}
export function verifyMedia(id: string, exp: string, sig: string) {
  if (!exp || !sig || +exp < Date.now() / 1000) return false;
  const want = createHmac('sha256', SECRET()).update(`${id}.${exp}`).digest();
  const got = Buffer.from(sig, 'base64url');
  return got.length === want.length && timingSafeEqual(got, want);
}

@Injectable()
export class MediaService {
  constructor(private prisma: PrismaService) {}

  /** Substitui media://id por URL assinada (preview) ou caminho de build (publicação). */
  async resolve<T>(orgId: string, doc: T, mode: 'signed' | 'build', collect?: Set<string>): Promise<T> {
    const ids = new Set<string>();
    const scan = (v: unknown) => { if (typeof v === 'string') { const m = v.match(/^media:\/\/([0-9a-f-]{36})$/); if (m) ids.add(m[1]); } else if (Array.isArray(v)) v.forEach(scan); else if (v && typeof v === 'object') Object.values(v).forEach(scan); };
    scan(doc);
    if (!ids.size) return doc;
    const assets = await this.prisma.mediaAsset.findMany({ where: { id: { in: [...ids] }, orgId } });
    const ok = new Set(assets.map((a) => a.id));
    collect?.forEach(() => undefined);
    const walk = (v: any): any => {
      if (typeof v === 'string') { const m = v.match(/^media:\/\/([0-9a-f-]{36})$/); if (m) { if (!ok.has(m[1])) return ''; collect?.add(m[1]); return mode === 'signed' ? signMedia(m[1]) : `/assets/${m[1]}.webp`; } return v; }
      if (Array.isArray(v)) return v.map(walk);
      if (v && typeof v === 'object') return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, walk(x)]));
      return v;
    };
    return walk(doc);
  }
}

@Controller('media')
export class MediaController {
  constructor(private prisma: PrismaService, private audit: AuditService) {}

  @Roles(...EDIT) @Post() @UseInterceptors(FileInterceptor('file', { storage: multer.memoryStorage(), limits: { fileSize: MAX, files: 1 } }))
  async upload(@CurrentAuth() a: Auth, @UploadedFile() file: Express.Multer.File, @Body() body: Record<string, string>) {
    if (!file) throw new BadRequestException('Envie o arquivo no campo "file"');
    const clientId = body.clientId || null;
    if (clientId && !(await this.prisma.client.findFirst({ where: { id: clientId, orgId: a.orgId } }))) throw new NotFoundException('Cliente não encontrado');
    let meta: sharp.Metadata;
    try { meta = await sharp(file.buffer).metadata(); } catch { throw new BadRequestException('Arquivo de imagem inválido ou corrompido'); }
    if (!meta.format || !['png', 'jpeg', 'webp'].includes(meta.format)) throw new BadRequestException('Formato não suportado. Use PNG, JPEG ou WebP.');
    const id = uuid7();
    const out = await sharp(file.buffer).rotate().resize({ width: 2000, height: 2000, fit: 'inside', withoutEnlargement: true }).webp({ quality: 82 }).toBuffer({ resolveWithObject: true });
    const dir = path.join(STORAGE, 'media', a.orgId); await fs.mkdir(dir, { recursive: true });
    const rel = path.join('media', a.orgId, `${id}.webp`);
    await fs.writeFile(path.join(STORAGE, rel), out.data);
    const name = path.basename(file.originalname).replace(/[^\w.\- ]/g, '_').slice(0, 120);
    await this.prisma.mediaAsset.create({ data: { id, orgId: a.orgId, clientId, siteId: body.siteId || null, filename: name, mime: 'image/webp', sizeBytes: out.data.length, width: out.info.width, height: out.info.height, alt: (body.alt ?? '').slice(0, 200), storagePath: rel } });
    await this.audit.log(a, 'media.upload', 'media', id, { clientId, originalBytes: file.size, bytes: out.data.length });
    return { id, ref: `media://${id}`, url: signMedia(id), width: out.info.width, height: out.info.height, bytes: out.data.length, originalBytes: file.size };
  }

  @Roles(...STAFF) @Get() async list(@CurrentAuth() a: Auth, @Query('clientId') clientId?: string, @Query('q') q?: string) {
    const rows = await this.prisma.mediaAsset.findMany({ where: { orgId: a.orgId, ...(clientId ? { clientId } : {}), ...(q ? { filename: { contains: q, mode: 'insensitive' } } : {}) }, orderBy: { createdAt: 'desc' }, take: 200 });
    return rows.map((r) => ({ ...r, ref: `media://${r.id}`, url: signMedia(r.id) }));
  }

  @Roles(...EDIT) @Patch(':id') async update(@CurrentAuth() a: Auth, @Param('id') id: string, @Body() body: unknown) {
    const d = parse(z.object({ filename: z.string().min(1).max(120).optional(), alt: z.string().max(200).optional() }), body);
    const r = await this.prisma.mediaAsset.updateMany({ where: { id, orgId: a.orgId }, data: d });
    if (!r.count) throw new NotFoundException('Arquivo não encontrado');
    return { ok: true };
  }

  @Roles(...EDIT) @Post(':id/replace') @UseInterceptors(FileInterceptor('file', { storage: multer.memoryStorage(), limits: { fileSize: MAX, files: 1 } }))
  async replace(@CurrentAuth() a: Auth, @Param('id') id: string, @UploadedFile() file: Express.Multer.File) {
    const cur = await this.prisma.mediaAsset.findFirst({ where: { id, orgId: a.orgId } });
    if (!cur) throw new NotFoundException('Arquivo não encontrado');
    if (!file) throw new BadRequestException('Envie o arquivo no campo "file"');
    let meta: sharp.Metadata; try { meta = await sharp(file.buffer).metadata(); } catch { throw new BadRequestException('Arquivo de imagem inválido'); }
    if (!meta.format || !['png', 'jpeg', 'webp'].includes(meta.format)) throw new BadRequestException('Formato não suportado');
    const out = await sharp(file.buffer).rotate().resize({ width: 2000, height: 2000, fit: 'inside', withoutEnlargement: true }).webp({ quality: 82 }).toBuffer({ resolveWithObject: true });
    await fs.writeFile(path.join(STORAGE, cur.storagePath), out.data);
    await this.prisma.mediaAsset.update({ where: { id }, data: { sizeBytes: out.data.length, width: out.info.width, height: out.info.height } });
    await this.audit.log(a, 'media.replace', 'media', id);
    return { ok: true };
  }

  @Roles(...EDIT) @Delete(':id') async remove(@CurrentAuth() a: Auth, @Param('id') id: string) {
    const cur = await this.prisma.mediaAsset.findFirst({ where: { id, orgId: a.orgId } });
    if (!cur) throw new NotFoundException('Arquivo não encontrado');
    const used = await this.prisma.$queryRaw<{ n: number }[]>`
      SELECT count(*)::int AS n FROM site_versions v
      WHERE v.tenant_id = ${a.orgId} AND v.number = (SELECT max(number) FROM site_versions WHERE site_id = v.site_id)
      AND v.doc::text LIKE ${'%media://' + id + '%'}`;
    if (used[0].n > 0) throw new HttpException('Arquivo em uso em um site. Remova-o do site antes de excluir.', 409);
    await this.prisma.mediaAsset.delete({ where: { id } });
    await fs.rm(path.join(STORAGE, cur.storagePath), { force: true });
    await this.audit.log(a, 'media.delete', 'media', id);
    return { ok: true };
  }
}

@Controller('public/media')
export class PublicMediaController {
  constructor(private prisma: PrismaService) {}
  @Public() @Get(':id') async file(@Param('id') id: string, @Query('exp') exp: string, @Query('sig') sig: string, @Res() res: any) {
    if (!verifyMedia(id, exp, sig)) throw new HttpException('Link expirado ou inválido', 403);
    const a = await this.prisma.mediaAsset.findUnique({ where: { id } });
    if (!a) throw new NotFoundException();
    res.set({ 'Content-Type': a.mime, 'Cache-Control': 'private, max-age=600', 'X-Content-Type-Options': 'nosniff' });
    res.sendFile(path.join(STORAGE, a.storagePath));
  }
}
