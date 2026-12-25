import { Body, Controller, Get, HttpException, Inject, Injectable, NotFoundException, Param, Post } from '@nestjs/common';
import { Briefing, BriefingSchema, SiteDoc, TEMPLATE_KEYS, TemplateKey, brokenLinks, generateSiteDoc, newId, seoCheck, validateSiteDoc, SECTION_TYPES, VARIANTS } from '@walletz/site-engine';
import { z } from 'zod';
import { Auth, AuditService, CurrentAuth, EDIT, PrismaService, Roles, STAFF, parse, uuid7 } from './common';
import { SitesService, hashDoc } from './sites';
import { Prisma } from '@prisma/client';

export interface LlmResult { text: string; inputTokens: number; outputTokens: number; model: string }
export interface LlmProvider { name: string; configured(): boolean; complete(system: string, user: string, opts?: { timeoutMs?: number; maxTokens?: number }): Promise<LlmResult> }
export const LLM = 'LLM_PROVIDER';

@Injectable()
export class AnthropicProvider implements LlmProvider {
  name = 'anthropic';
  configured() { return !!process.env.ANTHROPIC_API_KEY; }
  async complete(system: string, user: string, opts: { timeoutMs?: number; maxTokens?: number } = {}): Promise<LlmResult> {
    const key = process.env.ANTHROPIC_API_KEY;
    if (!key) throw new HttpException({ message: 'Provedor de IA não configurado (ANTHROPIC_API_KEY ausente).', code: 'AI_NOT_CONFIGURED' }, 503);
    const model = process.env.ANTHROPIC_MODEL ?? 'claude-sonnet-5-5';
    const ctrl = new AbortController(); const t = setTimeout(() => ctrl.abort(), opts.timeoutMs ?? 90_000);
    try {
      const r = await fetch(`${process.env.ANTHROPIC_BASE_URL ?? 'https://api.anthropic.com'}/v1/messages`, { method: 'POST', signal: ctrl.signal, headers: { 'x-api-key': key, 'anthropic-version': '2023-06-01', 'content-type': 'application/json' }, body: JSON.stringify({ model, max_tokens: opts.maxTokens ?? 4000, system, messages: [{ role: 'user', content: user }] }) });
      if (!r.ok) throw new Error(`Provedor de IA respondeu ${r.status}`);
      const j: any = await r.json();
      return { text: (j.content ?? []).map((c: any) => c.text ?? '').join(''), inputTokens: j.usage?.input_tokens ?? 0, outputTokens: j.usage?.output_tokens ?? 0, model };
    } catch (e) {
      if ((e as Error).name === 'AbortError') throw new Error('Timeout do provedor de IA');
      throw e;
    } finally { clearTimeout(t); }
  }
}

const CopySchema = z.object({
  hero: z.object({ eyebrow: z.string().max(80).optional(), title: z.string().max(160), subtitle: z.string().max(400) }).partial().optional(),
  about: z.object({ text: z.string().max(2000) }).partial().optional(),
  services: z.array(z.object({ index: z.number().int().min(0), text: z.string().max(600) })).max(40).optional(),
  differentials: z.array(z.object({ index: z.number().int().min(0), text: z.string().max(200) })).max(8).optional(),
  ctaLabel: z.string().max(40).optional(),
  seo: z.object({ title: z.string().max(70), description: z.string().max(180) }).partial().optional(),
});
export type Copy = z.infer<typeof CopySchema>;

