import { CanActivate, ExecutionContext, Injectable, OnModuleDestroy, OnModuleInit, SetMetadata, createParamDecorator, ArgumentsHost, Catch, ExceptionFilter, HttpException, HttpStatus, BadRequestException, Logger } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { JwtService } from '@nestjs/jwt';
import { PrismaClient, Role } from '@prisma/client';
import { randomBytes, randomUUID, createHash } from 'crypto';
import { ZodSchema } from 'zod';

/** UUID v7 (ordenado por tempo). */
export function uuid7(): string {
  const ts = BigInt(Date.now());
  const b = randomBytes(16);
  b[0] = Number((ts >> 40n) & 0xffn); b[1] = Number((ts >> 32n) & 0xffn); b[2] = Number((ts >> 24n) & 0xffn);
  b[3] = Number((ts >> 16n) & 0xffn); b[4] = Number((ts >> 8n) & 0xffn); b[5] = Number(ts & 0xffn);
  b[6] = (b[6] & 0x0f) | 0x70; b[8] = (b[8] & 0x3f) | 0x80;
  const h = b.toString('hex');
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
}
export const sha256 = (v: string) => createHash('sha256').update(v).digest('hex');
export const newToken = () => randomBytes(32).toString('base64url');
export const traceId = () => randomUUID();

@Injectable()
export class PrismaService extends PrismaClient implements OnModuleInit, OnModuleDestroy {
  async onModuleInit() { await this.$connect(); }
  async onModuleDestroy() { await this.$disconnect(); }
}

export interface Auth { userId: string; orgId: string; role: Role; clientId: string | null }
declare module 'express' { interface Request { auth?: Auth; traceId?: string } }

export const ROLES_KEY = 'roles';
export const Roles = (...r: Role[]) => SetMetadata(ROLES_KEY, r);
export const PUBLIC_KEY = 'public';
export const Public = () => SetMetadata(PUBLIC_KEY, true);
export const CurrentAuth = createParamDecorator((_d: unknown, ctx: ExecutionContext): Auth => ctx.switchToHttp().getRequest().auth);

export const STAFF: Role[] = ['SUPER_ADMIN', 'AGENCY_ADMIN', 'EDITOR', 'REVIEWER', 'PUBLISHER'];
export const EDIT: Role[] = ['SUPER_ADMIN', 'AGENCY_ADMIN', 'EDITOR'];
export const PUBLISH: Role[] = ['SUPER_ADMIN', 'AGENCY_ADMIN', 'PUBLISHER'];
export const REVIEW: Role[] = ['SUPER_ADMIN', 'AGENCY_ADMIN', 'REVIEWER'];
export const ADMIN: Role[] = ['SUPER_ADMIN', 'AGENCY_ADMIN'];

@Injectable()
export class AuthGuard implements CanActivate {
  constructor(private jwt: JwtService, private reflector: Reflector, private prisma: PrismaService) {}
  async canActivate(ctx: ExecutionContext): Promise<boolean> {
    const req = ctx.switchToHttp().getRequest();
    req.traceId = req.headers['x-trace-id'] ?? traceId();
    if (this.reflector.getAllAndOverride<boolean>(PUBLIC_KEY, [ctx.getHandler(), ctx.getClass()])) return true;
    const h: string | undefined = req.headers.authorization;
    if (!h?.startsWith('Bearer ')) throw new HttpException('Não autenticado', 401);
    let p: { sub: string; org: string; tv: number };
    try { p = await this.jwt.verifyAsync(h.slice(7)); } catch { throw new HttpException('Sessão inválida ou expirada', 401); }
    const user = await this.prisma.user.findUnique({ where: { id: p.sub } });
    if (!user || !user.active || user.tokenVersion !== p.tv) throw new HttpException('Sessão inválida ou expirada', 401);
    const m = await this.prisma.membership.findUnique({ where: { userId_orgId: { userId: p.sub, orgId: p.org } } });
    if (!m) throw new HttpException('Sem acesso à organização', 403);
    req.auth = { userId: user.id, orgId: m.orgId, role: m.role, clientId: m.clientId };
    const need = this.reflector.getAllAndOverride<Role[] | undefined>(ROLES_KEY, [ctx.getHandler(), ctx.getClass()]);
    if (need && !need.includes(m.role)) throw new HttpException('Permissão insuficiente para esta operação', 403);
    return true;
  }
}

@Catch()
export class AllExceptionsFilter implements ExceptionFilter {
  private log = new Logger('Http');
  catch(e: unknown, host: ArgumentsHost) {
    const res = host.switchToHttp().getResponse(); const req = host.switchToHttp().getRequest();
    const tid = req.traceId ?? traceId();
    let status = HttpStatus.INTERNAL_SERVER_ERROR; let message: unknown = 'Erro interno. Informe o código de rastreio ao suporte.';
    let details: unknown;
    if (e instanceof HttpException) {
      status = e.getStatus(); const r = e.getResponse() as any;
      message = typeof r === 'string' ? r : (Array.isArray(r.message) ? r.message.join('; ') : r.message ?? e.message);
      details = typeof r === 'object' ? r.details : undefined;
    } else if ((e as any)?.code === 'P2002') { status = 409; message = 'Registro duplicado.'; }
    else this.log.error(JSON.stringify({ traceId: tid, path: req.url, err: (e as Error)?.message }));
    res.status(status).json({ statusCode: status, message, details, traceId: tid });
  }
}

/** Valida body com zod; erro 400 com detalhes por campo. */
export function parse<T>(schema: ZodSchema<T>, data: unknown): T {
  const r = schema.safeParse(data);
  if (r.success) return r.data;
  throw new BadRequestException({ message: 'Dados inválidos: ' + r.error.issues.map((i) => `${i.path.join('.') || 'corpo'} ${i.message}`).join('; '), details: r.error.issues.map((i) => ({ path: i.path.join('.'), message: i.message })) });
}

@Injectable()
export class AuditService {
  constructor(private prisma: PrismaService) {}
  async log(a: Pick<Auth, 'orgId'> & { userId?: string | null }, action: string, entity: string, entityId?: string, meta?: Record<string, unknown>, tid?: string) {
    await this.prisma.auditLog.create({ data: { id: uuid7(), orgId: a.orgId, userId: a.userId ?? null, action, entity, entityId, meta: (meta ?? {}) as object, traceId: tid } });
  }
}

export function slugify(s: string): string {
  return s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40) || 'site';
}
export const RL = (n: number) => (process.env.NODE_ENV === 'test' ? 100000 : n);
