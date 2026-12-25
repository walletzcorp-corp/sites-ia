import { Body, Controller, Delete, ForbiddenException, Get, HttpException, NotFoundException, Param, Patch, Post, Query, UnauthorizedException } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { JwtService } from '@nestjs/jwt';
import { Role } from '@prisma/client';
import * as bcrypt from 'bcryptjs';
import { z } from 'zod';
import { ADMIN, Auth, AuditService, CurrentAuth, Public, PrismaService, RL, Roles, STAFF, newToken, parse, sha256, uuid7 } from './common';

const Login = z.object({ email: z.string().email().transform((e) => e.toLowerCase()), password: z.string().min(1) });
const Pwd = z.string().min(10, 'mínimo de 10 caracteres').regex(/[A-Za-z]/, 'precisa de letras').regex(/\d/, 'precisa de números');
const ROLE = z.enum(['SUPER_ADMIN', 'AGENCY_ADMIN', 'EDITOR', 'REVIEWER', 'PUBLISHER', 'CLIENT']);

@Controller('auth')
export class AuthController {
  constructor(private prisma: PrismaService, private jwt: JwtService, private audit: AuditService) {}

  private async issue(userId: string, orgId: string) {
    const u = await this.prisma.user.findUniqueOrThrow({ where: { id: userId } });
    return this.jwt.signAsync({ sub: u.id, org: orgId, tv: u.tokenVersion }, { expiresIn: '12h' });
  }
  private async profile(userId: string, orgId: string) {
    const u = await this.prisma.user.findUniqueOrThrow({ where: { id: userId }, include: { memberships: { include: { org: true } } } });
    const m = u.memberships.find((x) => x.orgId === orgId)!;
    return { user: { id: u.id, name: u.name, email: u.email }, org: { id: m.orgId, name: m.org.name }, role: m.role, clientId: m.clientId, organizations: u.memberships.map((x) => ({ id: x.orgId, name: x.org.name, role: x.role })) };
  }

  @Public() @Throttle({ default: { limit: RL(10), ttl: 60000 } }) @Post('login')
  async login(@Body() body: unknown) {
    const { email, password } = parse(Login, body);
    const u = await this.prisma.user.findUnique({ where: { email }, include: { memberships: true } });
    const ok = u ? await bcrypt.compare(password, u.passwordHash) : await bcrypt.compare(password, '$2a$10$invalidinvalidinvalidinvalidinvalidinvalidinvalidinvali');
    if (!u || !ok || !u.active || !u.memberships.length) throw new UnauthorizedException('E-mail ou senha inválidos');
    const m = u.memberships[0];
    await this.prisma.user.update({ where: { id: u.id }, data: { lastLoginAt: new Date() } });
    await this.audit.log({ orgId: m.orgId, userId: u.id }, 'auth.login', 'user', u.id);
    return { token: await this.issue(u.id, m.orgId), ...(await this.profile(u.id, m.orgId)) };
  }

  @Get('me') async me(@CurrentAuth() a: Auth) { return this.profile(a.userId, a.orgId); }

  @Post('logout') async logout(@CurrentAuth() a: Auth) {
    await this.prisma.user.update({ where: { id: a.userId }, data: { tokenVersion: { increment: 1 } } });
    await this.audit.log(a, 'auth.logout', 'user', a.userId);
    return { ok: true };
  }

  @Post('switch-org') async switchOrg(@CurrentAuth() a: Auth, @Body() body: unknown) {
    const { orgId } = parse(z.object({ orgId: z.string() }), body);
    const m = await this.prisma.membership.findUnique({ where: { userId_orgId: { userId: a.userId, orgId } } });
    if (!m) throw new ForbiddenException('Sem acesso a esta organização');
    return { token: await this.issue(a.userId, orgId), ...(await this.profile(a.userId, orgId)) };
  }

  @Public() @Throttle({ default: { limit: RL(5), ttl: 60000 } }) @Post('forgot-password')
  async forgot(@Body() body: unknown) {
    const { email } = parse(z.object({ email: z.string().email().transform((e) => e.toLowerCase()) }), body);
    const u = await this.prisma.user.findUnique({ where: { email } });
    const token = newToken();
    if (u) await this.prisma.user.update({ where: { id: u.id }, data: { resetTokenHash: sha256(token), resetExpiresAt: new Date(Date.now() + 3600_000) } });
    // Sem provedor de e-mail configurado: o token só é devolvido fora de produção.
    return { ok: true, message: 'Se o e-mail existir, enviaremos instruções.', ...(process.env.NODE_ENV !== 'production' && u ? { devToken: token } : {}) };
  }

