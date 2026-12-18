import { Briefing, BriefingSchema, Contact, ContactSchema, Page, Section, SiteDoc, SiteDocSchema, Theme } from './schema';

export const TEMPLATE_KEYS = ['restaurante', 'clinica', 'oficina', 'consultoria', 'servicos'] as const;
export type TemplateKey = (typeof TEMPLATE_KEYS)[number];

export interface TemplateInfo { key: TemplateKey; name: string; description: string; segment: string; theme: Theme }

const THEMES: Record<TemplateKey, Theme> = {
  restaurante: { primary: '#8c2f1b', secondary: '#2b1d14', accent: '#d9a441', background: '#fbf5ea', surface: '#fff9ee', text: '#2b1d14', muted: '#6b5a4c', fontStack: 'sans', headingStack: 'serif', radius: 4, style: 'premium', layout: 'restaurante' },
  clinica: { primary: '#0f3d6e', secondary: '#0a2a4d', accent: '#1f8a8f', background: '#ffffff', surface: '#f1f6fb', text: '#14263a', muted: '#4a5d72', fontStack: 'sans', headingStack: 'sans', radius: 14, style: 'profissional', layout: 'clinica' },
  oficina: { primary: '#f5a300', secondary: '#d7261e', accent: '#f5a300', background: '#14161a', surface: '#1f2328', text: '#f3f4f6', muted: '#a7adb7', fontStack: 'sans', headingStack: 'display', radius: 2, style: 'industrial', layout: 'oficina' },
  consultoria: { primary: '#1b2a41', secondary: '#0f1a2b', accent: '#b8893a', background: '#f7f6f2', surface: '#ffffff', text: '#1b2a41', muted: '#56606f', fontStack: 'sans', headingStack: 'serif', radius: 0, style: 'corporativo', layout: 'consultoria' },
  servicos: { primary: '#2563eb', secondary: '#0f172a', accent: '#f97316', background: '#ffffff', surface: '#f8fafc', text: '#0f172a', muted: '#475569', fontStack: 'sans', headingStack: 'sans', radius: 10, style: 'moderno', layout: 'servicos' },
};

export const TEMPLATES: TemplateInfo[] = [
  { key: 'restaurante', name: 'Restaurante', segment: 'Gastronomia', description: 'Hero em tela cheia, cardápio em colunas por categoria, reserva via WhatsApp.', theme: THEMES.restaurante },
  { key: 'clinica', name: 'Clínica', segment: 'Saúde', description: 'Layout limpo e confiável, especialidades numeradas, equipe, FAQ e solicitação de agendamento.', theme: THEMES.clinica },
  { key: 'oficina', name: 'Oficina mecânica', segment: 'Automotivo', description: 'Tema escuro industrial, serviços em lista, diferenciais em blocos e orçamento rápido.', theme: THEMES.oficina },
  { key: 'consultoria', name: 'Consultoria empresarial', segment: 'Negócios', description: 'Estilo editorial sóbrio, tipografia serifada e foco em autoridade e contato.', theme: THEMES.consultoria },
  { key: 'servicos', name: 'Prestador de serviços', segment: 'Serviços', description: 'Layout direto e moderno, cartões de serviços e chamada para ação clara.', theme: THEMES.servicos },
];

let counter = 0;
const nid = (p: string) => `${p}_${(++counter).toString(36)}${Math.random().toString(36).slice(2, 6)}`;
export const newId = nid;

function sec(type: Section['type'], variant: string, props: Record<string, unknown>): Section {
  return { id: nid(type), type, variant, hidden: false, showOnDesktop: true, showOnMobile: true, props };
}

function digitsToWa(n?: string) { return n; }

const TAGLINES: Record<TemplateKey, (b: Briefing) => { title: string; sub: string; eyebrow: string }> = {
  restaurante: (b) => ({ eyebrow: b.city ? `Gastronomia em ${b.city}` : 'Gastronomia', title: b.companyName, sub: b.description || 'Conheça nosso cardápio e reserve sua mesa.' }),
  clinica: (b) => ({ eyebrow: b.city ? `Saúde em ${b.city}` : 'Saúde e bem-estar', title: `${b.companyName}: atendimento com atenção e cuidado`, sub: b.description || 'Conheça nossas especialidades e solicite seu agendamento.' }),
  oficina: (b) => ({ eyebrow: b.city ? `Oficina em ${b.city}` : 'Oficina mecânica', title: `${b.companyName}: seu carro em boas mãos`, sub: b.description || 'Solicite um orçamento e conheça nossos serviços.' }),
  consultoria: (b) => ({ eyebrow: b.city ? `Consultoria em ${b.city}` : 'Consultoria empresarial', title: `${b.companyName}`, sub: b.description || 'Apoio estratégico para decisões e resultados do seu negócio.' }),
  servicos: (b) => ({ eyebrow: b.city ? `Atendimento em ${b.city}` : 'Serviços profissionais', title: `${b.companyName}: soluções sob medida`, sub: b.description || 'Fale conosco e solicite seu orçamento.' }),
};

