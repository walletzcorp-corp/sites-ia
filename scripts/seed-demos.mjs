// Cria os 3 sites demonstrativos usando os MESMOS endpoints da plataforma (wizard -> editor -> aprovação -> publicação).
// Uso: node scripts/seed-demos.mjs   (API em API_URL, padrão http://localhost:3020/v1)
// Credenciais de desenvolvimento vêm de apps/api/src/seed.ts (nunca de produção).
import sharp from '../apps/api/node_modules/sharp/lib/index.js';

const API = process.env.API_URL ?? 'http://localhost:3020/v1';
const EMAIL = process.env.DEMO_EMAIL ?? 'admin@walletz.test';
const PASS = process.env.DEMO_PASSWORD ?? 'Walletz#Dev2026!';
const WA = process.env.DEMO_WHATSAPP; // número real autorizado pelo cliente; sem ele o botão fica desativado.
let token = '';

async function call(path, { method = 'GET', body, form } = {}) {
  const r = await fetch(API + path, { method: form || body ? (method === 'GET' ? 'POST' : method) : method, headers: { ...(token ? { Authorization: `Bearer ${token}` } : {}), ...(body ? { 'Content-Type': 'application/json' } : {}) }, body: form ?? (body ? JSON.stringify(body) : undefined) });
  const t = await r.text(); let j; try { j = JSON.parse(t); } catch { j = t; }
  if (!r.ok) throw new Error(`${method} ${path} -> ${r.status} ${JSON.stringify(j)}`);
  return j;
}