export function extractJson(text: string): unknown {
  const m = text.match(/\{[\s\S]*\}/);
  if (!m) throw new Error('Resposta da IA sem JSON');
  try { return JSON.parse(m[0]); } catch { throw new Error('JSON da IA malformado'); }
}
/** Remove campos que contenham números/valores não presentes no briefing (anti-invenção de fatos). */
export function guardFacts<T extends Record<string, any>>(copy: T, briefing: unknown): { copy: T; dropped: string[] } {
  const source = JSON.stringify(briefing).toLowerCase(); const dropped: string[] = [];
  const nums = (s: string) => (s.match(/\d[\d.,]*/g) ?? []).map((n) => n.replace(/[.,]+$/, ''));
  const bad = (s: unknown) => typeof s === 'string' && nums(s).some((n) => !source.includes(n.toLowerCase()));
  const visit = (o: any, p: string): any => {
    if (Array.isArray(o)) return o.map((x, i) => visit(x, `${p}[${i}]`));
    if (o && typeof o === 'object') return Object.fromEntries(Object.entries(o).flatMap(([k, v]) => { if (typeof v === 'string') { if (bad(v)) { dropped.push(`${p}.${k}`); return []; } return [[k, v]]; } return [[k, visit(v, `${p}.${k}`)]]; }));
    return o;
  };
  return { copy: visit(copy, 'copy'), dropped };
}

export function applyCopy(doc: SiteDoc, copy: Copy, briefing: Briefing): SiteDoc {
  const d: SiteDoc = JSON.parse(JSON.stringify(doc));
  const home = d.pages[0];
  for (const s of d.pages.flatMap((p) => p.sections)) {
    const pr = s.props as any;
    if (s.type === 'hero' && copy.hero) { if (copy.hero.title) pr.title = copy.hero.title; if (copy.hero.subtitle) pr.subtitle = copy.hero.subtitle; if (copy.hero.eyebrow) pr.eyebrow = copy.hero.eyebrow; }
    if (s.type === 'about' && copy.about?.text && s.id === home.sections.find((x) => x.type === 'about')?.id) pr.text = copy.about.text;
    if ((s.type === 'services' || s.type === 'menu') && copy.services && s.id === home.sections.find((x) => x.type === s.type)?.id) {
      for (const c of copy.services) if (pr.items[c.index] && !briefing.services[c.index]?.text) pr.items[c.index].text = c.text;
    }
    if (s.type === 'features' && copy.differentials) for (const c of copy.differentials) if (pr.items[c.index]) pr.items[c.index].text = c.text;
  }
  if (copy.seo?.title) home.seoTitle = copy.seo.title; if (copy.seo?.description) home.seoDescription = copy.seo.description;
  return d;
}

const SYSTEM_COPY = `Você é redator sênior de sites institucionais em português do Brasil. Responda SOMENTE com um objeto JSON, sem texto fora dele.
Regras inegociáveis: use apenas fatos presentes no briefing; NUNCA invente depoimentos, números, anos de mercado, certificações, prêmios, preços, credenciais profissionais ou resultados. Não prometa resultados. Tom conforme o estilo informado. Textos curtos e comerciais.
Formato: {"hero":{"eyebrow","title","subtitle"},"about":{"text"},"services":[{"index":0,"text":"descrição de 1-2 frases"}],"differentials":[{"index":0,"text":"..."}],"seo":{"title":"até 60 caracteres","description":"até 155 caracteres"}}`;

const STEPS = ['Analisando informações', 'Preparando identidade', 'Criando estrutura', 'Elaborando conteúdo', 'Configurando componentes', 'Preparando responsividade', 'Validando páginas', 'Gerando prévia'];

@Injectable()
export class AiService {
  constructor(private prisma: PrismaService, private sites: SitesService, private audit: AuditService, @Inject(LLM) public llm: LlmProvider) {}

  async checkLimit(a: Auth) {
    const org = await this.prisma.organization.findUniqueOrThrow({ where: { id: a.orgId } });
    const used = await this.prisma.aiGeneration.count({ where: { orgId: a.orgId, status: { in: ['SUCCEEDED', 'RUNNING'] }, createdAt: { gte: new Date(new Date().getFullYear(), new Date().getMonth(), 1) } } });
    if (used >= org.aiMonthlyLimit) throw new HttpException(`Limite mensal de gerações de IA atingido (${org.aiMonthlyLimit}). Ajuste o limite em Configurações.`, 429);
  }
  private async step(id: string, idx: number, state: 'running' | 'done' | 'error', extra?: string) {
    const g = await this.prisma.aiGeneration.findUniqueOrThrow({ where: { id } });
    const steps = (g.steps as any[]).filter((s) => s.idx !== idx).concat([{ idx, label: STEPS[idx], state, at: new Date().toISOString(), note: extra }]).sort((x, y) => x.idx - y.idx);
    await this.prisma.aiGeneration.update({ where: { id }, data: { steps } });
  }

