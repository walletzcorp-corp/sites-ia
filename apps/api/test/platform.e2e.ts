import * as fs from 'fs';
import * as path from 'path';
import { Ctx, auth, boot, briefing, jpg, login, png, webp } from './helpers';

let c: Ctx; let admin: string, editor: string, reviewer: string, publisher: string, beta: string;
let clientId: string, siteId: string, slug: string;
const H = (t: string) => auth(t);

beforeAll(async () => {
  fs.rmSync(path.resolve('./storage-test'), { recursive: true, force: true });
  c = await boot();
  admin = (await login(c, 'admin@walletz.test')).token; editor = (await login(c, 'editor@walletz.test')).token;
  reviewer = (await login(c, 'revisor@walletz.test')).token; publisher = (await login(c, 'publicador@walletz.test')).token;
  beta = (await login(c, 'admin@beta.test')).token;
});
afterAll(async () => { await c?.app.close(); await c?.prisma.$disconnect(); });

describe('Autenticação e usuários (CT001-CT010)', () => {
  it('CT001 login válido', async () => { const r = await c.http.post('/v1/auth/login').send({ email: 'admin@walletz.test', password: 'Walletz#Dev2026!' }); expect(r.status).toBe(201); expect(r.body.token).toBeTruthy(); expect(r.body.role).toBe('AGENCY_ADMIN'); });
  it('CT002 login inválido', async () => { expect((await c.http.post('/v1/auth/login').send({ email: 'admin@walletz.test', password: 'errada' })).status).toBe(401); expect((await c.http.post('/v1/auth/login').send({ email: 'x@y.test', password: 'errada' })).status).toBe(401); });
  it('CT003 logout invalida o token', async () => { const t = (await login(c, 'admin@walletz.test')).token; expect((await c.http.post('/v1/auth/logout').set(H(t))).status).toBe(201); expect((await c.http.get('/v1/auth/me').set(H(t))).status).toBe(401); admin = (await login(c, 'admin@walletz.test')).token; });
  it('CT004 sessão expirada/inválida', async () => { expect((await c.http.get('/v1/auth/me').set(H('abc.def.ghi'))).status).toBe(401); expect((await c.http.get('/v1/sites')).status).toBe(401); });
  it('CT005 recuperação de acesso', async () => {
    const f = await c.http.post('/v1/auth/forgot-password').send({ email: 'editor@walletz.test' }); expect(f.body.devToken).toBeTruthy();
    expect((await c.http.post('/v1/auth/reset-password').send({ token: f.body.devToken, password: 'curta' })).status).toBe(400);
    expect((await c.http.post('/v1/auth/reset-password').send({ token: f.body.devToken, password: 'NovaSenha2026x' })).status).toBe(201);
    expect((await c.http.post('/v1/auth/reset-password').send({ token: f.body.devToken, password: 'OutraSenha2026x' })).status).toBe(400);
    expect((await c.http.post('/v1/auth/login').send({ email: 'editor@walletz.test', password: 'NovaSenha2026x' })).status).toBe(201);
    editor = (await login(c, 'editor@walletz.test', 'NovaSenha2026x')).token;
  });
  it('CT006/CT007/CT008 cadastro, edição e desativação de usuário', async () => {
    const r = await c.http.post('/v1/team').set(H(admin)).send({ name: 'Novo Editor', email: 'novo@walletz.test', password: 'SenhaForte2026', role: 'EDITOR' }); expect(r.status).toBe(201);
    expect((await c.http.post('/v1/team').set(H(admin)).send({ name: 'Dup', email: 'novo@walletz.test', password: 'SenhaForte2026', role: 'EDITOR' })).status).toBe(409);
    expect((await c.http.post('/v1/team').set(H(admin)).send({ name: 'Fraco', email: 'fraco@walletz.test', password: '123', role: 'EDITOR' })).status).toBe(400);
    expect((await c.http.patch(`/v1/team/${r.body.id}`).set(H(admin)).send({ name: 'Editor Renomeado', role: 'REVIEWER' })).status).toBe(200);
    const t = (await login(c, 'novo@walletz.test', 'SenhaForte2026')).token;
    expect((await c.http.patch(`/v1/team/${r.body.id}`).set(H(admin)).send({ active: false })).status).toBe(200);
    expect((await c.http.get('/v1/auth/me').set(H(t))).status).toBe(401);
    expect((await c.http.post('/v1/auth/login').send({ email: 'novo@walletz.test', password: 'SenhaForte2026' })).status).toBe(401);
  });
  it('CT009 permissão insuficiente', async () => {
    expect((await c.http.post('/v1/team').set(H(editor)).send({ name: 'X Y', email: 'x@y.test', password: 'SenhaForte2026', role: 'EDITOR' })).status).toBe(403);
    expect((await c.http.post('/v1/clients').set(H(editor)).send({ legalName: 'Empresa Teste' })).status).toBe(403);
    expect((await c.http.get('/v1/audit').set(H(editor))).status).toBe(403);
  });
  it('CT010 troca de organização somente autorizada', async () => { const me = await c.http.get('/v1/auth/me').set(H(beta)); const other = await c.prisma.organization.findFirst({ where: { slug: 'walletz-agencia' } }); expect((await c.http.post('/v1/auth/switch-org').set(H(beta)).send({ orgId: other!.id })).status).toBe(403); expect(me.body.organizations).toHaveLength(1); });
});

