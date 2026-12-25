import { Contact, Page, Section, SiteDoc, contrastRatio } from './schema';

export interface RenderOptions {
  siteId: string;
  /** URL base da API que recebe formulários e eventos (ex.: https://api.exemplo.com/v1). */
  apiBase: string;
  /** Prefixo para links internos absolutos (ex.: /s/meu-site). */
  basePath?: string;
  /** Pré-visualização: noindex, sem rastreio. */
  preview?: boolean;
  /** URL canônica base (https://dominio). Necessária para canonical/sitemap. */
  siteUrl?: string;
  /** Marca a seção selecionada no editor. */
  editor?: boolean;
}

export const esc = (v: unknown): string =>
  String(v ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');

const FONTS = {
  sans: `system-ui,-apple-system,"Segoe UI",Roboto,"Helvetica Neue",Arial,sans-serif`,
  serif: `Georgia,"Times New Roman",Times,serif`,
  display: `"Arial Narrow","Segoe UI",system-ui,sans-serif`,
  'mono-tech': `ui-monospace,SFMono-Regular,Menlo,Consolas,monospace`,
};

const onColor = (bg: string) => (contrastRatio(bg, '#ffffff') >= contrastRatio(bg, '#111111') ? '#ffffff' : '#111111');

function href(h: string | undefined, o: RenderOptions): string {
  const v = h ?? '';
  if (v.startsWith('/') && !v.startsWith('//')) return (o.basePath ?? '') + (v === '/' ? '/' : v);
  return v;
}

const ICONS = {
  wa: '<svg viewBox="0 0 32 32" width="28" height="28" aria-hidden="true" fill="currentColor"><path d="M16 3C9 3 3.4 8.6 3.4 15.5c0 2.3.6 4.4 1.7 6.3L3 29l7.4-2c1.8 1 3.800 1.500 5.800 1.500h.1c6.900 0 12.500-5.600 12.500-12.500S22.900 3 16 3zm0 22.800c-1.800 0-3.600-.5-5.100-1.400l-.4-.2-4.400 1.200 1.200-4.300-.3-.4a10.200 10.200 0 0 1-1.600-5.500C5.400 9.700 10.200 5 16 5s10.600 4.700 10.600 10.500S21.800 25.800 16 25.800zm5.800-7.700c-.3-.2-1.900-.9-2.200-1-.3-.1-.5-.2-.7.200-.2.300-.8 1-1 1.200-.2.200-.4.200-.7.100-1.900-.9-3.100-1.700-4.300-3.800-.3-.6.300-.5.900-1.700.1-.2.100-.4 0-.6l-1-2.300c-.2-.6-.5-.5-.7-.5h-.6c-.2 0-.6.100-.9.400-.3.300-1.100 1.100-1.100 2.600s1.100 3 1.300 3.200c.2.200 2.200 3.400 5.400 4.700 2 .8 2.800.9 3.800.7.600-.1 1.900-.8 2.200-1.500.3-.7.300-1.400.2-1.500-.1-.2-.3-.3-.7-.5z"/></svg>',
};

const SOCIAL_LABEL: Record<string, string> = { instagram: 'Instagram', facebook: 'Facebook', linkedin: 'LinkedIn', tiktok: 'TikTok', youtube: 'YouTube' };

function css(doc: SiteDoc): string {
  const t = doc.theme;
  const onP = onColor(t.primary);
  const heading = FONTS[t.headingStack];
  const dark = contrastRatio(t.background, '#000000') < 3;
  const upper = t.layout === 'oficina';
  return `
:root{--p:${t.primary};--s:${t.secondary};--a:${t.accent};--bg:${t.background};--sf:${t.surface};--tx:${t.text};--mu:${t.muted};--onp:${onP};--r:${t.radius}px;--bd:${dark ? 'rgba(255,255,255,.12)' : 'rgba(0,0,0,.1)'}}
*{box-sizing:border-box}html{scroll-behavior:smooth}body{margin:0;background:var(--bg);color:var(--tx);font-family:${FONTS[t.fontStack]};line-height:1.6;-webkit-font-smoothing:antialiased}
img{max-width:100%;height:auto;display:block}a{color:inherit}
h1,h2,h3{font-family:${heading};line-height:1.15;margin:0 0 .5em;${upper ? 'text-transform:uppercase;letter-spacing:.02em;' : 'letter-spacing:-.01em;'}}
h1{font-size:clamp(2rem,5vw,3.6rem)}h2{font-size:clamp(1.6rem,3.4vw,2.4rem)}h3{font-size:1.2rem}
p{margin:0 0 1em}.wrap{width:100%;max-width:1120px;margin:0 auto;padding:0 20px}section.sec{padding:72px 0}
.sr{position:absolute;left:-9999px}.skip:focus{left:8px;top:8px;background:#fff;color:#000;padding:8px 12px;z-index:100}
.eyebrow{font-size:.8rem;font-weight:700;letter-spacing:.14em;text-transform:uppercase;color:var(--a);margin-bottom:12px}
.btn{display:inline-flex;align-items:center;justify-content:center;min-height:48px;padding:12px 24px;border-radius:var(--r);background:var(--p);color:var(--onp);font-weight:700;text-decoration:none;border:2px solid var(--p);cursor:pointer;font:inherit;font-weight:700}
.btn:hover{filter:brightness(1.08)}.btn.ghost{background:transparent;color:inherit;border-color:currentColor}
.hdr{position:sticky;top:0;z-index:40;background:${dark ? 'rgba(20,22,26,.96)' : 'rgba(255,255,255,.96)'};border-bottom:1px solid var(--bd);backdrop-filter:blur(8px)}
.hdr .in{display:flex;align-items:center;justify-content:space-between;gap:16px;min-height:68px}.hdr.centered .in{flex-direction:column;padding:14px 0;gap:8px}
.logo{display:flex;align-items:center;gap:10px;font-family:${heading};font-weight:800;font-size:1.25rem;text-decoration:none;color:var(--tx)}.logo img{height:40px;width:auto}
nav.main{display:flex;gap:6px;align-items:center;flex-wrap:wrap}nav.main a{padding:10px 12px;text-decoration:none;font-weight:600;font-size:.95rem;border-radius:var(--r);min-height:44px;display:inline-flex;align-items:center}nav.main a:hover{background:var(--sf)}
.burger{display:none;min-width:44px;min-height:44px;background:none;border:1px solid var(--bd);border-radius:var(--r);color:var(--tx);font-size:1.3rem;cursor:pointer}
.hero{position:relative;overflow:hidden}.hero.split .grid{display:grid;grid-template-columns:1.1fr .9fr;gap:48px;align-items:center;padding:80px 0}
.hero.centered{text-align:center;padding:96px 0;background:linear-gradient(160deg,var(--sf),var(--bg))}.hero.centered .acts{justify-content:center}
.hero.fullbleed{color:#fff;padding:140px 0;background:linear-gradient(120deg,var(--s),var(--p))}.hero.fullbleed .eyebrow{color:#fff;opacity:.85}
.hero .sub{font-size:1.15rem;color:var(--mu);max-width:56ch}.hero.centered .sub{margin:0 auto 1.4em}.hero.fullbleed .sub{color:rgba(255,255,255,.88)}
.acts{display:flex;gap:12px;flex-wrap:wrap}.hero .art{aspect-ratio:4/3;border-radius:calc(var(--r)*2);background:linear-gradient(135deg,var(--p),var(--a));position:relative;overflow:hidden}
.hero .art img{width:100%;height:100%;object-fit:cover}.hero .art::after{content:"";position:absolute;inset:0;background:radial-gradient(circle at 80% 20%,rgba(255,255,255,.28),transparent 55%)}
.hero.centered::before{content:"";position:absolute;left:0;right:0;top:0;height:6px;background:repeating-linear-gradient(45deg,var(--p) 0 18px,var(--s) 18px 36px)}
.sec h2.t{margin-bottom:.3em}.intro{color:var(--mu);max-width:62ch;margin-bottom:2em}
.grid3{display:grid;grid-template-columns:repeat(auto-fit,minmax(240px,1fr));gap:20px}
.card{background:var(--sf);border:1px solid var(--bd);border-radius:var(--r);padding:24px}.card p{color:var(--mu);margin:0}.price{font-weight:800;color:var(--p)}
.num{font-family:${heading};font-size:2rem;font-weight:800;color:var(--a);display:block;margin-bottom:6px}
.list .row{display:flex;justify-content:space-between;gap:16px;padding:18px 0;border-bottom:1px solid var(--bd)}.list .row p{color:var(--mu);margin:.2em 0 0}
.menu-cols{columns:2;column-gap:48px}.menu-cols .mi{break-inside:avoid;padding:14px 0;border-bottom:1px dotted var(--bd)}.menu-cols .mi div{display:flex;justify-content:space-between;gap:12px;font-weight:700}.menu-cols .mi p{color:var(--mu);margin:.2em 0 0}
.feat{display:flex;flex-wrap:wrap;gap:16px}.feat .f{flex:1 1 220px;padding:18px 20px;border-left:4px solid var(--a);background:var(--sf);font-weight:600}.feat.boxed .f{border:2px solid var(--p);border-left-width:6px}
.about{display:grid;grid-template-columns:1fr 1fr;gap:48px;align-items:center}.about.stacked{display:block;max-width:760px}.about .art{aspect-ratio:1;border-radius:var(--r);background:linear-gradient(135deg,var(--a),var(--p))}
.hl{list-style:none;padding:0;margin:1em 0 0}.hl li{padding-left:24px;position:relative;margin-bottom:6px}.hl li::before{content:"✓";position:absolute;left:0;color:var(--a);font-weight:800}
.faq details{border-bottom:1px solid var(--bd);padding:16px 0}.faq summary{cursor:pointer;font-weight:700;min-height:44px;display:flex;align-items:center}.faq details p{color:var(--mu);margin:.6em 0 0}
.formbox{background:var(--sf);border:1px solid var(--bd);border-radius:var(--r);padding:28px}.contact.split .wrap{display:grid;grid-template-columns:1fr 1.2fr;gap:48px;align-items:start}
label{display:block;font-weight:600;font-size:.9rem;margin:0 0 6px}input,select,textarea{width:100%;font:inherit;padding:12px 14px;min-height:48px;border-radius:var(--r);border:1px solid var(--bd);background:var(--bg);color:var(--tx)}textarea{min-height:120px}.fld{margin-bottom:16px}
:focus-visible{outline:3px solid var(--a);outline-offset:2px}.msg{margin-top:14px;padding:12px 14px;border-radius:var(--r);font-weight:600}.msg.ok{background:#14532d;color:#fff}.msg.err{background:#7f1d1d;color:#fff}.hp{position:absolute;left:-9999px}
.info p{margin:0 0 .4em}.tbl{width:100%;max-width:520px;border-collapse:collapse}.tbl td{padding:12px 0;border-bottom:1px solid var(--bd)}.tbl td:last-child{text-align:right;font-weight:700}
.cta.band{background:var(--p);color:var(--onp);text-align:center}.cta.band .btn{background:var(--onp);color:var(--p);border-color:var(--onp)}.cta.box .in{background:var(--sf);border:1px solid var(--bd);border-radius:var(--r);padding:48px 24px;text-align:center}
.team .m{text-align:center}.team .ph{width:96px;height:96px;border-radius:50%;margin:0 auto 12px;background:linear-gradient(135deg,var(--p),var(--a));display:flex;align-items:center;justify-content:center;color:var(--onp);font-weight:800;font-size:1.6rem}
footer.ft{background:var(--s);color:${onColor(t.secondary)};padding:40px 0}footer.ft a{color:inherit}.ft .in{display:flex;flex-wrap:wrap;gap:20px;justify-content:space-between;align-items:center}.ft .soc{display:flex;gap:16px;flex-wrap:wrap}.ft .soc a{min-height:44px;display:inline-flex;align-items:center}
.wa{position:fixed;bottom:18px;z-index:50;display:flex;align-items:center;gap:8px;background:#128c4a;color:#fff;border-radius:999px;padding:12px 18px;text-decoration:none;font-weight:700;box-shadow:0 6px 20px rgba(0,0,0,.3);min-height:52px}.wa.right{right:18px}.wa.left{left:18px}
.gal{display:grid;grid-template-columns:repeat(auto-fill,minmax(220px,1fr));gap:12px}.gal img{width:100%;aspect-ratio:4/3;object-fit:cover;border-radius:var(--r)}
@media(min-width:861px){.hide-desktop{display:none!important}}@media(max-width:860px){.hide-m{display:none!important}
.hero.split .grid,.about,.contact.split .wrap{grid-template-columns:1fr;gap:28px}.hero.split .grid{padding:48px 0}section.sec{padding:52px 0}.menu-cols{columns:1}
.burger{display:inline-flex;align-items:center;justify-content:center}nav.main{display:none;position:absolute;top:100%;left:0;right:0;background:var(--bg);border-bottom:1px solid var(--bd);padding:12px 20px;flex-direction:column;align-items:stretch}nav.main.open{display:flex}.hdr{position:sticky}.hdr .in{position:relative}.hdr .hcta{display:none}.wa span{display:none}.wa{padding:14px}.hero.fullbleed{padding:96px 0}}
@media(prefers-reduced-motion:reduce){html{scroll-behavior:auto}}
.sel-outline{outline:2px dashed var(--a);outline-offset:-2px}
`.replace(/\n/g, '');
}

type R = Record<string, any>;
const A: Record<string, string> = { services: 'servicos', about: 'sobre', faq: 'faq', contactForm: 'contato', location: 'local', hours: 'horarios', menu: 'cardapio', gallery: 'galeria', team: 'equipe' };

function cta(c: any, o: RenderOptions, cls = 'btn') {
  if (!c?.label) return '';
  return `<a class="${cls}" href="${esc(href(c.href, o))}" data-track="cta">${esc(c.label)}</a>`;
}

function renderSection(s: Section, doc: SiteDoc, o: RenderOptions): string {
  const p = s.props as R;
  const wrapCls = (s.showOnDesktop ? '' : ' hide-desktop') + (s.showOnMobile ? '' : ' hide-m');
  const anchor = A[s.type] ? ` id="${A[s.type]}"` : '';
  const ed = o.editor ? ` data-sec="${esc(s.id)}"` : '';
  const open = (cls: string, inner: string) => `<section class="sec ${cls}${wrapCls}"${anchor}${ed}>${inner}</section>`;
  const wrap = (inner: string) => `<div class="wrap">${inner}</div>`;
  const head = (title: string, intro?: string) => `<h2 class="t">${esc(title)}</h2>${intro ? `<p class="intro">${esc(intro)}</p>` : ''}`;
  const c = doc.contact;

  switch (s.type) {
    case 'header': {
      const links = (p.links ?? []) as { label: string; href: string }[];
      const home = href('/', o) || '/';
      const logo = doc.brand.logoUrl ? `<img src="${esc(href(doc.brand.logoUrl, o))}" alt="${esc(doc.brand.name)}" width="120" height="40">` : '';
      return `<header class="hdr ${s.variant}${wrapCls}"${ed}><div class="wrap in"><a class="logo" href="${esc(home)}" aria-label="${esc(doc.brand.name)} — página inicial">${logo}<span>${esc(logo ? '' : doc.brand.name)}</span></a><button class="burger" aria-label="Abrir menu" aria-expanded="false" aria-controls="nav">☰</button><nav class="main" id="nav" aria-label="Principal">${links.map((l) => `<a href="${esc(href(l.href.startsWith('#') ? '/' + l.href : l.href, o))}">${esc(l.label)}</a>`).join('')}${p.cta ? cta(p.cta, o).replace('class="btn"', 'class="btn hcta"') : ''}</nav></div></header>`;
    }
    case 'hero': {
      const art = p.imageUrl ? `<div class="art"><img src="${esc(href(p.imageUrl, o))}" alt="${esc(p.imageAlt)}" fetchpriority="high"></div>` : `<div class="art" role="img" aria-label="Ilustração decorativa"></div>`;
      const txt = `${p.eyebrow ? `<div class="eyebrow">${esc(p.eyebrow)}</div>` : ''}<h1>${esc(p.title)}</h1><p class="sub">${esc(p.subtitle)}</p><div class="acts">${cta(p.primaryCta, o)}${p.secondaryCta ? cta(p.secondaryCta, o, 'btn ghost') : ''}</div>`;
      if (s.variant === 'split') return `<section class="hero split${wrapCls}"${ed}><div class="wrap grid"><div>${txt}</div>${art}</div></section>`;
      if (s.variant === 'fullbleed' && p.imageUrl) return `<section class="hero fullbleed${wrapCls}"${ed} style="background-image:linear-gradient(120deg,rgba(0,0,0,.6),rgba(0,0,0,.3)),url('${esc(href(p.imageUrl, o))}');background-size:cover;background-position:center" role="img" aria-label="${esc(p.imageAlt)}"><div class="wrap">${txt}</div></section>`;
      const extra = s.variant === 'centered' && p.imageUrl ? `<img src="${esc(href(p.imageUrl, o))}" alt="${esc(p.imageAlt)}" style="margin:40px auto 0;max-width:880px;width:100%;border-radius:var(--r)" fetchpriority="high">` : '';
      return `<section class="hero ${s.variant}${wrapCls}"${ed}><div class="wrap">${txt}${extra}</div></section>`;
    }
    case 'about': {
      const art = s.variant === 'side' ? (p.imageUrl ? `<img src="${esc(href(p.imageUrl, o))}" alt="${esc(p.imageAlt)}" loading="lazy" style="border-radius:var(--r)">` : `<div class="art" role="img" aria-label="Ilustração decorativa"></div>`) : '';
      const hl = (p.highlights ?? []).length ? `<ul class="hl">${p.highlights.map((h: string) => `<li>${esc(h)}</li>`).join('')}</ul>` : '';
      return open('', wrap(`<div class="about ${s.variant}"><div><h2>${esc(p.title)}</h2>${String(p.text).split(/\n+/).map((t) => `<p>${esc(t)}</p>`).join('')}${hl}</div>${art}</div>`));
    }
    case 'services': case 'features': {
      const items = (p.items ?? []) as R[];
      if (s.type === 'features') return open('', wrap(`${p.title ? head(p.title, p.intro) : ''}<div class="feat ${s.variant === 'boxed' ? 'boxed' : ''}">${items.map((i) => `<div class="f">${esc(i.title)}${i.text ? `<p style="font-weight:400;margin:.3em 0 0">${esc(i.text)}</p>` : ''}</div>`).join('')}</div>`));
      if (s.variant === 'list') return open('list', wrap(`${head(p.title, p.intro)}${items.map((i) => `<div class="row"><div><strong>${esc(i.title)}</strong>${i.text ? `<p>${esc(i.text)}</p>` : ''}</div>${i.price ? `<span class="price">${esc(i.price)}</span>` : ''}</div>`).join('')}`));
      return open('', wrap(`${head(p.title, p.intro)}<div class="grid3">${items.map((i, n) => `<div class="card">${s.variant === 'numbered' ? `<span class="num">${String(n + 1).padStart(2, '0')}</span>` : ''}<h3>${esc(i.title)}</h3>${i.text ? `<p>${esc(i.text)}</p>` : ''}${i.price ? `<p class="price">${esc(i.price)}</p>` : ''}</div>`).join('')}</div>`));
    }
    case 'menu': {
      const items = (p.items ?? []) as R[];
      return open('', wrap(`${head(p.title, p.intro)}<div class="menu-cols">${items.map((i) => `<div class="mi"><div><span>${esc(i.title)}</span>${i.price ? `<span class="price">${esc(i.price)}</span>` : ''}</div>${i.text ? `<p>${esc(i.text)}</p>` : ''}</div>`).join('')}</div>`));
    }
    case 'gallery':
      return open('', wrap(`${head(p.title)}<div class="gal">${(p.images ?? []).map((i: R) => `<img src="${esc(href(i.url, o))}" alt="${esc(i.alt)}" loading="lazy" width="400" height="300">`).join('')}</div>`));
    case 'team':
      return open('team', wrap(`${head(p.title)}<div class="grid3">${(p.members ?? []).map((m: R) => `<div class="card m"><div class="ph" aria-hidden="true">${esc(String(m.name).trim().charAt(0).toUpperCase())}</div><h3>${esc(m.name)}</h3><p>${esc(m.role)}</p></div>`).join('')}</div>`));
    case 'faq':
      return open('faq', wrap(`${head(p.title)}${(p.items ?? []).map((i: R) => `<details><summary>${esc(i.q)}</summary><p>${esc(i.a)}</p></details>`).join('')}`));
    case 'contactForm': {
      const F: Record<string, string> = { name: 'Nome', phone: 'Telefone / WhatsApp', email: 'E-mail', subject: 'Assunto', service: 'Serviço de interesse', message: 'Mensagem' };
      const fid = (f: string) => `${s.id}-${f}`;
      const fields = (p.fields as string[]).map((f) => {
        if (f === 'message') return `<div class="fld"><label for="${fid(f)}">${F[f]}</label><textarea id="${fid(f)}" name="message" maxlength="2000" ${(p.fields as string[]).length <= 2 ? 'required' : ''}></textarea></div>`;
        if (f === 'service') return `<div class="fld"><label for="${fid(f)}">${F[f]}</label><select id="${fid(f)}" name="service"><option value="">Selecione</option>${(p.serviceOptions ?? []).map((x: string) => `<option>${esc(x)}</option>`).join('')}</select></div>`;
        const type = f === 'email' ? 'email' : f === 'phone' ? 'tel' : 'text';
        const req = f === 'name' || (f === 'phone' && !(p.fields as string[]).includes('email')) ? 'required' : '';
        return `<div class="fld"><label for="${fid(f)}">${F[f]}${req ? ' *' : ''}</label><input id="${fid(f)}" name="${f}" type="${type}" ${req} maxlength="200" autocomplete="${f === 'name' ? 'name' : f === 'email' ? 'email' : f === 'phone' ? 'tel' : 'off'}"></div>`;
      }).join('');
      const form = `<form class="formbox" data-form data-ok="${esc(p.successMessage)}" novalidate>${fields}<div class="hp" aria-hidden="true"><label>Não preencha<input name="website" tabindex="-1" autocomplete="off"></label></div><button class="btn" type="submit">${esc(p.submitLabel)}</button><div class="msg" role="status" aria-live="polite" hidden></div></form>`;
      if (s.variant === 'split') return `<section class="sec contact split${wrapCls}" id="contato"${ed}><div class="wrap"><div><h2>${esc(p.title)}</h2><p class="intro">${esc(p.intro)}</p>${contactLines(c)}</div>${form}</div></section>`;
      return open('contact', `<div class="wrap" style="max-width:720px">${head(p.title, p.intro)}${form}</div>`).replace('id="contato"', 'id="contato"');
    }
    case 'location':
      return open('info', wrap(`${head(p.title)}<div class="info">${c.address ? `<p><strong>Endereço:</strong> ${esc(c.address)}</p>` : ''}${p.note ? `<p>${esc(p.note)}</p>` : ''}${c.mapsUrl ? `<p><a class="btn" href="${esc(c.mapsUrl)}" target="_blank" rel="noopener noreferrer" data-track="maps">Abrir no Google Maps</a></p>` : ''}</div>`));
    case 'hours':
      return open('', wrap(`${head(p.title)}<table class="tbl"><tbody>${c.hours.map((h) => `<tr><td>${esc(h.days)}</td><td>${esc(h.time)}</td></tr>`).join('')}</tbody></table>`));
    case 'cta':
      return `<section class="sec cta ${s.variant}${wrapCls}"${ed}><div class="wrap ${s.variant === 'box' ? '' : ''}"><div class="in"><h2>${esc(p.title)}</h2>${p.text ? `<p>${esc(p.text)}</p>` : ''}${cta(p.button, o)}</div></div></section>`;
    case 'footer': {
      const soc = Object.entries(c.social).filter(([, v]) => !!v).map(([k, v]) => `<a href="${esc(v)}" target="_blank" rel="noopener noreferrer" data-track="social">${SOCIAL_LABEL[k]}</a>`).join('');
      return `<footer class="ft ${s.variant}${wrapCls}"${ed}><div class="wrap in"><div><strong>${esc(doc.brand.name)}</strong><p style="margin:.3em 0 0;opacity:.85">${esc(p.text)}</p>${c.phone ? `<p style="margin:.3em 0 0"><a href="tel:${esc(c.phone.replace(/[^\d+]/g, ''))}" data-track="phone">${esc(c.phone)}</a></p>` : ''}${c.email ? `<p style="margin:.2em 0 0"><a href="mailto:${esc(c.email)}" data-track="email">${esc(c.email)}</a></p>` : ''}</div>${soc ? `<div class="soc">${soc}</div>` : ''}<div>${p.showPrivacy ? `<a href="${esc(href('/privacidade', o))}">Política de privacidade</a>` : ''}<p style="margin:.4em 0 0;opacity:.7;font-size:.85rem">© ${new Date().getFullYear()} ${esc(doc.brand.name)}</p></div></div></footer>`;
    }
  }
}

function contactLines(c: Contact): string {
  return `<div class="info">${c.phone ? `<p><strong>Telefone:</strong> <a href="tel:${esc(c.phone.replace(/[^\d+]/g, ''))}" data-track="phone">${esc(c.phone)}</a></p>` : ''}${c.email ? `<p><strong>E-mail:</strong> <a href="mailto:${esc(c.email)}" data-track="email">${esc(c.email)}</a></p>` : ''}${c.address ? `<p><strong>Endereço:</strong> ${esc(c.address)}</p>` : ''}</div>`;
}

const CLIENT_JS = `(function(){var d=document,B=d.body,api=B.dataset.api,sid=B.dataset.site,pv=B.dataset.preview==='1';
function ev(t,x){if(pv||!api)return;try{var b=JSON.stringify({type:t,path:location.pathname,detail:x||null,ref:document.referrer||null});if(navigator.sendBeacon)navigator.sendBeacon(api+'/public/sites/'+sid+'/events',new Blob([b],{type:'application/json'}));}catch(e){}}
ev('page_view');
d.addEventListener('click',function(e){var a=e.target.closest&&e.target.closest('a[data-track]');if(a)ev('click_'+a.dataset.track,a.getAttribute('href'));var w=e.target.closest&&e.target.closest('a.wa');if(w)ev('click_whatsapp');});
var bg=d.querySelector('.burger'),nv=d.getElementById('nav');if(bg&&nv){bg.addEventListener('click',function(){var o=nv.classList.toggle('open');bg.setAttribute('aria-expanded',o);});nv.addEventListener('click',function(e){if(e.target.tagName==='A'){nv.classList.remove('open');bg.setAttribute('aria-expanded','false');}});d.addEventListener('keydown',function(e){if(e.key==='Escape'){nv.classList.remove('open');bg.setAttribute('aria-expanded','false');}});}
var t0=Date.now();d.querySelectorAll('form[data-form]').forEach(function(f){f.addEventListener('submit',function(e){e.preventDefault();var m=f.querySelector('.msg'),btn=f.querySelector('button[type=submit]');function show(c,t){m.hidden=false;m.className='msg '+c;m.textContent=t;}
var fd={};new FormData(f).forEach(function(v,k){fd[k]=v;});
if(!fd.name&&!fd.phone&&!fd.email){show('err','Informe ao menos nome, telefone ou e-mail.');return;}
if(fd.email&&!/^[^@\\s]+@[^@\\s]+\\.[^@\\s]+$/.test(fd.email)){show('err','E-mail inválido.');return;}
if(fd.phone&&fd.phone.replace(/\\D/g,'').length<10){show('err','Telefone inválido. Inclua o DDD.');return;}
if(f.querySelector('[required]')){var miss=false;f.querySelectorAll('[required]').forEach(function(r){if(!r.value.trim())miss=true;});if(miss){show('err','Preencha os campos obrigatórios (*).');return;}}
if(pv){show('err','Formulário desativado na pré-visualização.');return;}
btn.disabled=true;fd._elapsed=Date.now()-t0;fd.page=location.pathname;fd.utm=location.search.slice(1);
fetch(api+'/public/forms/'+sid,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(fd)}).then(function(r){if(!r.ok)throw new Error(r.status);return r.json();}).then(function(){show('ok',f.dataset.ok);f.reset();ev('form_submit');}).catch(function(){show('err','Não foi possível enviar agora. Tente novamente ou fale pelo WhatsApp.');}).finally(function(){btn.disabled=false;});});});
})();`;

export function renderPage(doc: SiteDoc, page: Page, o: RenderOptions): string {
  const title = page.seoTitle || `${page.title} | ${doc.brand.name}`;
  const desc = page.seoDescription || doc.brand.tagline;
  const canon = o.siteUrl && !o.preview ? `${o.siteUrl.replace(/\/$/, '')}${page.slug ? '/' + page.slug + '/' : '/'}` : '';
  const noindex = o.preview || page.noindex;
  const c = doc.contact;
  const wa = c.whatsappEnabled && c.whatsapp ? `<a class="wa ${c.whatsappPosition}" href="https://wa.me/${esc(c.whatsapp)}?text=${encodeURIComponent(c.whatsappMessage)}" target="_blank" rel="noopener noreferrer" aria-label="${esc(c.whatsappLabel)} no WhatsApp">${ICONS.wa}<span>${esc(c.whatsappLabel)}</span></a>` : '';
  const ld = canon ? `<script type="application/ld+json">${JSON.stringify({ '@context': 'https://schema.org', '@type': 'LocalBusiness', name: doc.brand.name, url: canon, ...(c.phone ? { telephone: c.phone } : {}), ...(c.email ? { email: c.email } : {}), ...(c.address ? { address: c.address } : {}) }).replace(/</g, '\\u003c')}</script>` : '';
  const fav = (doc.brand.faviconUrl ? href(doc.brand.faviconUrl, o) : undefined) ?? `data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32"><rect width="32" height="32" rx="7" fill="${doc.theme.primary}"/><text x="16" y="22" font-size="18" text-anchor="middle" fill="#fff" font-family="Arial" font-weight="700">${esc(doc.brand.name.charAt(0).toUpperCase())}</text></svg>`)}`;
  const body = page.sections.filter((s) => !s.hidden).map((s) => renderSection(s, doc, o)).join('');
  return `<!doctype html><html lang="${esc(doc.lang)}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(title)}</title><meta name="description" content="${esc(desc)}">${noindex ? '<meta name="robots" content="noindex,nofollow">' : ''}${canon ? `<link rel="canonical" href="${esc(canon)}">` : ''}<meta property="og:title" content="${esc(title)}"><meta property="og:description" content="${esc(desc)}"><meta property="og:type" content="website">${canon ? `<meta property="og:url" content="${esc(canon)}">` : ''}${doc.brand.shareImageUrl ? `<meta property="og:image" content="${esc(doc.brand.shareImageUrl)}">` : ''}<meta name="theme-color" content="${esc(doc.theme.primary)}"><link rel="icon" href="${fav}">${ld}<style>${css(doc)}</style></head><body data-api="${esc(o.apiBase)}" data-site="${esc(o.siteId)}" data-preview="${o.preview ? 1 : 0}"><a class="sr skip" href="#main">Pular para o conteúdo</a><main id="main">${body}</main>${wa}<script>${CLIENT_JS}</script></body></html>`;
}