  /** Inicia (ou retoma) uma geração. Idempotente por (org, idempotencyKey). */
  async start(a: Auth, input: { clientId: string; name: string; templateKey?: TemplateKey; briefing: unknown; idempotencyKey: string }) {
    const existing = await this.prisma.aiGeneration.findUnique({ where: { orgId_idempotencyKey: { orgId: a.orgId, idempotencyKey: input.idempotencyKey } } });
    if (existing) {
      if (existing.status === 'FAILED') { await this.checkLimit(a); await this.prisma.aiGeneration.update({ where: { id: existing.id }, data: { status: 'RUNNING', error: null } }); void this.run(a, existing.id); }
      return { id: existing.id, resumed: existing.status === 'FAILED', siteId: (existing.result as any)?.siteId ?? existing.siteId };
    }
    if (!this.llm.configured()) throw new HttpException({ message: 'Provedor de IA não configurado. Defina ANTHROPIC_API_KEY ou use o fluxo por template/briefing sem IA.', code: 'AI_NOT_CONFIGURED' }, 503);
    await this.checkLimit(a);
    const client = await this.prisma.client.findFirst({ where: { id: input.clientId, orgId: a.orgId, archivedAt: null } });
    if (!client) throw new NotFoundException('Cliente não encontrado');
    const id = uuid7();
    await this.prisma.aiGeneration.create({ data: { id, orgId: a.orgId, kind: 'site', status: 'RUNNING', idempotencyKey: input.idempotencyKey, provider: this.llm.name, input: input as unknown as Prisma.InputJsonValue, createdBy: a.userId } });
    void this.run(a, id);
    return { id, resumed: false, siteId: null };
  }