describe('Clientes (CT011-CT020)', () => {
  it('CT011 cadastro + CT017/CT018 validações', async () => {
    expect((await c.http.post('/v1/clients').set(H(admin)).send({ legalName: '' })).status).toBe(400);
    expect((await c.http.post('/v1/clients').set(H(admin)).send({ legalName: 'Ruim Ltda', email: 'nao-e-email' })).status).toBe(400);
    expect((await c.http.post('/v1/clients').set(H(admin)).send({ legalName: 'Ruim Ltda', document: '11.111.111/1111-11' })).status).toBe(400);
    expect((await c.http.post('/v1/clients').set(H(admin)).send({ legalName: 'Pessoa', personType: 'PF', document: '123.456.789-00' })).status).toBe(400);
    const r = await c.http.post('/v1/clients').set(H(admin)).send({ legalName: 'Casa Demo Restaurante Ltda', tradeName: 'Casa Demo', document: '11.222.333/0001-81', city: 'Curitiba', state: 'PR', segment: 'restaurante', email: 'dono@casademo.test', contractValueCents: 29700, planKey: 'START' });
    expect(r.status).toBe(201); clientId = r.body.id;
  });
  it('CT012/CT015/CT016 edição, busca e filtros', async () => {
    expect((await c.http.patch(`/v1/clients/${clientId}`).set(H(admin)).send({ city: 'Londrina' })).status).toBe(200);
    expect((await c.http.get('/v1/clients?q=casa').set(H(editor))).body).toHaveLength(1);
    expect((await c.http.get('/v1/clients?q=inexistente').set(H(editor))).body).toHaveLength(0);
    expect((await c.http.get('/v1/clients?segment=oficina').set(H(editor))).body).toHaveLength(0);
  });
  it('CT013/CT014 arquivar e reativar', async () => {
    await c.http.post(`/v1/clients/${clientId}/archive`).set(H(admin)); expect((await c.http.get('/v1/clients').set(H(admin))).body).toHaveLength(0); expect((await c.http.get('/v1/clients?status=archived').set(H(admin))).body).toHaveLength(1);
    await c.http.post(`/v1/clients/${clientId}/reactivate`).set(H(admin)); expect((await c.http.get('/v1/clients').set(H(admin))).body).toHaveLength(1);
  });
  it('CT020 histórico', async () => { const h = await c.http.get(`/v1/clients/${clientId}/history`).set(H(admin)); expect(h.body.length).toBeGreaterThanOrEqual(3); });
});