export function notFoundPage(doc: SiteDoc, o: RenderOptions): string {
  const p: Page = { id: '404', slug: '404', title: 'Página não encontrada', seoTitle: `Página não encontrada | ${doc.brand.name}`, seoDescription: 'A página procurada não existe.', noindex: true, sections: [{ id: 'nf', type: 'hero', variant: 'centered', hidden: false, showOnDesktop: true, showOnMobile: true, props: { title: 'Página não encontrada', subtitle: 'O endereço acessado não existe ou foi movido.', primaryCta: { label: 'Voltar ao início', href: '/' } } }] };
  return renderPage(doc, p, { ...o, preview: false });
}

/** Gera todos os arquivos estáticos de um site. */
export function buildSite(doc: SiteDoc, o: RenderOptions): Record<string, string> {
  const files: Record<string, string> = {};
  for (const p of doc.pages) files[p.slug ? `${p.slug}/index.html` : 'index.html'] = renderPage(doc, p, o);
  files['404.html'] = notFoundPage(doc, o);
  const base = (o.siteUrl ?? '').replace(/\/$/, '');
  files['robots.txt'] = o.preview ? 'User-agent: *\nDisallow: /\n' : `User-agent: *\nAllow: /\n${base ? `Sitemap: ${base}/sitemap.xml\n` : ''}`;
  if (!o.preview && base) {
    files['sitemap.xml'] = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${doc.pages.filter((p) => !p.noindex).map((p) => `<url><loc>${esc(base + (p.slug ? '/' + p.slug + '/' : '/'))}</loc></url>`).join('')}</urlset>\n`;
  }
  return files;
}

export interface SeoIssue { page: string; level: 'erro' | 'aviso'; message: string }

export function seoCheck(doc: SiteDoc): SeoIssue[] {
  const out: SeoIssue[] = [];
  for (const p of doc.pages) {
    const t = p.seoTitle || '';
    if (!t) out.push({ page: p.title, level: 'erro', message: 'Página sem title SEO.' });
    else if (t.length > 60) out.push({ page: p.title, level: 'aviso', message: 'Title acima de 60 caracteres.' });
    if (!p.seoDescription) out.push({ page: p.title, level: 'erro', message: 'Página sem meta description.' });
    else if (p.seoDescription.length < 50) out.push({ page: p.title, level: 'aviso', message: 'Meta description curta (<50).' });
    if (!p.sections.some((s) => s.type === 'hero' || s.type === 'about' || s.type === 'menu')) out.push({ page: p.title, level: 'aviso', message: 'Página sem título principal (H1).' });
    for (const s of p.sections) {
      const pr = s.props as R;
      for (const [k, v] of Object.entries(pr)) if (k === 'imageUrl' && v && !pr.imageAlt) out.push({ page: p.title, level: 'aviso', message: 'Imagem sem texto alternativo.' });
      if (s.type === 'gallery') for (const i of pr.images ?? []) if (!i.alt) out.push({ page: p.title, level: 'erro', message: 'Imagem da galeria sem texto alternativo.' });
    }
  }
  return out;
}

/** Verifica links internos do documento. */
export function brokenLinks(doc: SiteDoc): string[] {
  const slugs = new Set(doc.pages.map((p) => '/' + p.slug).concat(['/']));
  const anchors = new Set<string>();
  doc.pages.forEach((p) => p.sections.forEach((s) => { if (A[s.type]) anchors.add('#' + A[s.type]); }));
  const bad: string[] = [];
  const check = (h: unknown, where: string) => {
    if (typeof h !== 'string' || !h) return;
    if (h.startsWith('/') && !slugs.has(h.replace(/\/$/, '') || '/')) bad.push(`${where}: ${h}`);
    if (h.startsWith('#') && !anchors.has(h)) bad.push(`${where}: ${h}`);
  };
  for (const p of doc.pages) for (const s of p.sections) {
    const pr = s.props as R;
    (pr.links ?? []).forEach((l: R) => check(l.href, `${p.title}/menu`));
    for (const k of ['cta', 'primaryCta', 'secondaryCta', 'button']) if (pr[k]) check(pr[k].href, `${p.title}/${s.type}`);
  }
  return bad;
}