  async run(a: Auth, genId: string) {
    const t0 = Date.now();
    const g = await this.prisma.aiGeneration.findUniqueOrThrow({ where: { id: genId } });
    const input = g.input as any; const result: any = { ...(g.result as object ?? {}) };
    try {
      await this.step(genId, 0, 'running');
      const client = await this.prisma.client.findFirstOrThrow({ where: { id: input.clientId, orgId: a.orgId } });
      const bp = BriefingSchema.safeParse({ companyName: client.tradeName ?? client.legalName, segment: input.templateKey ?? 'servicos', city: client.city ?? '', ...(input.briefing ?? {}) });
      if (!bp.success) throw new Error('Briefing inválido: ' + bp.error.issues.map((i) => `${i.path.join('.')} ${i.message}`).join('; '));
      const briefing = bp.data; await this.step(genId, 0, 'done');
      await this.step(genId, 1, 'running'); await this.step(genId, 1, 'done');
      await this.step(genId, 2, 'running');
      if (!result.siteId) {
        const gen = generateSiteDoc(briefing, input.templateKey);
        const siteId = uuid7(); const slug = await this.sites.uniqueSlug(input.name);
        await this.prisma.site.create({ data: { id: siteId, orgId: a.orgId, clientId: client.id, name: input.name, slug, templateKey: input.templateKey ?? briefing.segment, briefing: briefing as object, responsibleId: a.userId, status: 'GENERATING' } });
        await this.sites.saveDoc(a, siteId, gen.doc, { source: 'TEMPLATE', note: 'Estrutura gerada (antes do conteúdo por IA)' });
        result.siteId = siteId; await this.prisma.aiGeneration.update({ where: { id: genId }, data: { siteId, result } });
      }
      await this.step(genId, 2, 'done');
      await this.step(genId, 3, 'running');
      if (!result.copy) {
        const out = await this.llm.complete(SYSTEM_COPY, `Estilo: ${briefing.style}. Segmento: ${briefing.segment}.\nBRIEFING:\n${JSON.stringify(briefing)}`, { timeoutMs: 90_000 });
        const parsed = CopySchema.safeParse(extractJson(out.text));
        if (!parsed.success) throw new Error('Estrutura inválida gerada pela IA: ' + parsed.error.issues[0]?.message);
        const guarded = guardFacts(parsed.data, briefing);
        result.copy = guarded.copy; result.dropped = guarded.dropped; result.model = out.model;
        await this.prisma.aiGeneration.update({ where: { id: genId }, data: { result, model: out.model, inputTokens: { increment: out.inputTokens }, outputTokens: { increment: out.outputTokens } } });
      }
      await this.step(genId, 3, 'done', result.dropped?.length ? `${result.dropped.length} trecho(s) descartado(s) por conter fatos não informados` : undefined);
      await this.step(genId, 4, 'running');
      const latest = await this.sites.latest(result.siteId);
      const merged = applyCopy(latest.doc as unknown as SiteDoc, result.copy, briefing);
      await this.step(genId, 4, 'done');
      await this.step(genId, 5, 'running'); await this.step(genId, 5, 'done');
      await this.step(genId, 6, 'running');
      const v = validateSiteDoc(merged); if (!v.ok) throw new Error('Documento inválido após IA: ' + v.errors[0]);
      const issues = [...seoCheck(v.doc).filter((i) => i.level === 'erro'), ...brokenLinks(v.doc)];
      await this.step(genId, 6, 'done', issues.length ? `${issues.length} pendência(s)` : undefined);
      await this.step(genId, 7, 'running');
      await this.sites.saveDoc(a, result.siteId, v.doc, { source: 'AI', note: 'Conteúdo gerado por IA' });
      await this.prisma.site.update({ where: { id: result.siteId }, data: { status: 'READY_FOR_REVIEW' } });
      await this.step(genId, 7, 'done');
      await this.prisma.aiGeneration.update({ where: { id: genId }, data: { status: 'SUCCEEDED', durationMs: Date.now() - t0 } });
      await this.audit.log(a, 'ai.generate_site', 'site', result.siteId, { generationId: genId, clientId: input.clientId });
    } catch (e) {
      const msg = (e as Error).message ?? 'Falha desconhecida';
      const cur = await this.prisma.aiGeneration.findUnique({ where: { id: genId } });
      const running = ((cur?.steps as any[]) ?? []).find((s) => s.state === 'running');
      if (running) await this.step(genId, running.idx, 'error', msg);
      await this.prisma.aiGeneration.update({ where: { id: genId }, data: { status: 'FAILED', error: msg, durationMs: Date.now() - t0 } });
      if (result.siteId) await this.prisma.site.update({ where: { id: result.siteId }, data: { status: 'FAILED' } }).catch(() => undefined);
    }
  }

  async interpret(a: Auth, text: string) {
    if (!this.llm.configured()) throw new HttpException({ message: 'Provedor de IA não configurado.', code: 'AI_NOT_CONFIGURED' }, 503);
    await this.checkLimit(a);
    const sys = `Converta a descrição livre de um negócio em JSON de briefing. Responda SOMENTE JSON com as chaves possíveis: companyName, segment (restaurante|clinica|oficina|consultoria|servicos), city, description, goal (contatos|pedidos|agendamentos|servicos|produtos|local|institucional), style (${'corporativo|minimalista|premium|luxo|tecnologico|moderno|industrial|institucional|criativo|profissional|sofisticado'}), colors:{primary,secondary,accent em #RRGGBB, só se o texto citar cores}, services:[{title,text}], differentials:[...], features:{whatsapp,form,location,gallery,faq}. Use APENAS informações presentes no texto; omita o que não foi dito. Nunca invente telefone, endereço, números ou preços.`;
    const out = await this.llm.complete(sys, text, { timeoutMs: 60_000, maxTokens: 1500 });
    const raw = extractJson(out.text) as Record<string, unknown>;
    const gid = uuid7();
    await this.prisma.aiGeneration.create({ data: { id: gid, orgId: a.orgId, kind: 'interpret', status: 'SUCCEEDED', idempotencyKey: gid, provider: this.llm.name, model: out.model, inputTokens: out.inputTokens, outputTokens: out.outputTokens, createdBy: a.userId } });
    const { contact: _c, ...rest } = raw as any; void _c;
    return guardFacts(rest, text).copy;
  }