describe('Sites, versões e editor (CT021-CT030, CT041-CT065)', () => {
  it('CT022/CT023 criar por briefing e por template', async () => {
    const r = await c.http.post('/v1/sites').set(H(editor)).send({ clientId, name: 'Casa Demo', mode: 'briefing', templateKey: 'restaurante', briefing: briefing() });
    expect(r.status).toBe(201); siteId = r.body.id; slug = r.body.slug;
    const t = await c.http.post('/v1/sites').set(H(editor)).send({ clientId, name: 'Clínica Modelo', mode: 'template', templateKey: 'clinica', briefing: { segment: 'clinica' } }); expect(t.status).toBe(201);
    expect(t.body.pendencies.length).toBeGreaterThan(0);
    expect((await c.http.post('/v1/sites').set(H(editor)).send({ clientId: 'nao-existe', name: 'Xy', mode: 'template', templateKey: 'oficina', briefing: {} })).status).toBe(404);
  });
  it('CT060 persistência + CT041/42 edição de título e parágrafo', async () => {
    const g = await c.http.get(`/v1/sites/${siteId}`).set(H(editor)); const doc = g.body.doc; const hero = doc.pages[0].sections.find((s: any) => s.type === 'hero');
    hero.props.title = 'Título editado'; hero.props.subtitle = 'Parágrafo editado';
    const s = await c.http.put(`/v1/sites/${siteId}/doc`).set(H(editor)).send({ doc, baseHash: g.body.hash }); expect(s.status).toBe(200); expect(s.body.changed).toBe(true);
    const again = await c.http.get(`/v1/sites/${siteId}`).set(H(editor)); expect(again.body.doc.pages[0].sections.find((x: any) => x.type === 'hero').props.title).toBe('Título editado');
  });
  it('CT048-CT055/CT065 adicionar/duplicar/remover/reordenar seções e páginas, menu', async () => {
    const g = await c.http.get(`/v1/sites/${siteId}`).set(H(editor)); const doc = g.body.doc; const home = doc.pages[0];
    const nav = home.sections[0]; const sections = home.sections;
    sections.splice(2, 0, { id: 'sec_novo1', type: 'cta', variant: 'band', hidden: false, showOnDesktop: true, showOnMobile: true, props: { title: 'Reserve', text: '', button: { label: 'Reservar', href: '#contato' } } });
    const dup = JSON.parse(JSON.stringify(sections[2])); dup.id = 'sec_dup1'; sections.splice(3, 0, dup);
    const [moved] = sections.splice(3, 1); sections.splice(1, 0, moved);
    doc.pages.push({ id: 'page_nova', slug: 'novidades', title: 'Novidades', seoTitle: 'Novidades | Casa Demo', seoDescription: 'Novidades da Casa Demo, restaurante demonstrativo em Curitiba, com cardápio e reservas.', noindex: false, sections: [JSON.parse(JSON.stringify({ ...nav, id: 'hdr_novid' })), { ...JSON.parse(JSON.stringify(sections.find((x: any) => x.type === 'footer'))), id: 'ftr_novid' }] });
    nav.props.links.push({ label: 'Novidades', href: '/novidades' });
    let r = await c.http.put(`/v1/sites/${siteId}/doc`).set(H(editor)).send({ doc, baseHash: g.body.hash }); expect(r.status).toBe(200);
    const g2 = await c.http.get(`/v1/sites/${siteId}`).set(H(editor)); expect(g2.body.doc.pages.map((p: any) => p.slug)).toContain('novidades'); expect(g2.body.doc.pages[0].sections[1].id).toBe('sec_dup1');
    const d2 = g2.body.doc; d2.pages = d2.pages.filter((p: any) => p.slug !== 'novidades'); d2.pages[0].sections = d2.pages[0].sections.filter((s: any) => s.id !== 'sec_dup1');
    d2.pages[0].sections[0].props.links = d2.pages[0].sections[0].props.links.filter((l: any) => l.href !== '/novidades');
    r = await c.http.put(`/v1/sites/${siteId}/doc`).set(H(editor)).send({ doc: d2, baseHash: g2.body.hash }); expect(r.status).toBe(200);
  });
  it('CT044/CT045/CT046 link, cor e fonte validados; documento inválido é rejeitado', async () => {
    const g = await c.http.get(`/v1/sites/${siteId}`).set(H(editor)); const doc = g.body.doc;
    doc.theme.primary = '#123456'; doc.theme.headingStack = 'display'; expect((await c.http.put(`/v1/sites/${siteId}/doc`).set(H(editor)).send({ doc, baseHash: g.body.hash })).status).toBe(200);
    const bad = JSON.parse(JSON.stringify(doc)); bad.theme.primary = 'vermelho'; expect((await c.http.put(`/v1/sites/${siteId}/doc`).set(H(editor)).send({ doc: bad })).status).toBe(400);
    const bad2 = JSON.parse(JSON.stringify(doc)); bad2.pages[0].sections[0].props.links[0].href = 'javascript:alert(1)'; expect((await c.http.put(`/v1/sites/${siteId}/doc`).set(H(editor)).send({ doc: bad2 })).status).toBe(400);
  });
  it('CT062 edição simultânea: conflito 409', async () => {
    const g = await c.http.get(`/v1/sites/${siteId}`).set(H(editor)); const a = JSON.parse(JSON.stringify(g.body.doc)); const b = JSON.parse(JSON.stringify(g.body.doc));
    a.brand.tagline = 'A'; b.brand.tagline = 'B';
    expect((await c.http.put(`/v1/sites/${siteId}/doc`).set(H(editor)).send({ doc: a, baseHash: g.body.hash })).status).toBe(200);
    const conflict = await c.http.put(`/v1/sites/${siteId}/doc`).set(H(admin)).send({ doc: b, baseHash: g.body.hash }); expect(conflict.status).toBe(409);
  });
  it('CT058/CT059 autosave atualiza rascunho sem inflar histórico', async () => {
    const before = (await c.http.get(`/v1/sites/${siteId}/versions`).set(H(editor))).body.length;
    let g = await c.http.get(`/v1/sites/${siteId}`).set(H(editor)); let d = g.body.doc;
    for (const t of ['a1', 'a2', 'a3']) { d.brand.tagline = t; const r = await c.http.put(`/v1/sites/${siteId}/doc`).set(H(editor)).send({ doc: d, baseHash: g.body.hash, autosave: true }); expect(r.status).toBe(200); g = await c.http.get(`/v1/sites/${siteId}`).set(H(editor)); d = g.body.doc; }
    const after = (await c.http.get(`/v1/sites/${siteId}/versions`).set(H(editor))).body.length; expect(after - before).toBeLessThanOrEqual(1);
  });
  it('CT056/CT057 histórico: diff e restauração de versão', async () => {
    const v = (await c.http.get(`/v1/sites/${siteId}/versions`).set(H(editor))).body; expect(v.length).toBeGreaterThan(2);
    const first = v[v.length - 1].number; const last = v[0].number;
    const diff = await c.http.get(`/v1/sites/${siteId}/diff?from=${first}&to=${last}`).set(H(editor)); expect(diff.body.changes.length).toBeGreaterThan(0);
    const rs = await c.http.post(`/v1/sites/${siteId}/versions/${first}/restore`).set(H(editor)); expect(rs.status).toBe(201);
    const g = await c.http.get(`/v1/sites/${siteId}`).set(H(editor)); expect(g.body.doc.pages[0].sections.find((s: any) => s.type === 'hero').props.title).not.toBe('Título editado');
  });
  it('CT026/CT029/CT028/CT027 duplicar, renomear, arquivar e excluir', async () => {
    const d = await c.http.post(`/v1/sites/${siteId}/duplicate`).set(H(editor)); expect(d.status).toBe(201); expect(d.body.slug).not.toBe(slug);
    expect((await c.http.patch(`/v1/sites/${d.body.id}`).set(H(editor)).send({ name: 'Outro Nome' })).status).toBe(200);
    expect((await c.http.post(`/v1/sites/${d.body.id}/archive`).set(H(admin))).status).toBe(201);
    expect((await c.http.delete(`/v1/sites/${d.body.id}`).set(H(editor))).status).toBe(403);
    expect((await c.http.delete(`/v1/sites/${d.body.id}`).set(H(admin))).status).toBe(200);
    expect((await c.http.get(`/v1/sites/${d.body.id}`).set(H(admin))).status).toBe(404);
  });
  it('checks: SEO e links', async () => { const r = await c.http.get(`/v1/sites/${siteId}/checks`).set(H(editor)); expect(r.body.brokenLinks).toEqual([]); expect(Array.isArray(r.body.seo)).toBe(true); });
  it('prévia privada: noindex e token', async () => {
    const t = await c.http.post(`/v1/sites/${siteId}/preview-token`).set(H(editor)); const p = await c.http.get(new URL(t.body.base).pathname);
    expect(p.status).toBe(200); expect(p.text).toContain('noindex'); expect(p.headers['x-robots-tag']).toContain('noindex');
    expect((await c.http.get('/v1/public/preview/token-invalido')).status).toBe(403);
    expect((await c.http.get(new URL(t.body.base).pathname + '/inexistente')).status).toBe(404);
  });
});

