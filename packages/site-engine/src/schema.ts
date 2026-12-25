import { z } from 'zod';

export const SECTION_TYPES = [
  'header', 'hero', 'about', 'services', 'menu', 'gallery', 'team', 'faq',
  'contactForm', 'location', 'hours', 'cta', 'footer', 'features',
] as const;
export type SectionType = (typeof SECTION_TYPES)[number];

export const STYLES = [
  'corporativo', 'minimalista', 'premium', 'luxo', 'tecnologico', 'moderno',
  'industrial', 'institucional', 'criativo', 'profissional', 'sofisticado', 'personalizado',
] as const;

const hex = z.string().regex(/^#[0-9a-fA-F]{6}$/, 'Cor deve ser hexadecimal #RRGGBB');
const safeUrl = z.string().max(2048).refine(
  (v) => v === '' || /^(https?:\/\/|\/|#|mailto:|tel:|media:\/\/)/i.test(v),
  'URL inválida (somente http, https, mailto, tel ou caminho relativo)',
);

export const ThemeSchema = z.object({
  primary: hex, secondary: hex, accent: hex, background: hex, surface: hex, text: hex, muted: hex,
  fontStack: z.enum(['sans', 'serif', 'display', 'mono-tech']).default('sans'),
  headingStack: z.enum(['sans', 'serif', 'display', 'mono-tech']).default('sans'),
  radius: z.number().int().min(0).max(32).default(10),
  style: z.enum(STYLES).default('profissional'),
  layout: z.enum(['restaurante', 'clinica', 'oficina', 'consultoria', 'servicos']).default('servicos'),
});
export type Theme = z.infer<typeof ThemeSchema>;

export const ContactSchema = z.object({
  whatsapp: z.string().regex(/^\d{12,13}$/, 'WhatsApp: use DDI+DDD+número, só dígitos (ex.: 5541999999999)').optional(),
  whatsappMessage: z.string().max(300).default('Olá! Vim pelo site e gostaria de mais informações.'),
  whatsappLabel: z.string().max(60).default('Fale conosco'),
  whatsappPosition: z.enum(['right', 'left']).default('right'),
  whatsappEnabled: z.boolean().default(true),
  phone: z.string().max(30).optional(),
  email: z.string().email().optional(),
  address: z.string().max(300).optional(),
  hours: z.array(z.object({ days: z.string().max(60), time: z.string().max(60) })).max(10).default([]),
  mapsUrl: safeUrl.optional(),
  social: z.object({
    instagram: safeUrl.optional(), facebook: safeUrl.optional(), linkedin: safeUrl.optional(),
    tiktok: safeUrl.optional(), youtube: safeUrl.optional(),
  }).default({}),
});
export type Contact = z.infer<typeof ContactSchema>;

const Item = z.object({
  title: z.string().max(120), text: z.string().max(600).default(''),
  price: z.string().max(40).optional(), imageUrl: safeUrl.optional(), icon: z.string().max(4).optional(),
  category: z.string().max(60).optional(),
});
export type Item = z.infer<typeof Item>;

const Cta = z.object({ label: z.string().max(60), href: safeUrl });

export const SECTION_PROPS = {
  header: z.object({ links: z.array(z.object({ label: z.string().max(40), href: safeUrl })).max(8), cta: Cta.optional() }),
  hero: z.object({ eyebrow: z.string().max(80).optional(), title: z.string().max(160), subtitle: z.string().max(400).default(''), imageUrl: safeUrl.optional(), imageAlt: z.string().max(200).default(''), primaryCta: Cta.optional(), secondaryCta: Cta.optional() }),
  about: z.object({ title: z.string().max(120), text: z.string().max(2000), imageUrl: safeUrl.optional(), imageAlt: z.string().max(200).default(''), highlights: z.array(z.string().max(120)).max(6).default([]) }),
  services: z.object({ title: z.string().max(120), intro: z.string().max(400).default(''), items: z.array(Item).max(12) }),
  features: z.object({ title: z.string().max(120), intro: z.string().max(400).default(''), items: z.array(Item).max(8) }),
  menu: z.object({ title: z.string().max(120), intro: z.string().max(400).default(''), items: z.array(Item).max(40) }),
  gallery: z.object({ title: z.string().max(120), images: z.array(z.object({ url: safeUrl, alt: z.string().max(200) })).max(24) }),
  team: z.object({ title: z.string().max(120), members: z.array(z.object({ name: z.string().max(80), role: z.string().max(80), photoUrl: safeUrl.optional() })).max(12) }),
  faq: z.object({ title: z.string().max(120), items: z.array(z.object({ q: z.string().max(200), a: z.string().max(1000) })).max(12) }),
  contactForm: z.object({ title: z.string().max(120), intro: z.string().max(400).default(''), submitLabel: z.string().max(40).default('Enviar mensagem'), fields: z.array(z.enum(['name', 'phone', 'email', 'subject', 'service', 'message'])).min(1), serviceOptions: z.array(z.string().max(80)).max(12).default([]), successMessage: z.string().max(200).default('Recebemos sua mensagem. Entraremos em contato em breve.') }),
  location: z.object({ title: z.string().max(120), note: z.string().max(300).default('') }),
  hours: z.object({ title: z.string().max(120) }),
  cta: z.object({ title: z.string().max(160), text: z.string().max(400).default(''), button: Cta }),
  footer: z.object({ text: z.string().max(300).default(''), showPrivacy: z.boolean().default(true) }),
} as const;

export const VARIANTS: Record<SectionType, string[]> = {
  header: ['bar', 'centered'],
  hero: ['split', 'centered', 'fullbleed'],
  about: ['side', 'stacked'],
  services: ['cards', 'list', 'numbered'],
  features: ['row', 'boxed'],
  menu: ['columns', 'list'],
  gallery: ['grid', 'masonry'],
  team: ['cards'],
  faq: ['accordion'],
  contactForm: ['card', 'split'],
  location: ['info'],
  hours: ['table'],
  cta: ['band', 'box'],
  footer: ['simple', 'columns'],
};

export const SectionSchema = z.object({
  id: z.string().min(1).max(40),
  type: z.enum(SECTION_TYPES),
  variant: z.string().max(30),
  hidden: z.boolean().default(false),
  showOnDesktop: z.boolean().default(true),
  showOnMobile: z.boolean().default(true),
  props: z.record(z.unknown()),
}).superRefine((s, ctx) => {
  if (!VARIANTS[s.type].includes(s.variant)) {
    ctx.addIssue({ code: 'custom', path: ['variant'], message: `Variante '${s.variant}' inválida para ${s.type}` });
  }
  const r = SECTION_PROPS[s.type].safeParse(s.props);
  if (!r.success) {
    for (const i of r.error.issues) ctx.addIssue({ code: 'custom', path: ['props', ...i.path], message: i.message });
  }
});
export type Section = z.infer<typeof SectionSchema>;

export const PageSchema = z.object({
  id: z.string().min(1).max(40),
  slug: z.string().regex(/^(|[a-z0-9]+(-[a-z0-9]+)*)$/, 'Slug inválido'),
  title: z.string().min(1).max(120),
  seoTitle: z.string().max(70).default(''),
  seoDescription: z.string().max(180).default(''),
  noindex: z.boolean().default(false),
  sections: z.array(SectionSchema).max(40),
});
export type Page = z.infer<typeof PageSchema>;

export const SiteDocSchema = z.object({
  schemaVersion: z.literal(1),
  brand: z.object({ name: z.string().min(1).max(80), tagline: z.string().max(160).default(''), logoUrl: safeUrl.optional(), faviconUrl: safeUrl.optional(), shareImageUrl: safeUrl.optional() }),
  lang: z.string().default('pt-BR'),
  theme: ThemeSchema,
  contact: ContactSchema,
  pages: z.array(PageSchema).min(1).max(30),
  pendencies: z.array(z.string().max(300)).default([]),
}).superRefine((d, ctx) => {
  const slugs = new Set<string>(); const ids = new Set<string>();
  d.pages.forEach((p, i) => {
    if (slugs.has(p.slug)) ctx.addIssue({ code: 'custom', path: ['pages', i, 'slug'], message: `Slug duplicado: '${p.slug}'` });
    slugs.add(p.slug);
    if (ids.has(p.id)) ctx.addIssue({ code: 'custom', path: ['pages', i, 'id'], message: 'ID de página duplicado' });
    ids.add(p.id);
    p.sections.forEach((s, j) => {
      if (ids.has(s.id)) ctx.addIssue({ code: 'custom', path: ['pages', i, 'sections', j, 'id'], message: 'ID de seção duplicado' });
      ids.add(s.id);
    });
  });
  if (!slugs.has('')) ctx.addIssue({ code: 'custom', path: ['pages'], message: 'É obrigatório existir a página inicial (slug vazio)' });
});
export type SiteDoc = z.infer<typeof SiteDocSchema>;

export const BriefingSchema = z.object({
  companyName: z.string().min(2).max(80),
  segment: z.enum(['restaurante', 'clinica', 'oficina', 'consultoria', 'servicos']),
  city: z.string().max(80).default(''),
  description: z.string().max(1500).default(''),
  goal: z.enum(['contatos', 'pedidos', 'agendamentos', 'servicos', 'produtos', 'local', 'institucional']).default('contatos'),
  style: z.enum(STYLES).default('profissional'),
  colors: z.object({ primary: hex.optional(), secondary: hex.optional(), accent: hex.optional() }).default({}),
  logoUrl: safeUrl.optional(),
  services: z.array(z.object({ title: z.string().max(120), text: z.string().max(600).default(''), price: z.string().max(40).optional() })).max(40).default([]),
  differentials: z.array(z.string().max(160)).max(8).default([]),
  faq: z.array(z.object({ q: z.string().max(200), a: z.string().max(1000) })).max(12).default([]),
  team: z.array(z.object({ name: z.string().max(80), role: z.string().max(80) })).max(12).default([]),
  about: z.string().max(2000).default(''),
  contact: ContactSchema.partial().default({}),
  features: z.object({ whatsapp: z.boolean().default(true), form: z.boolean().default(true), location: z.boolean().default(true), gallery: z.boolean().default(false), faq: z.boolean().default(true) }).default({}),
  assetsAuthorized: z.boolean().default(false),
});
export type Briefing = z.infer<typeof BriefingSchema>;

/** Valida o documento e devolve erros legíveis. */
export function validateSiteDoc(input: unknown): { ok: true; doc: SiteDoc } | { ok: false; errors: string[] } {
  const r = SiteDocSchema.safeParse(input);
  if (r.success) return { ok: true, doc: r.data };
  return { ok: false, errors: r.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`) };
}

/** Contraste WCAG entre duas cores #RRGGBB. */
export function contrastRatio(a: string, b: string): number {
  const lum = (h: string) => {
    const c = [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255)
      .map((v) => (v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4)));
    return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
  };
  const [l1, l2] = [lum(a), lum(b)].sort((x, y) => y - x);
  return (l1 + 0.05) / (l2 + 0.05);
}
