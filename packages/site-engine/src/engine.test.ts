import { buildSite, brokenLinks, generateSiteDoc, seoCheck, TEMPLATE_KEYS, validateSiteDoc, BriefingSchema } from './index';

const base = { companyName: 'Casa Demo', segment: 'restaurante', city: 'Curitiba', description: 'Cozinha demonstrativa.',
  services: [{ title: 'Prato A', text: 'Descrição', price: 'R$ 10,00' }], differentials: ['Ambiente familiar'],
  about: 'Texto sobre.', contact: { whatsapp: '5541999999999', phone: '(41) 3000-0000', address: 'Rua Demo, 1', hours: [{ days: 'Seg-Sex', time: '10h–22h' }] } };

describe('site-engine', () => {
  it.each(TEMPLATE_KEYS)('gera documento válido e build para %s', (k) => {
    const { doc } = generateSiteDoc({ ...base, segment: k }, k);
    expect(validateSiteDoc(doc).ok).toBe(true);
    const files = buildSite(doc, { siteId: 's1', apiBase: 'http://x/api' });
    expect(files['index.html']).toContain('<h1>');
    expect(files['404.html']).toBeDefined();
    expect(brokenLinks(doc)).toEqual([]);
  });
  it('não inventa dados: sem serviços/diferenciais gera pendências e omite seções', () => {
    const { doc, pendencies } = generateSiteDoc({ companyName: 'Vazia', segment: 'clinica' });
    expect(pendencies.length).toBeGreaterThan(3);
    expect(doc.pages[0].sections.some((s) => s.type === 'services' || s.type === 'team' || s.type === 'faq')).toBe(false);
    expect(doc.contact.whatsappEnabled).toBe(false);
  });
  it('escapa HTML malicioso', () => {
    const { doc } = generateSiteDoc({ ...base, companyName: '<script>alert(1)</script>' });
    const html = buildSite(doc, { siteId: 's', apiBase: '' })['index.html'];
    expect(html).not.toContain('<script>alert(1)</script>');
  });
  it('rejeita URL javascript:', () => {
    const { doc } = generateSiteDoc(base);
    (doc.pages[0].sections[0].props as any).links = [{ label: 'x', href: 'javascript:alert(1)' }];
    expect(validateSiteDoc(doc).ok).toBe(false);
  });
  it('preview bloqueia indexação, publicação permite', () => {
    const { doc } = generateSiteDoc(base);
    const pv = buildSite(doc, { siteId: 's', apiBase: '', preview: true });
    expect(pv['index.html']).toContain('noindex'); expect(pv['robots.txt']).toContain('Disallow: /');
    const pub = buildSite(doc, { siteId: 's', apiBase: '', siteUrl: 'https://a.com' });
    expect(pub['sitemap.xml']).toContain('https://a.com/'); expect(pub['index.html']).toContain('rel="canonical"');
  });
  it('layouts são visualmente distintos entre segmentos', () => {
    const set = new Set(TEMPLATE_KEYS.map((k) => { const { doc } = generateSiteDoc({ ...base, segment: k }, k); return doc.pages[0].sections.map((s) => s.type + ':' + s.variant).join('|') + doc.theme.primary; }));
    expect(set.size).toBe(5);
  });
  it('seoCheck detecta página sem description', () => {
    const { doc } = generateSiteDoc(base); doc.pages[0].seoDescription = '';
    expect(seoCheck(doc).some((i) => i.level === 'erro')).toBe(true);
  });
  it('briefing exige nome', () => { expect(BriefingSchema.safeParse({ segment: 'clinica' }).success).toBe(false); });
});