describe('Imagens (CT066-CT075)', () => {
  let mid: string; let ref: string;
  it('CT066/67/68 uploads PNG, JPEG, WebP e CT071 otimização', async () => {
    for (const [buf, n] of [[await png(), 'a.png'], [await jpg(), 'b.jpg'], [await webp(), 'c.webp']] as const) {
      const r = await c.http.post('/v1/media').set(H(editor)).field('clientId', clientId).attach('file', buf, n); expect(r.status).toBe(201); mid = r.body.id; ref = r.body.ref;
      const f = await c.http.get(r.body.url); expect(f.status).toBe(200); expect(f.headers['content-type']).toBe('image/webp');
    }
    const big = await png(3000, 2000); const r = await c.http.post('/v1/media').set(H(editor)).attach('file', big, 'big.png'); expect(r.body.width).toBeLessThanOrEqual(2000);
  });
  it('CT069/CT070 inválido e acima do limite', async () => {
    expect((await c.http.post('/v1/media').set(H(editor)).attach('file', Buffer.from('não é imagem'), 'x.png')).status).toBe(400);
    expect((await c.http.post('/v1/media').set(H(editor)).attach('file', Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>'), 'x.svg')).status).toBe(400);
    expect((await c.http.post('/v1/media').set(H(editor)).attach('file', Buffer.alloc(9 * 1024 * 1024, 1), 'grande.png')).status).toBe(413);
    expect((await c.http.post('/v1/media').set(H(editor))).status).toBe(400);
  });
  it('CT075/CT072 texto alternativo e substituição', async () => { expect((await c.http.patch(`/v1/media/${mid}`).set(H(editor)).send({ alt: 'Foto do salão' })).status).toBe(200); expect((await c.http.post(`/v1/media/${mid}/replace`).set(H(editor)).attach('file', await png(), 'n.png')).status).toBe(201); });
  it('CT073 remoção de arquivo em uso é bloqueada; livre é removido', async () => {
    const g = await c.http.get(`/v1/sites/${siteId}`).set(H(editor)); const d = g.body.doc; const hero = d.pages[0].sections.find((s: any) => s.type === 'hero'); hero.props.imageUrl = ref; hero.props.imageAlt = 'Salão';
    expect((await c.http.put(`/v1/sites/${siteId}/doc`).set(H(editor)).send({ doc: d, baseHash: g.body.hash })).status).toBe(200);
    expect((await c.http.delete(`/v1/media/${mid}`).set(H(admin))).status).toBe(409);
    const free = await c.http.post('/v1/media').set(H(editor)).attach('file', await png(), 'livre.png'); expect((await c.http.delete(`/v1/media/${free.body.id}`).set(H(editor))).status).toBe(200);
  });
  it('CT074/CT142 biblioteca separada por organização', async () => { const mine = await c.http.get('/v1/media').set(H(editor)); expect(mine.body.length).toBeGreaterThan(0); expect((await c.http.get('/v1/media').set(H(beta))).body).toHaveLength(0); expect((await c.http.delete(`/v1/media/${mid}`).set(H(beta))).status).toBe(404); expect((await c.http.get(`/v1/public/media/${mid}?exp=1&sig=x`)).status).toBe(403); });
});

describe('Aprovação, publicação e rollback (CT101-CT120, CT149-CT150)', () => {
  let depA: string, depB: string; let token: string;
  it('CT101 publicar sem aprovação é bloqueado', async () => { const r = await c.http.post(`/v1/sites/${siteId}/publish`).set(H(publisher)); expect(r.status).toBe(409); expect(r.body.traceId).toBeTruthy(); });
  it('CT104/CT106 aprovação do cliente por link privado vinculada à versão', async () => {
    const q = await c.http.post(`/v1/sites/${siteId}/approvals`).set(H(editor)).send({ validDays: 7 }); expect(q.status).toBe(201); token = q.body.token;
    const info = await c.http.get(`/v1/public/review/${token}`); expect(info.status).toBe(200); expect(info.body.stale).toBe(false);
    expect((await c.http.get('/v1/public/review/token-errado')).status).toBe(404);
    expect((await c.http.post(`/v1/public/review/${token}/comments`).send({ author: 'Cliente', text: 'Gostei do topo' })).status).toBe(201);
    const g = await c.http.get(`/v1/sites/${siteId}`).set(H(editor)); const d = g.body.doc; d.brand.tagline = 'Alterado após envio'; await c.http.put(`/v1/sites/${siteId}/doc`).set(H(editor)).send({ doc: d, baseHash: g.body.hash });
    expect((await c.http.post(`/v1/public/review/${token}/decision`).send({ decision: 'approve', name: 'Cliente' })).status).toBe(410);
  });
  it('CT105 solicitar alterações; CT149 revogação; CT150 expiração', async () => {
    let q = await c.http.post(`/v1/sites/${siteId}/approvals`).set(H(editor)).send({}); expect((await c.http.post(`/v1/public/review/${q.body.token}/decision`).send({ decision: 'changes', name: 'Cliente', comment: 'Trocar foto' })).body.status).toBe('CHANGES_REQUESTED');
    expect((await c.http.post(`/v1/public/review/${q.body.token}/decision`).send({ decision: 'approve', name: 'Cliente' })).status).toBe(409);
    q = await c.http.post(`/v1/sites/${siteId}/approvals`).set(H(editor)).send({}); await c.http.post(`/v1/approvals/${q.body.id}/revoke`).set(H(editor)); expect((await c.http.get(`/v1/public/review/${q.body.token}`)).status).toBe(410);
    q = await c.http.post(`/v1/sites/${siteId}/approvals`).set(H(editor)).send({}); await c.prisma.approvalRequest.update({ where: { id: q.body.id }, data: { expiresAt: new Date(Date.now() - 1000) } }); expect((await c.http.get(`/v1/public/review/${q.body.token}`)).status).toBe(410);
  });
  it('aprovação válida pelo cliente libera a publicação', async () => {
    const q = await c.http.post(`/v1/sites/${siteId}/approvals`).set(H(editor)).send({}); const r = await c.http.post(`/v1/public/review/${q.body.token}/decision`).send({ decision: 'approve', name: 'Dono da Casa' }); expect(r.body.status).toBe('APPROVED');
    expect((await c.http.get(`/v1/sites/${siteId}`).set(H(editor))).body.site.status).toBe('APPROVED');
    expect((await c.http.post(`/v1/sites/${siteId}/publish`).set(H(editor))).status).toBe(403);
  });
  it('CT107-CT110 publica em homologação, confirma URL real e versão', async () => {
    const r = await c.http.post(`/v1/sites/${siteId}/publish`).set(H(publisher)); if (r.status !== 201) console.log('PUBLISH', JSON.stringify(r.body)); expect(r.status).toBe(201); depA = r.body.deploymentId; expect(r.body.verifiedStatus).toBe(200); expect(r.body.https).toBe(false);
    const live = await fetch(r.body.url); const html = await live.text(); expect(live.status).toBe(200); expect(html).toContain(`content="${depA}"`); expect(html).toContain('canonical');
    expect(html).toContain('wa.me/5541987654321'); expect(html).toContain('/assets/');
    expect((await c.http.get(`/s/${slug}/robots.txt`)).text).toContain('Sitemap'); expect((await c.http.get(`/s/${slug}/sitemap.xml`)).text).toContain('<urlset');
    const nf = await c.http.get(`/s/${slug}/nao-existe`); expect(nf.status).toBe(404); expect(nf.text).toContain('Página não encontrada');
    expect((await c.http.get(`/s/${slug}/..%2f..%2fpackage.json`)).status).toBeGreaterThanOrEqual(403);
    expect((await c.http.get(`/v1/sites/${siteId}`).set(H(editor))).body.site.status).toBe('PUBLISHED');
    const asset = html.match(/\/s\/[^"]*\/assets\/[0-9a-f-]+\.webp|\/assets\/[0-9a-f-]+\.webp/)![0]; expect((await fetch(`${c.base}${asset.startsWith('/s/') ? '' : `/s/${slug}`}${asset}`)).status).toBe(200);
  });
  it('CT111/CT113/CT112 atualização preserva anterior; falha mantém a última no ar', async () => {
    const g = await c.http.get(`/v1/sites/${siteId}`).set(H(editor)); const d = g.body.doc; d.pages[0].sections.find((s: any) => s.type === 'hero').props.title = 'Versão 2 do site';
    await c.http.put(`/v1/sites/${siteId}/doc`).set(H(editor)).send({ doc: d, baseHash: g.body.hash });
    expect((await c.http.get(`/v1/sites/${siteId}`).set(H(editor))).body.approved).toBe(false);
    expect((await c.http.post(`/v1/sites/${siteId}/publish`).set(H(publisher))).status).toBe(409);
    await c.http.post(`/v1/sites/${siteId}/approvals/internal`).set(H(reviewer));
    process.env.WALLETZ_TEST_FAIL_VERIFY = '1'; const fail = await c.http.post(`/v1/sites/${siteId}/publish`).set(H(publisher)); delete process.env.WALLETZ_TEST_FAIL_VERIFY;
    expect(fail.status).toBe(502); expect(fail.body.message).toContain('versão anterior permanece');
    const still = await (await fetch(`${c.base}/s/${slug}/`)).text(); expect(still).toContain(`content="${depA}"`);
    expect((await c.http.get(`/v1/sites/${siteId}`).set(H(editor))).body.site.status).toBe('PUBLISHED');
    const ok = await c.http.post(`/v1/sites/${siteId}/publish`).set(H(publisher)); expect(ok.status).toBe(201); depB = ok.body.deploymentId; expect(await (await fetch(`${c.base}/s/${slug}/`)).text()).toContain('Versão 2 do site');
  });
  it('CT114/CT115/CT120 rollback e histórico de publicações', async () => {
    const rb = await c.http.post(`/v1/sites/${siteId}/deployments/${depA}/rollback`).set(H(publisher)); expect(rb.status).toBe(201);
    const html = await (await fetch(`${c.base}/s/${slug}/`)).text(); expect(html).toContain(`content="${depA}"`); expect(html).not.toContain('Versão 2 do site');
    const deps = await c.http.get(`/v1/sites/${siteId}/deployments`).set(H(editor)); expect(deps.body.length).toBeGreaterThanOrEqual(3); expect(deps.body.some((x: any) => x.status === 'FAILED')).toBe(true); expect(deps.body.find((x: any) => x.id === depA).isCurrent).toBe(true);
    expect((await c.http.post(`/v1/sites/${siteId}/deployments/${depB}/rollback`).set(H(publisher))).status).toBe(201);
  });
  it('CT116/CT117 despublicar e reativar', async () => {
    expect((await c.http.post(`/v1/sites/${siteId}/unpublish`).set(H(publisher))).status).toBe(201); expect((await fetch(`${c.base}/s/${slug}/`)).status).toBe(404);
    expect((await c.http.post(`/v1/sites/${siteId}/deployments/${depB}/rollback`).set(H(publisher))).status).toBe(201); expect((await fetch(`${c.base}/s/${slug}/`)).status).toBe(200);
  });
  it('CT118/CT119 domínios inválidos e já vinculados', async () => {
    expect((await c.http.post(`/v1/sites/${siteId}/domains`).set(H(admin)).send({ hostname: 'invalido' })).status).toBe(400);
    const ok = await c.http.post(`/v1/sites/${siteId}/domains`).set(H(admin)).send({ hostname: 'casademo-homolog.example.com' }); expect(ok.status).toBe(201); expect(ok.body.dns[0].type).toBe('TXT');
    expect((await c.http.post(`/v1/sites/${siteId}/domains`).set(H(admin)).send({ hostname: 'casademo-homolog.example.com' })).status).toBe(409);
    expect((await c.http.post(`/v1/domains/${ok.body.id}/verify`).set(H(admin))).body.verified).toBe(false);
  });
  it('CT145 isolamento de domínios', async () => { expect((await c.http.post(`/v1/sites/${siteId}/domains`).set(H(beta)).send({ hostname: 'outro.example.com' })).status).toBe(404); });
});

describe('Formulários, contatos e analytics (CT091-CT100, CT156)', () => {
  const sub = (b: object) => c.http.post(`/v1/public/forms/${siteId}`).send({ _elapsed: 5000, ...b });
  it('CT091 envio válido persiste e aparece no painel; CT098 associado ao cliente', async () => {
    const r = await sub({ name: 'Maria', phone: '(41) 99999-1234', email: 'maria@x.test', message: 'Quero reservar', page: '/' }); expect(r.status).toBe(201);
    const l = await c.http.get('/v1/contacts').set(H(editor)); expect(l.body).toHaveLength(1); expect(l.body[0].clientId).toBe(clientId); expect(l.body[0].siteId).toBe(siteId);
  });
  it('CT092/93/94 validações', async () => { expect((await sub({ name: 'A', email: 'ruim' })).status).toBe(400); expect((await sub({ name: 'A', phone: '123' })).status).toBe(400); expect((await sub({})).status).toBe(400); });
  it('CT095/CT100 duplicidade e proteção contra abuso', async () => {
    const r = await sub({ name: 'Maria', phone: '(41) 99999-1234', email: 'maria@x.test', message: 'Quero reservar' }); expect(r.body.duplicate).toBe(true);
    expect((await sub({ name: 'Bot', website: 'http://spam' })).status).toBe(400); expect((await c.http.post(`/v1/public/forms/${siteId}`).send({ name: 'Rápido', _elapsed: 100 })).status).toBe(400);
    expect((await c.http.post('/v1/public/forms/00000000-0000-0000-0000-000000000000').send({ name: 'x', _elapsed: 5000 })).status).toBe(404);
  });
  it('CT096 falha de persistência não confirma sucesso', async () => {
    const spy = jest.spyOn(c.prisma.contact, 'create'); void spy; spy.mockRestore();
    // simula indisponibilidade real do banco para o contato: tabela renomeada temporariamente
    await c.prisma.$executeRawUnsafe('ALTER TABLE contacts RENAME TO contacts_off');
    const r = await sub({ name: 'Joao', phone: '41988887777', message: 'x1' });
    await c.prisma.$executeRawUnsafe('ALTER TABLE contacts_off RENAME TO contacts');
    expect(r.status).toBe(500); expect(r.body.ok).toBeUndefined();
  });
  it('CT097/CT099 gestão e exportação segura', async () => {
    const l = await c.http.get('/v1/contacts').set(H(editor)); const id = l.body[0].id;
    expect((await c.http.patch(`/v1/contacts/${id}`).set(H(editor)).send({ status: 'IN_PROGRESS', notes: 'Ligar' })).status).toBe(200);
    await sub({ name: '=HYPERLINK("http://x")', phone: '41977776666', message: 'inj' });
    const csv = await c.http.get('/v1/contacts-export').set(H(editor)); expect(csv.text).toContain('Maria'); expect(csv.text).not.toMatch(/,"=HYPERLINK/); expect(csv.text).toContain("\"'=HYPERLINK");
  });
  it('CT143 isolamento de leads', async () => { expect((await c.http.get('/v1/contacts').set(H(beta))).body).toHaveLength(0); const l = await c.http.get('/v1/contacts').set(H(editor)); expect((await c.http.patch(`/v1/contacts/${l.body[0].id}`).set(H(beta)).send({ status: 'DONE' })).status).toBe(404); });
  it('analytics: eventos reais; tentativa de envio não vira conversão', async () => {
    await c.http.post(`/v1/public/sites/${siteId}/events`).set('User-Agent', 'Mozilla iPhone Mobile').send({ type: 'page_view', path: '/', ref: 'https://google.com/' }); await c.http.post(`/v1/public/sites/${siteId}/events`).send({ type: 'click_whatsapp', path: '/' }); await c.http.post(`/v1/public/sites/${siteId}/events`).send({ type: 'form_submit', path: '/' });
    expect((await c.http.post(`/v1/public/sites/${siteId}/events`).send({ type: 'qualquer_coisa' })).status).toBe(400);
    const a = await c.http.get(`/v1/sites/${siteId}/analytics`).set(H(editor)); expect(a.body.pageViews).toBe(1); expect(a.body.whatsappClicks).toBe(1); expect(a.body.formsConfirmed).toBe(2); expect(a.body.devices[0].device).toBe('mobile'); expect((await c.http.get(`/v1/sites/${siteId}/analytics`).set(H(beta))).status).toBe(404);
  });
  it('dashboard com dados reais', async () => { const d = await c.http.get('/v1/dashboard').set(H(admin)); expect(d.body.clients).toBe(1); expect(d.body.published).toBe(1); expect(d.body.contacts).toBe(2); expect(d.body.visits).toBe(1); expect(d.body.recurringRevenueCents).toBe(29700); expect(d.body.ai.costUsd).toBeNull(); });
});

describe('Isolamento multi-tenant e papel CLIENTE (CT141-CT148)', () => {
  it('CT141/CT144 outra organização não vê nem altera sites', async () => {
    expect((await c.http.get('/v1/sites').set(H(beta))).body).toHaveLength(0);
    for (const [m, u] of [['get', `/v1/sites/${siteId}`], ['get', `/v1/sites/${siteId}/versions`], ['get', `/v1/sites/${siteId}/deployments`], ['get', `/v1/sites/${siteId}/approvals`], ['post', `/v1/sites/${siteId}/publish`], ['post', `/v1/sites/${siteId}/duplicate`]] as const) expect([403, 404]).toContain((await (c.http as any)[m](u).set(H(beta))).status);
    expect((await c.http.put(`/v1/sites/${siteId}/doc`).set(H(beta)).send({ doc: {} })).status).toBe(404);
    expect((await c.http.get(`/v1/clients/${clientId}`).set(H(beta))).status).toBe(404);
    expect((await c.http.post('/v1/sites').set(H(beta)).send({ clientId, name: 'Invasor', mode: 'template', templateKey: 'oficina', briefing: {} })).status).toBe(404);
  });
  it('papel CLIENTE vê apenas seus próprios sites e contatos', async () => {
    const other = await c.http.post('/v1/clients').set(H(admin)).send({ legalName: 'Outro Cliente Ltda' }); const s2 = await c.http.post('/v1/sites').set(H(editor)).send({ clientId: other.body.id, name: 'Site Outro', mode: 'template', templateKey: 'oficina', briefing: {} });
    const u = await c.http.post('/v1/team').set(H(admin)).send({ name: 'Dono Casa', email: 'dono@casademo.test', password: 'SenhaCliente2026', role: 'CLIENT', clientId }); expect(u.status).toBe(201);
    const t = (await login(c, 'dono@casademo.test', 'SenhaCliente2026')).token;
    const sites = await c.http.get('/v1/sites').set(H(t)); expect(sites.body.length).toBeGreaterThan(0); expect(sites.body.every((x: any) => x.client.id === clientId)).toBe(true); expect(sites.body.map((x: any) => x.id)).toContain(siteId); expect(sites.body.map((x: any) => x.id)).not.toContain(s2.body.id);
    expect((await c.http.get(`/v1/sites/${s2.body.id}`).set(H(t))).status).toBe(404); expect((await c.http.get('/v1/contacts').set(H(t))).body.every((x: any) => x.clientId === clientId)).toBe(true);
    expect((await c.http.put(`/v1/sites/${siteId}/doc`).set(H(t)).send({ doc: {} })).status).toBe(403); expect((await c.http.post(`/v1/sites/${siteId}/publish`).set(H(t))).status).toBe(403); expect((await c.http.get('/v1/clients').set(H(t))).status).toBe(403); expect((await c.http.get('/v1/media').set(H(t))).status).toBe(403);
  });
  it('CT146/CT147/CT148 sem autorização, sem segredos, auditoria', async () => {
    expect((await c.http.get('/v1/contacts')).status).toBe(401);
    const me = await c.http.get('/v1/team').set(H(admin)); expect(JSON.stringify(me.body)).not.toMatch(/passwordHash|resetToken/);
    const pub = await (await fetch(`${c.base}/s/${slug}/`)).text(); expect(pub).not.toMatch(/JWT_SECRET|ANTHROPIC|passwordHash|DATABASE_URL/);
    const a = await c.http.get('/v1/audit').set(H(admin)); const actions = a.body.map((x: any) => x.action); for (const k of ['auth.login', 'client.create', 'site.create', 'site.publish', 'site.publish_failed', 'site.rollback', 'approval.approve', 'media.upload', 'user.create']) expect(actions).toContain(k);
    expect((await c.http.get('/v1/audit').set(H(beta))).body.some((x: any) => x.action === 'site.publish')).toBe(false);
  });
});

describe('IA (CT031-CT040)', () => {
  const gen = (b: object) => c.http.post('/v1/ai/generate-site').set(H(editor)).send(b);
  const wait = async (id: string) => { for (let i = 0; i < 80; i++) { const r = await c.http.get(`/v1/ai/generations/${id}`).set(H(editor)); if (['SUCCEEDED', 'FAILED'].includes(r.body.status)) return r.body; await new Promise((r) => setTimeout(r, 100)); } throw new Error('timeout teste'); };
  it('CT031 geração com progresso por etapas, persistida; CT039 conteúdo do usuário preservado', async () => {
    const r = await gen({ clientId, name: 'Casa Demo IA', templateKey: 'restaurante', briefing: briefing(), idempotencyKey: 'chave-ia-0001' }); expect(r.status).toBe(201);
    const done = await wait(r.body.id); expect(done.status).toBe('SUCCEEDED'); expect(done.steps.map((s: any) => s.state).every((s: string) => s === 'done')).toBe(true); expect(done.steps).toHaveLength(8); expect(done.inputTokens).toBeGreaterThan(0);
    const s = await c.http.get(`/v1/sites/${done.siteId}`).set(H(editor)); expect(s.body.site.status).toBe('READY_FOR_REVIEW'); const hero = s.body.doc.pages[0].sections.find((x: any) => x.type === 'hero'); expect(hero.props.title).toBe('Sabor que acolhe');
    const menu = s.body.doc.pages[0].sections.find((x: any) => x.type === 'menu'); expect(menu.props.items[0].text).toBe('Prato preparado na hora.'); expect(menu.props.items[1].text).toBe('Descrição B');
  });
  it('CT037 repetição da solicitação não duplica site nem consumo', async () => {
    const calls = c.llm.calls; const before = await c.prisma.site.count();
    const r = await gen({ clientId, name: 'Casa Demo IA', templateKey: 'restaurante', briefing: briefing(), idempotencyKey: 'chave-ia-0001' }); expect(r.status).toBe(201); expect(c.llm.calls).toBe(calls); expect(await c.prisma.site.count()).toBe(before);
  });
  it('CT033/CT034/CT038/CT036 falha do provedor, JSON inválido e retomada sem recriar o site', async () => {
    c.llm.mode = 'fail'; const r = await gen({ clientId, name: 'Site Falha', templateKey: 'oficina', briefing: briefing({ segment: 'oficina' }), idempotencyKey: 'chave-ia-0002' }); const f = await wait(r.body.id);
    expect(f.status).toBe('FAILED'); expect(f.error).toContain('503'); expect(f.steps.find((s: any) => s.state === 'error')).toBeTruthy();
    const siteCount = await c.prisma.site.count(); c.llm.mode = 'badjson'; const r2 = await gen({ clientId, name: 'Site Falha', templateKey: 'oficina', briefing: briefing({ segment: 'oficina' }), idempotencyKey: 'chave-ia-0002' }); expect(r2.body.resumed).toBe(true);
    const f2 = await wait(r.body.id); expect(f2.status).toBe('FAILED'); expect(f2.error).toMatch(/JSON/); expect(await c.prisma.site.count()).toBe(siteCount);
    c.llm.mode = 'ok'; await gen({ clientId, name: 'Site Falha', templateKey: 'oficina', briefing: briefing({ segment: 'oficina' }), idempotencyKey: 'chave-ia-0002' }); const f3 = await wait(r.body.id); expect(f3.status).toBe('SUCCEEDED'); expect(await c.prisma.site.count()).toBe(siteCount);
  });
  it('CT040 fatos inventados (números/anos) são descartados', async () => {
    c.llm.mode = 'invented'; const r = await gen({ clientId, name: 'Site Inventado', templateKey: 'consultoria', briefing: briefing({ segment: 'consultoria', description: 'Consultoria demonstrativa.' }), idempotencyKey: 'chave-ia-0003' }); const d = await wait(r.body.id); c.llm.mode = 'ok';
    expect(d.status).toBe('SUCCEEDED'); expect(d.dropped.length).toBeGreaterThan(0); const s = await c.http.get(`/v1/sites/${d.siteId}`).set(H(editor)); const txt = JSON.stringify(s.body.doc); expect(txt).not.toMatch(/25 anos|10\.000|1999/);
  });
  it('CT032 informações incompletas geram pendências sem inventar', async () => { const r = await gen({ clientId, name: 'Site Mínimo', templateKey: 'clinica', briefing: { segment: 'clinica' }, idempotencyKey: 'chave-ia-0004' }); const d = await wait(r.body.id); expect(d.status).toBe('SUCCEEDED'); const s = await c.http.get(`/v1/sites/${d.siteId}`).set(H(editor)); expect(s.body.doc.pendencies.length).toBeGreaterThan(3); expect(s.body.doc.pages[0].sections.some((x: any) => x.type === 'team' || x.type === 'faq')).toBe(false); });
  it('CT035 limite de consumo', async () => { await c.prisma.organization.updateMany({ where: { slug: 'walletz-agencia' }, data: { aiMonthlyLimit: 1 } }); const r = await gen({ clientId, name: 'Além do limite', templateKey: 'oficina', briefing: {}, idempotencyKey: 'chave-ia-0005' }); expect(r.status).toBe(429); await c.prisma.organization.updateMany({ where: { slug: 'walletz-agencia' }, data: { aiMonthlyLimit: 50 } }); });
  it('provedor não configurado devolve erro claro (sem conteúdo falso)', async () => { c.llm.on = false; const r = await gen({ clientId, name: 'Sem IA', templateKey: 'oficina', briefing: {}, idempotencyKey: 'chave-ia-0006' }); c.llm.on = true; expect(r.status).toBe(503); });
  it('edição por comando: proposta, aplicar gera versão; proposta inválida é descartada', async () => {
    const before = (await c.http.get(`/v1/sites/${siteId}`).set(H(editor))).body; const p = await c.http.post(`/v1/ai/sites/${siteId}/edit`).set(H(editor)).send({ command: 'Troque o fundo por azul-marinho' }); expect(p.status).toBe(201); expect(p.body.changes[0]).toContain('Tema');
    expect((await c.http.get(`/v1/sites/${siteId}`).set(H(editor))).body.hash).toBe(before.hash);
    const ap = await c.http.post(`/v1/ai/sites/${siteId}/edit/${p.body.proposalId}/apply`).set(H(editor)); expect(ap.status).toBe(201);
    const after = (await c.http.get(`/v1/sites/${siteId}`).set(H(editor))).body; expect(after.doc.theme.background).toBe('#0a1f44'); expect(after.doc.pages[0].sections.length).toBe(before.doc.pages[0].sections.length); expect(after.site.status).toBe('READY_FOR_REVIEW');
    c.llm.mode = 'badedit'; const bad = await c.http.post(`/v1/ai/sites/${siteId}/edit`).set(H(editor)).send({ command: 'Troque o botão' }); c.llm.mode = 'ok'; expect(bad.status).toBe(422);
  });
});