  async edit(a: Auth, siteId: string, command: string, sectionId?: string) {
    if (!this.llm.configured()) throw new HttpException({ message: 'Provedor de IA não configurado.', code: 'AI_NOT_CONFIGURED' }, 503);
    await this.checkLimit(a);
    const site = await this.sites.load(a, siteId); const v = await this.sites.latest(siteId); const doc = v.doc as unknown as SiteDoc;
    const outline = doc.pages.map((p) => ({ pageId: p.id, slug: p.slug, sections: p.sections.map((s) => ({ id: s.id, type: s.type, variant: s.variant, props: s.id === sectionId || !sectionId ? s.props : undefined })) }));
    const sys = `Você edita sites estruturados. Responda SOMENTE JSON: {"summary":"o que muda","ops":[...]}. Operações permitidas:
{"op":"setProps","sectionId":"...","props":{campos a alterar}} | {"op":"setTheme","theme":{"primary":"#RRGGBB",...}} | {"op":"setVariant","sectionId":"...","variant":"..."} | {"op":"addSection","pageId":"...","afterSectionId":"..."?,"type":"${SECTION_TYPES.join('|')}","variant":"...","props":{...}} | {"op":"setPage","pageId":"...","seoTitle":"?","seoDescription":"?"}.
Variantes válidas: ${JSON.stringify(VARIANTS)}. Altere o MÍNIMO necessário. Se houver seção selecionada, restrinja-se a ela. Nunca invente depoimentos, números, credenciais ou resultados. Nunca inclua scripts, HTML ou URLs javascript:.`;
    const out = await this.llm.complete(sys, `Seção selecionada: ${sectionId ?? 'nenhuma'}\nComando: ${command}\nSite: ${site.name}\nTema: ${JSON.stringify(doc.theme)}\nEstrutura: ${JSON.stringify(outline)}`, { timeoutMs: 90_000 });
    const raw = extractJson(out.text) as any;
    const Ops = z.array(z.discriminatedUnion('op', [
      z.object({ op: z.literal('setProps'), sectionId: z.string(), props: z.record(z.unknown()) }),
      z.object({ op: z.literal('setTheme'), theme: z.record(z.unknown()) }),
      z.object({ op: z.literal('setVariant'), sectionId: z.string(), variant: z.string() }),
      z.object({ op: z.literal('addSection'), pageId: z.string(), afterSectionId: z.string().optional(), type: z.enum(SECTION_TYPES), variant: z.string(), props: z.record(z.unknown()) }),
      z.object({ op: z.literal('setPage'), pageId: z.string(), seoTitle: z.string().optional(), seoDescription: z.string().optional() }),
    ])).max(10);
    const pr = Ops.safeParse(raw.ops); if (!pr.success) throw new HttpException('A IA retornou operações inválidas. Reformule o comando.', 422);
    const next: SiteDoc = JSON.parse(JSON.stringify(doc)); const changes: string[] = [];
    for (const op of pr.data) {
      if (sectionId && 'sectionId' in op && op.sectionId !== sectionId) continue;
      const find = (id: string) => next.pages.flatMap((p) => p.sections).find((s) => s.id === id);
      if (op.op === 'setProps') { const s = find(op.sectionId); if (s) { s.props = { ...s.props, ...op.props }; changes.push(`Seção ${s.type}: ${Object.keys(op.props).join(', ')}`); } }
      else if (op.op === 'setTheme') { next.theme = { ...next.theme, ...op.theme } as SiteDoc['theme']; changes.push('Tema: ' + Object.keys(op.theme).join(', ')); }
      else if (op.op === 'setVariant') { const s = find(op.sectionId); if (s) { s.variant = op.variant; changes.push(`Seção ${s.type}: variante ${op.variant}`); } }
      else if (op.op === 'addSection') { const p = next.pages.find((x) => x.id === op.pageId); if (p) { const idx = op.afterSectionId ? p.sections.findIndex((s) => s.id === op.afterSectionId) + 1 : Math.max(p.sections.length - 1, 0); p.sections.splice(idx, 0, { id: newId(op.type), type: op.type, variant: op.variant, hidden: false, showOnDesktop: true, showOnMobile: true, props: op.props }); changes.push(`Nova seção ${op.type}`); } }
      else if (op.op === 'setPage') { const p = next.pages.find((x) => x.id === op.pageId); if (p) { if (op.seoTitle) p.seoTitle = op.seoTitle; if (op.seoDescription) p.seoDescription = op.seoDescription; changes.push(`SEO da página ${p.title}`); } }
    }
    const val = validateSiteDoc(next);
    if (!val.ok) throw new HttpException({ message: 'A proposta da IA gerou um documento inválido e foi descartada: ' + val.errors[0], details: val.errors }, 422);
    if (!changes.length) throw new HttpException('A IA não propôs alterações aplicáveis.', 422);
    const gid = uuid7();
    await this.prisma.aiGeneration.create({ data: { id: gid, orgId: a.orgId, siteId, kind: 'edit', status: 'SUCCEEDED', idempotencyKey: gid, provider: this.llm.name, model: out.model, inputTokens: out.inputTokens, outputTokens: out.outputTokens, input: { command, sectionId, baseHash: v.contentHash } as object, result: { doc: val.doc, changes } as unknown as Prisma.InputJsonValue, createdBy: a.userId } });
    return { proposalId: gid, summary: String(raw.summary ?? ''), changes, doc: val.doc };
  }
}