  @Public() @Throttle({ default: { limit: RL(5), ttl: 60000 } }) @Post('reset-password')
  async reset(@Body() body: unknown) {
    const { token, password } = parse(z.object({ token: z.string().min(10), password: Pwd }), body);
    const u = await this.prisma.user.findFirst({ where: { resetTokenHash: sha256(token), resetExpiresAt: { gt: new Date() } } });
    if (!u) throw new HttpException('Token inválido ou expirado', 400);
    await this.prisma.user.update({ where: { id: u.id }, data: { passwordHash: await bcrypt.hash(password, 10), resetTokenHash: null, resetExpiresAt: null, tokenVersion: { increment: 1 } } });
    return { ok: true };
  }
}

const NewUser = z.object({ name: z.string().min(2).max(100), email: z.string().email().transform((e) => e.toLowerCase()), password: Pwd, role: ROLE, clientId: z.string().optional() });

@Controller('team')
@Roles(...ADMIN)
export class TeamController {
  constructor(private prisma: PrismaService, private audit: AuditService) {}
  @Get() async list(@CurrentAuth() a: Auth) {
    const ms = await this.prisma.membership.findMany({ where: { orgId: a.orgId }, include: { user: true }, orderBy: { createdAt: 'asc' } });
    return ms.map((m) => ({ id: m.userId, name: m.user.name, email: m.user.email, role: m.role, clientId: m.clientId, active: m.user.active, lastLoginAt: m.user.lastLoginAt }));
  }
  @Post() async create(@CurrentAuth() a: Auth, @Body() body: unknown) {
    const d = parse(NewUser, body);
    if (d.role === 'SUPER_ADMIN' && a.role !== 'SUPER_ADMIN') throw new ForbiddenException('Somente SUPER_ADMIN cria SUPER_ADMIN');
    if (d.role === 'CLIENT') {
      if (!d.clientId) throw new HttpException('Usuário CLIENTE exige clientId', 400);
      if (!(await this.prisma.client.findFirst({ where: { id: d.clientId, orgId: a.orgId } }))) throw new NotFoundException('Cliente não encontrado');
    }
    const exists = await this.prisma.user.findUnique({ where: { email: d.email } });
    if (exists) throw new HttpException('E-mail já cadastrado', 409);
    const id = uuid7();
    await this.prisma.user.create({ data: { id, name: d.name, email: d.email, passwordHash: await bcrypt.hash(d.password, 10), memberships: { create: { id: uuid7(), orgId: a.orgId, role: d.role as Role, clientId: d.role === 'CLIENT' ? d.clientId : null } } } });
    await this.audit.log(a, 'user.create', 'user', id, { role: d.role });
    return { id };
  }
  @Patch(':id') async update(@CurrentAuth() a: Auth, @Param('id') id: string, @Body() body: unknown) {
    const d = parse(z.object({ name: z.string().min(2).optional(), role: ROLE.optional(), active: z.boolean().optional(), password: Pwd.optional() }), body);
    const m = await this.prisma.membership.findUnique({ where: { userId_orgId: { userId: id, orgId: a.orgId } } });
    if (!m) throw new NotFoundException('Usuário não encontrado');
    if (id === a.userId && (d.active === false || (d.role && d.role !== m.role))) throw new HttpException('Você não pode alterar seu próprio papel ou desativar sua conta', 400);
    if ((d.role === 'SUPER_ADMIN' || m.role === 'SUPER_ADMIN') && a.role !== 'SUPER_ADMIN') throw new ForbiddenException('Somente SUPER_ADMIN altera SUPER_ADMIN');
    if (d.role && d.role !== m.role) await this.prisma.membership.update({ where: { id: m.id }, data: { role: d.role as Role } });
    const data: Record<string, unknown> = {};
    if (d.name) data.name = d.name;
    if (d.active !== undefined) { data.active = d.active; if (!d.active) data.tokenVersion = { increment: 1 }; }
    if (d.password) { data.passwordHash = await bcrypt.hash(d.password, 10); data.tokenVersion = { increment: 1 }; }
    if (Object.keys(data).length) await this.prisma.user.update({ where: { id }, data });
    await this.audit.log(a, 'user.update', 'user', id, { fields: Object.keys(d).filter((k) => k !== 'password') });
    return { ok: true };
  }
}

@Controller('audit')
@Roles(...ADMIN)
export class AuditController {
  constructor(private prisma: PrismaService) {}
  @Get() list(@CurrentAuth() a: Auth, @Query('limit') limit = '100') {
    return this.prisma.auditLog.findMany({ where: { orgId: a.orgId }, orderBy: { createdAt: 'desc' }, take: Math.min(+limit || 100, 500) });
  }
}
void STAFF; void Delete;