// Arte original gerada para as demos (sem fotos de terceiros).
const art = (w, h, c1, c2, shapes) => Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${c1}"/><stop offset="1" stop-color="${c2}"/></linearGradient></defs><rect width="${w}" height="${h}" fill="url(#g)"/>${shapes}</svg>`);
async function upload(clientId, name, svg, alt) {
  const png = await sharp(svg).png().toBuffer();
  const fd = new FormData(); fd.append('file', new Blob([png], { type: 'image/png' }), name); fd.append('clientId', clientId); fd.append('alt', alt);
  const r = await call('/media', { method: 'POST', form: fd }); return r.ref;
}

const common = { assetsAuthorized: true, features: { whatsapp: !!WA, form: true, location: true, gallery: true, faq: true } };
const wa = WA ? { whatsapp: WA.replace(/\D/g, '') } : {};

const DEMOS = [
  {
    client: { legalName: 'Casa Cedro Gastronomia (DEMONSTRAÇÃO) Ltda', tradeName: 'Casa Cedro', segment: 'restaurante', city: 'Curitiba', state: 'PR', email: 'demo-restaurante@example.com', planKey: 'BUSINESS' },
    name: 'Casa Cedro — Restaurante (demonstração)', template: 'restaurante',
    colors: { primary: '#7a2e1d', secondary: '#2a1a12', accent: '#d9a441' },
    hero: { c1: '#3b1d12', c2: '#9a4a2a', alt: 'Ilustração decorativa de brasas e chama em tons quentes', shapes: '<circle cx="1100" cy="180" r="160" fill="#f2c06b" opacity=".25"/><circle cx="1000" cy="520" r="260" fill="#ffffff" opacity=".07"/>' },
    gallery: [['Salão', '#4a2a1a', '#a8683c'], ['Mesa posta', '#2a1a12', '#8a5a3a'], ['Sobremesas', '#5a2e24', '#c98a5a']],
    briefing: { city: 'Curitiba', style: 'premium', description: 'Cozinha de inspiração caseira com ambiente acolhedor. Restaurante fictício criado para demonstração do Walletz Sites AI.', goal: 'agendamentos',
      services: [
        { title: 'Risoto de cogumelos', text: 'Arroz arbóreo, mix de cogumelos e finalização com parmesão.', price: 'R$ 62,00' },
        { title: 'Filé à parmegiana da casa', text: 'Filé empanado gratinado, acompanha arroz e batata sauté.', price: 'R$ 58,00' },
        { title: 'Moqueca de peixe', text: 'Peixe branco em molho de leite de coco e dendê, com arroz e pirão.', price: 'R$ 74,00' },
        { title: 'Salada da horta', text: 'Folhas frescas, tomate-cereja, queijo minas e molho de ervas.', price: 'R$ 36,00' },
        { title: 'Costela de cocção lenta', text: 'Cozida por horas, servida com mandioca e vinagrete.', price: 'R$ 79,00' },
        { title: 'Pudim de leite', text: 'Receita tradicional com calda de caramelo.', price: 'R$ 18,00' },
        { title: 'Mousse de chocolate', text: 'Chocolate meio amargo com raspas.', price: 'R$ 19,00' },
        { title: 'Suco da fruta', text: 'Sabores variam conforme a estação.', price: 'R$ 12,00' }],
      differentials: ['Ambiente familiar e acolhedor', 'Cardápio sazonal', 'Reservas pelo site'],
      about: 'A Casa Cedro é uma marca fictícia criada para demonstrar o resultado do Walletz Sites AI. Aqui apresentamos como um restaurante pode mostrar cardápio, horários, localização e receber pedidos de reserva em um site próprio.',
      faq: [{ q: 'Preciso reservar mesa?', a: 'Recomendamos reservar para grupos maiores. Use o formulário ou o WhatsApp.' }, { q: 'Há opções vegetarianas?', a: 'Sim, consulte o cardápio ou pergunte à nossa equipe.' }],
      contact: { ...wa, phone: '(41) 3000-0000', email: 'demo-restaurante@example.com', address: 'Rua Demonstrativa, 123 — Curitiba/PR (endereço fictício)', hours: [{ days: 'Ter a Sex', time: '11h30 às 15h e 18h às 22h30' }, { days: 'Sáb e Dom', time: '11h30 às 23h' }, { days: 'Segunda', time: 'Fechado' }], social: { instagram: 'https://instagram.com/' } } },
  },
  {
    client: { legalName: 'Clínica Aurora Saúde (DEMONSTRAÇÃO) Ltda', tradeName: 'Clínica Aurora', segment: 'clinica', city: 'Curitiba', state: 'PR', email: 'demo-clinica@example.com', planKey: 'BUSINESS' },
    name: 'Clínica Aurora — Saúde (demonstração)', template: 'clinica',
    colors: { primary: '#0f3d6e', secondary: '#0a2a4d', accent: '#1f8a8f' },
    hero: { c1: '#0f3d6e', c2: '#1f8a8f', alt: 'Ilustração decorativa em tons de azul e verde-água', shapes: '<rect x="520" y="180" width="160" height="440" rx="30" fill="#fff" opacity=".18"/><rect x="380" y="320" width="440" height="160" rx="30" fill="#fff" opacity=".18"/>' },
    gallery: [],
    briefing: { city: 'Curitiba', style: 'profissional', description: 'Clínica fictícia criada para demonstração do Walletz Sites AI. Atendimento administrativo organizado e agendamento facilitado.', goal: 'agendamentos',
      services: [{ title: 'Clínica geral', text: 'Consultas de acompanhamento e avaliação inicial.' }, { title: 'Cardiologia', text: 'Consultas e acompanhamento cardiológico.' }, { title: 'Dermatologia', text: 'Avaliação e acompanhamento da saúde da pele.' }, { title: 'Pediatria', text: 'Atendimento infantil e orientação às famílias.' }, { title: 'Nutrição', text: 'Acompanhamento nutricional individualizado.' }, { title: 'Psicologia', text: 'Atendimento psicológico com horário agendado.' }],
      differentials: ['Agendamento pelo site e WhatsApp', 'Recepção organizada e pontual', 'Ambiente acessível'],
      about: 'A Clínica Aurora é uma marca fictícia usada para demonstrar o Walletz Sites AI. Este site mostra como uma clínica pode apresentar suas especialidades, responder dúvidas comuns e receber solicitações de agendamento. As informações são ilustrativas e não representam um serviço de saúde real.',
      faq: [{ q: 'Como solicito um agendamento?', a: 'Preencha o formulário desta página escolhendo a especialidade desejada. A recepção retorna o contato.' }, { q: 'Quais documentos levar à primeira consulta?', a: 'Documento com foto e, se houver, exames anteriores.' }, { q: 'Aceitam convênios?', a: 'Esta é uma clínica de demonstração; a informação seria preenchida pelo cliente real.' }],
      contact: { ...wa, phone: '(41) 3000-0001', email: 'demo-clinica@example.com', address: 'Av. Demonstrativa, 456 — Curitiba/PR (endereço fictício)', hours: [{ days: 'Seg a Sex', time: '7h30 às 19h' }, { days: 'Sábado', time: '8h às 12h' }], social: { instagram: 'https://instagram.com/', facebook: 'https://facebook.com/' } } },
  },
  {
    client: { legalName: 'Oficina Rota 116 (DEMONSTRAÇÃO) Ltda', tradeName: 'Oficina Rota 116', segment: 'oficina', city: 'Curitiba', state: 'PR', email: 'demo-oficina@example.com', planKey: 'START' },
    name: 'Oficina Rota 116 — Mecânica (demonstração)', template: 'oficina',
    colors: { primary: '#f5a300', secondary: '#d7261e', accent: '#f5a300' },
    hero: { c1: '#1b1e24', c2: '#3a3f4a', alt: 'Ilustração decorativa de engrenagens em cinza', shapes: '<circle cx="1000" cy="300" r="190" fill="none" stroke="#f5a300" stroke-width="26" opacity=".35" stroke-dasharray="40 24"/><circle cx="1000" cy="300" r="70" fill="#f5a300" opacity=".3"/>' },
    gallery: [['Elevador e box de serviço', '#1f2328', '#4a505c'], ['Bancada de diagnóstico', '#14161a', '#3a3f4a'], ['Área de atendimento', '#262b33', '#5a6170'], ['Ferramental', '#1b1e24', '#454b57']],
    briefing: { city: 'Curitiba', style: 'industrial', description: 'Oficina fictícia criada para demonstração do Walletz Sites AI. Serviços mecânicos com orçamento solicitado pelo site.', goal: 'contatos',
      services: [{ title: 'Revisão preventiva', text: 'Checklist de itens de segurança e desgaste.' }, { title: 'Troca de óleo e filtros', text: 'Serviço rápido com produtos adequados ao veículo.' }, { title: 'Freios e suspensão', text: 'Inspeção, troca de pastilhas, discos e componentes.' }, { title: 'Diagnóstico eletrônico', text: 'Leitura de falhas e avaliação de sensores.' }, { title: 'Alinhamento e balanceamento', text: 'Ajuste de geometria para desgaste uniforme dos pneus.' }, { title: 'Ar-condicionado', text: 'Higienização e verificação do sistema.' }],
      differentials: ['Orçamento solicitado pelo site', 'Explicação clara de cada serviço', 'Acompanhamento por WhatsApp'],
      about: 'A Oficina Rota 116 é uma marca fictícia usada para demonstrar o Walletz Sites AI: serviços organizados, galeria da estrutura e um formulário de orçamento que chega direto à equipe.',
      faq: [], contact: { ...wa, phone: '(41) 3000-0002', email: 'demo-oficina@example.com', address: 'Rua das Oficinas Demonstrativas, 116 — Curitiba/PR (endereço fictício)', hours: [{ days: 'Seg a Sex', time: '8h às 18h' }, { days: 'Sábado', time: '8h às 12h' }], social: { instagram: 'https://instagram.com/' } } },
  },
];

token = (await call('/auth/login', { method: 'POST', body: { email: EMAIL, password: PASS } })).token;
const out = [];
for (const d of DEMOS) {
  const cl = await call('/clients', { method: 'POST', body: d.client });
  const heroRef = await upload(cl.id, `hero-${d.template}.png`, art(1400, 900, d.hero.c1, d.hero.c2, d.hero.shapes), d.hero.alt);
  const gal = [];
  for (const [label, c1, c2] of d.gallery) gal.push({ url: await upload(cl.id, `galeria-${label}.png`, art(1000, 750, c1, c2, `<rect x="80" y="${200 + gal.length * 10}" width="840" height="30" rx="15" fill="#fff" opacity=".15"/><circle cx="780" cy="220" r="90" fill="#fff" opacity=".1"/>`), `Ilustração decorativa: ${label}`), alt: `Ilustração decorativa: ${label}` });
  const site = await call('/sites', { method: 'POST', body: { clientId: cl.id, name: d.name, mode: 'briefing', templateKey: d.template, briefing: { ...common, segment: d.template, colors: d.colors, ...d.briefing, features: { ...common.features, gallery: gal.length > 0 } } } });
  // Edição pelo mesmo fluxo do editor: imagem do banner e galeria.
  const g = await call(`/sites/${site.id}`);
  const doc = g.doc; const home = doc.pages[0];
  const hero = home.sections.find((s) => s.type === 'hero'); hero.props.imageUrl = heroRef; hero.props.imageAlt = d.hero.alt;
  if (gal.length) { const at = home.sections.findIndex((s) => s.type === 'contactForm'); home.sections.splice(at, 0, { id: `gal_${d.template}`, type: 'gallery', variant: 'grid', hidden: false, showOnDesktop: true, showOnMobile: true, props: { title: 'Galeria', images: gal } }); home.sections.find((s) => s.type === 'header').props.links.splice(2, 0, { label: 'Galeria', href: '#galeria' }); }
  doc.brand.tagline = d.briefing.description.slice(0, 160);
  await call(`/sites/${site.id}/doc`, { method: 'PUT', body: { doc, baseHash: g.hash, note: 'Imagens e galeria' } });
  const chk = await call(`/sites/${site.id}/checks`);
  await call(`/sites/${site.id}/approvals/internal`, { method: 'POST' });
  const pub = await call(`/sites/${site.id}/publish`, { method: 'POST' });
  out.push({ site: d.name, url: pub.url, status: pub.status, http: pub.verifiedStatus, pendencias: site.pendencies, checks: chk });
  console.log(JSON.stringify(out[out.length - 1], null, 1));
}