@Controller('ai')
export class AiController {
  constructor(private ai: AiService, private prisma: PrismaService, private sites: SitesService, private audit: AuditService) {}
  @Roles(...EDIT) @Get('status') status() { return { provider: this.ai.llm.name, configured: this.ai.llm.configured() }; }
  @Roles(...EDIT) @Post('generate-site') async generate(@CurrentAuth() a: Auth, @Body() body: unknown) {
    const d = parse(z.object({ clientId: z.string(), name: z.string().min(2).max(120), templateKey: z.enum(TEMPLATE_KEYS).optional(), briefing: z.unknown(), idempotencyKey: z.string().min(8).max(100) }), body);
    return this.ai.start(a, d as never);
  }
  @Roles(...STAFF) @Get('generations/:id') async get(@CurrentAuth() a: Auth, @Param('id') id: string) {
    const g = await this.prisma.aiGeneration.findFirst({ where: { id, orgId: a.orgId } });
    if (!g) throw new NotFoundException('Geração não encontrada');
    return { id: g.id, status: g.status, steps: g.steps, error: g.error, siteId: g.siteId ?? (g.result as any)?.siteId ?? null, inputTokens: g.inputTokens, outputTokens: g.outputTokens, durationMs: g.durationMs, dropped: (g.result as any)?.dropped ?? [] };
  }
  @Roles(...EDIT) @Post('interpret') interpret(@CurrentAuth() a: Auth, @Body() body: unknown) { return this.ai.interpret(a, parse(z.object({ text: z.string().min(10).max(3000) }), body).text); }
  @Roles(...EDIT) @Post('sites/:id/edit') edit(@CurrentAuth() a: Auth, @Param('id') id: string, @Body() body: unknown) {
    const d = parse(z.object({ command: z.string().min(3).max(500), sectionId: z.string().optional() }), body);
    return this.ai.edit(a, id, d.command, d.sectionId);
  }
  @Roles(...EDIT) @Post('sites/:id/edit/:proposalId/apply') async apply(@CurrentAuth() a: Auth, @Param('id') id: string, @Param('proposalId') pid: string) {
    await this.sites.load(a, id);
    const g = await this.prisma.aiGeneration.findFirst({ where: { id: pid, orgId: a.orgId, siteId: id, kind: 'edit' } });
    if (!g) throw new NotFoundException('Proposta não encontrada');
    const base = (g.input as any).baseHash;
    const r = await this.sites.saveDoc(a, id, (g.result as any).doc, { source: 'AI_EDIT', note: `IA: ${(g.input as any).command}`.slice(0, 200), baseHash: base });
    await this.audit.log(a, 'ai.edit_apply', 'site', id, { proposalId: pid, version: r.number });
    return r;
  }
}
void hashDoc;
