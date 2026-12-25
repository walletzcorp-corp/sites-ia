import { Body, Controller, Get, NotFoundException, Param, Patch, Post, Query } from '@nestjs/common';
import { z } from 'zod';
import { ADMIN, Auth, AuditService, CurrentAuth, EDIT, PrismaService, Roles, STAFF, parse, uuid7 } from './common';

function cpfOk(v: string) { const d = v.replace(/\D/g, ''); if (d.length !== 11 || /^(\d)\1+$/.test(d)) return false; const c = (n: number) => { let s = 0; for (let i = 0; i < n; i++) s += +d[i] * (n + 1 - i); const r = (s * 10) % 11; return r === 10 ? 0 : r; }; return c(9) === +d[9] && c(10) === +d[10]; }
// CNPJ: aceita formato numérico atual e o alfanumérico (12 posições alfanuméricas + 2 dígitos verificadores).
function cnpjOk(raw: string) {
  const v = raw.replace(/[.\/-]/g, '').toUpperCase();
  if (!/^[0-9A-Z]{12}[0-9]{2}$/.test(v) || /^(.)\1+$/.test(v)) return false;
  const val = (ch: string) => ch.charCodeAt(0) - 48;
  const dv = (base: string) => { const w = base.length === 12 ? [5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2] : [6, 5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2]; const s = [...base].reduce((acc, ch, i) => acc + val(ch) * w[i], 0); const r = s % 11; return r < 2 ? 0 : 11 - r; };
  const d1 = dv(v.slice(0, 12)); const d2 = dv(v.slice(0, 12) + d1);
  return d1 === +v[12] && d2 === +v[13];
}
export const ClientSchema = z.object({
  personType: z.enum(['PF', 'PJ']).default('PJ'),
  legalName: z.string().min(2, 'obrigatório').max(160),
  tradeName: z.string().max(160).optional(),
  document: z.string().max(20).optional(),
  segment: z.string().max(80).optional(), contactName: z.string().max(120).optional(),
  phone: z.string().max(30).optional(), whatsapp: z.string().max(20).optional(),
  email: z.string().email('e-mail inválido').optional().or(z.literal('').transform(() => undefined)),
  address: z.string().max(300).optional(), city: z.string().max(80).optional(), state: z.string().max(2).optional(), country: z.string().max(2).optional(),
  website: z.string().url('URL inválida').optional().or(z.literal('').transform(() => undefined)),
  social: z.record(z.string()).optional(), hours: z.string().max(300).optional(), notes: z.string().max(2000).optional(),
  planKey: z.string().max(40).optional(), contractValueCents: z.number().int().min(0).optional(), contractedAt: z.string().datetime().optional(), ownerUserId: z.string().optional(),
}).superRefine((d, c) => {
  if (d.document) { const ok = d.personType === 'PF' ? cpfOk(d.document) : cnpjOk(d.document); if (!ok) c.addIssue({ code: 'custom', path: ['document'], message: d.personType === 'PF' ? 'CPF inválido' : 'CNPJ inválido' }); }
});

@Controller('clients')
export class ClientsController {
  constructor(private prisma: PrismaService, private audit: AuditService) {}
  @Roles(...STAFF) @Get() async list(@CurrentAuth() a: Auth, @Query('q') q?: string, @Query('status') status?: string, @Query('segment') segment?: string) {
    return this.prisma.client.findMany({
      where: { orgId: a.orgId, ...(status === 'archived' ? { archivedAt: { not: null } } : status === 'all' ? {} : { archivedAt: null }), ...(segment ? { segment } : {}), ...(q ? { OR: [{ legalName: { contains: q, mode: 'insensitive' } }, { tradeName: { contains: q, mode: 'insensitive' } }, { email: { contains: q, mode: 'insensitive' } }] } : {}) },
      orderBy: { createdAt: 'desc' }, include: { _count: { select: { sites: true } } },
    });
  }
  @Roles(...ADMIN) @Post() async create(@CurrentAuth() a: Auth, @Body() body: unknown) {
    const d = parse(ClientSchema, body);
    const id = uuid7();
    await this.prisma.client.create({ data: { id, orgId: a.orgId, ...d, social: d.social ?? {}, contractedAt: d.contractedAt ? new Date(d.contractedAt) : undefined } });
    await this.audit.log(a, 'client.create', 'client', id, { name: d.legalName });
    return { id };
  }
  @Roles(...STAFF) @Get(':id') async get(@CurrentAuth() a: Auth, @Param('id') id: string) {
    const c = await this.prisma.client.findFirst({ where: { id, orgId: a.orgId }, include: { sites: { select: { id: true, name: true, status: true, slug: true } } } });
    if (!c) throw new NotFoundException('Cliente não encontrado');
    return c;
  }
  @Roles(...ADMIN) @Patch(':id') async update(@CurrentAuth() a: Auth, @Param('id') id: string, @Body() body: unknown) {
    const cur = await this.prisma.client.findFirst({ where: { id, orgId: a.orgId } });
    if (!cur) throw new NotFoundException('Cliente não encontrado');
    const d = parse(ClientSchema, { personType: cur.personType, legalName: cur.legalName, ...(body as object) });
    await this.prisma.client.update({ where: { id }, data: { ...d, social: d.social ?? {}, contractedAt: d.contractedAt ? new Date(d.contractedAt) : undefined } });
    await this.audit.log(a, 'client.update', 'client', id, { fields: Object.keys(body as object) });
    return { ok: true };
  }
  @Roles(...ADMIN) @Post(':id/archive') async archive(@CurrentAuth() a: Auth, @Param('id') id: string) {
    const r = await this.prisma.client.updateMany({ where: { id, orgId: a.orgId }, data: { archivedAt: new Date() } });
    if (!r.count) throw new NotFoundException('Cliente não encontrado');
    await this.audit.log(a, 'client.archive', 'client', id); return { ok: true };
  }
  @Roles(...ADMIN) @Post(':id/reactivate') async reactivate(@CurrentAuth() a: Auth, @Param('id') id: string) {
    const r = await this.prisma.client.updateMany({ where: { id, orgId: a.orgId }, data: { archivedAt: null } });
    if (!r.count) throw new NotFoundException('Cliente não encontrado');
    await this.audit.log(a, 'client.reactivate', 'client', id); return { ok: true };
  }
  @Roles(...STAFF) @Get(':id/history') async history(@CurrentAuth() a: Auth, @Param('id') id: string) {
    if (!(await this.prisma.client.findFirst({ where: { id, orgId: a.orgId } }))) throw new NotFoundException('Cliente não encontrado');
    return this.prisma.auditLog.findMany({ where: { orgId: a.orgId, OR: [{ entity: 'client', entityId: id }, { meta: { path: ['clientId'], equals: id } }] }, orderBy: { createdAt: 'desc' }, take: 100 });
  }
}
void EDIT;