export interface GenerateResult { doc: SiteDoc; pendencies: string[] }

/**
 * Gera um SiteDoc estruturado a partir do briefing. Nunca inventa fatos:
 * itens não informados são omitidos e registrados como pendência.
 */
export function generateSiteDoc(briefingInput: unknown, templateKey?: TemplateKey): GenerateResult {
  const b = BriefingSchema.parse(briefingInput);
  const key: TemplateKey = templateKey ?? b.segment;
  const pend: string[] = [];
  const theme: Theme = { ...THEMES[key], style: b.style === 'profissional' ? THEMES[key].style : b.style };
  if (b.colors.primary) theme.primary = b.colors.primary;
  if (b.colors.secondary) theme.secondary = b.colors.secondary;
  if (b.colors.accent) theme.accent = b.colors.accent;

  const contact: Contact = ContactSchema.parse({ ...b.contact, whatsappEnabled: b.features.whatsapp && !!b.contact.whatsapp });
  if (b.features.whatsapp && !b.contact.whatsapp) pend.push('Informar o número real de WhatsApp (botão flutuante desativado até lá).');
  if (!b.contact.phone && !b.contact.email) pend.push('Informar telefone ou e-mail de contato.');
  if (!b.logoUrl) pend.push('Enviar a logomarca do cliente (usando o nome como marca textual).');
  if (!b.assetsAuthorized) pend.push('Confirmar a autorização de uso dos materiais e imagens.');

  const t = TAGLINES[key](b);
  const wa = contact.whatsappEnabled && contact.whatsapp ? `https://wa.me/${contact.whatsapp}` : '';
  const ctaHref = wa || '#contato';
  const ctaLabel = { restaurante: 'Reservar mesa', clinica: 'Solicitar agendamento', oficina: 'Pedir orçamento', consultoria: 'Agendar conversa', servicos: 'Solicitar orçamento' }[key];

  const links: { label: string; href: string }[] = [];
  const home: Section[] = [];
  const heroVariant = { restaurante: 'fullbleed', clinica: 'split', oficina: 'centered', consultoria: 'centered', servicos: 'split' }[key];
  home.push(sec('hero', heroVariant, { eyebrow: t.eyebrow, title: t.title, subtitle: t.sub, imageUrl: undefined, imageAlt: '', primaryCta: { label: ctaLabel, href: ctaHref }, secondaryCta: b.services.length ? { label: key === 'restaurante' ? 'Ver cardápio' : 'Ver serviços', href: key === 'restaurante' ? '/cardapio' : '#servicos' } : undefined }));

  if (b.differentials.length) {
    home.push(sec('features', key === 'oficina' ? 'boxed' : 'row', { title: 'Por que nos escolher', intro: '', items: b.differentials.map((d) => ({ title: d, text: '' })) }));
  } else pend.push('Informar diferenciais reais do negócio (seção omitida).');

  const extraPages: Page[] = [];
  if (b.services.length) {
    const items = b.services.map((s) => ({ title: s.title, text: s.text, price: s.price }));
    if (key === 'restaurante') {
      home.push(sec('menu', 'columns', { title: 'Destaques do cardápio', intro: '', items: items.slice(0, 6) }));
      extraPages.push({ id: nid('page'), slug: 'cardapio', title: 'Cardápio', seoTitle: `Cardápio | ${b.companyName}`, seoDescription: `Cardápio de ${b.companyName}${b.city ? ' em ' + b.city : ''}.`, noindex: false, sections: [sec('menu', 'columns', { title: 'Cardápio', intro: '', items }), sec('cta', 'band', { title: 'Reserve sua mesa', text: '', button: { label: ctaLabel, href: ctaHref } })] });
      links.push({ label: 'Cardápio', href: '/cardapio' });
    } else {
      const variant = key === 'clinica' ? 'numbered' : key === 'oficina' ? 'list' : key === 'consultoria' ? 'numbered' : 'cards';
      home.push(sec('services', variant, { title: key === 'clinica' ? 'Especialidades' : 'Serviços', intro: '', items }));
      links.push({ label: key === 'clinica' ? 'Especialidades' : 'Serviços', href: '#servicos' });
    }
  } else pend.push('Informar serviços/produtos reais (seção omitida).');

  const aboutText = b.about || b.description;
  if (aboutText) {
    home.push(sec('about', key === 'consultoria' ? 'stacked' : 'side', { title: `Sobre ${b.companyName}`, text: aboutText, imageAlt: '', highlights: [] }));
    links.push({ label: 'Sobre', href: '#sobre' });
  } else pend.push('Informar o texto institucional "Sobre" (seção omitida).');

  if (b.team.length && (key === 'clinica' || key === 'consultoria')) {
    home.push(sec('team', 'cards', { title: 'Equipe', members: b.team }));
  } else if (key === 'clinica') pend.push('Informar equipe com nomes e funções reais (seção omitida). Não inventamos credenciais.');

  if (b.features.faq && b.faq.length) {
    home.push(sec('faq', 'accordion', { title: 'Perguntas frequentes', items: b.faq }));
    links.push({ label: 'Dúvidas', href: '#faq' });
  }

  if (b.features.form) {
    const fields = key === 'clinica' ? ['name', 'phone', 'email', 'service', 'message'] : key === 'oficina' ? ['name', 'phone', 'service', 'message'] : ['name', 'phone', 'email', 'message'];
    home.push(sec('contactForm', key === 'clinica' || key === 'oficina' ? 'split' : 'card', {
      title: { restaurante: 'Reservas e contato', clinica: 'Solicite seu agendamento', oficina: 'Solicite um orçamento', consultoria: 'Fale com nossos consultores', servicos: 'Peça seu orçamento' }[key],
      intro: 'Preencha o formulário e retornaremos o contato.',
      submitLabel: key === 'oficina' ? 'Solicitar orçamento' : key === 'clinica' ? 'Solicitar agendamento' : 'Enviar mensagem',
      fields: b.contact.email || b.contact.phone || true ? fields : ['name', 'message'],
      serviceOptions: key === 'clinica' || key === 'oficina' ? b.services.map((s) => s.title).slice(0, 12) : [],
      successMessage: 'Recebemos sua mensagem. Entraremos em contato em breve.',
    }));
    links.push({ label: 'Contato', href: '#contato' });
  }
  if (b.features.location && contact.address) {
    home.push(sec('location', 'info', { title: 'Onde estamos', note: '' }));
  } else if (b.features.location) pend.push('Informar o endereço real (seção de localização omitida).');
  if (contact.hours.length) home.push(sec('hours', 'table', { title: 'Horário de funcionamento' }));
  else pend.push('Informar horários de funcionamento reais.');

  const header = sec('header', key === 'consultoria' ? 'centered' : 'bar', { links: links.slice(0, 6), cta: { label: ctaLabel, href: ctaHref } });
  const footer = sec('footer', key === 'consultoria' || key === 'clinica' ? 'columns' : 'simple', { text: b.city ? `${b.companyName} · ${b.city}` : b.companyName, showPrivacy: true });
  const withChrome = (s: Section[]) => [{ ...header, id: nid('header') }, ...s, { ...footer, id: nid('footer') }];

  const privacy: Page = {
    id: nid('page'), slug: 'privacidade', title: 'Política de privacidade', seoTitle: `Privacidade | ${b.companyName}`, seoDescription: 'Como tratamos os dados enviados por este site.', noindex: false,
    sections: withChrome([sec('about', 'stacked', { title: 'Política de privacidade', text: `Os dados enviados pelos formulários deste site (nome, telefone, e-mail e mensagem) são usados exclusivamente por ${b.companyName} para responder à sua solicitação. Não vendemos nem compartilhamos esses dados com terceiros para fins de publicidade. Para solicitar acesso, correção ou exclusão, entre em contato pelos canais informados neste site. Este texto é um modelo e deve ser revisado pelo responsável jurídico do cliente antes da publicação.`, imageAlt: '', highlights: [] })]),
  };
  pend.push('Revisar juridicamente a política de privacidade (texto modelo).');

  const doc: SiteDoc = {
    schemaVersion: 1,
    brand: { name: b.companyName, tagline: b.description.slice(0, 160), logoUrl: b.logoUrl },
    lang: 'pt-BR',
    theme,
    contact,
    pages: [
      { id: nid('page'), slug: '', title: 'Início', seoTitle: `${b.companyName}${b.city ? ' | ' + b.city : ''}`.slice(0, 70), seoDescription: (b.description || `${b.companyName}${b.city ? ' em ' + b.city : ''}`).slice(0, 180), noindex: false, sections: withChrome(home) },
      ...extraPages.map((p) => ({ ...p, sections: withChrome(p.sections) })),
      privacy,
    ],
    pendencies: pend,
  };
  return { doc: SiteDocSchema.parse(doc), pendencies: pend };
}
void digitsToWa;
