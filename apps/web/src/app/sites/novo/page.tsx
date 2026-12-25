'use client';
import { Suspense, useEffect, useRef, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { useQuery } from '@tanstack/react-query';
import { Sparkles, ClipboardList, LayoutTemplate, Loader2, CheckCircle2, AlertTriangle, Circle } from 'lucide-react';
import { api, errMsg } from '@/lib/api';
import { Shell, Spinner, useToast } from '@/components/ui';

const SEGMENTS = [['restaurante', 'Restaurante'], ['clinica', 'Clínica'], ['oficina', 'Oficina mecânica'], ['consultoria', 'Consultoria empresarial'], ['servicos', 'Prestador de serviços']];
const STYLES = ['corporativo', 'minimalista', 'premium', 'luxo', 'tecnologico', 'moderno', 'industrial', 'institucional', 'criativo', 'profissional', 'sofisticado'];
const GOALS = [['contatos', 'Gerar contatos'], ['pedidos', 'Receber pedidos'], ['agendamentos', 'Agendar reuniões'], ['servicos', 'Apresentar serviços'], ['produtos', 'Divulgar produtos'], ['local', 'Atrair clientes locais'], ['institucional', 'Presença institucional']];
const STEP_NAMES = ['Empresa', 'Objetivo', 'Identidade', 'Conteúdo', 'Funcionalidades', 'Revisão'];

type B = any;
const emptyB = (): B => ({ segment: 'servicos', city: '', description: '', goal: 'contatos', style: 'profissional', colors: {}, services: [], differentials: [], faq: [], team: [], about: '', contact: { hours: [], social: {} }, features: { whatsapp: true, form: true, location: true, gallery: false, faq: true }, assetsAuthorized: false });

function Wizard() {
  const sp = useSearchParams(); const router = useRouter(); const toast = useToast();
  const clients = useQuery({ queryKey: ['clients', '', ''], queryFn: () => api<any[]>('/clients') });
  const ai = useQuery({ queryKey: ['ai-status'], queryFn: () => api<{ configured: boolean; provider: string }>('/ai/status') });
  const [path, setPath] = useState<'ia' | 'briefing' | 'template' | null>(sp.get('template') ? 'template' : null);
  const [clientId, setClientId] = useState(''); const [name, setName] = useState(''); const [step, setStep] = useState(0);
  const [b, setB] = useState<B>({ ...emptyB(), segment: sp.get('template') ?? 'servicos' }); const [nl, setNl] = useState(''); const [useAi, setUseAi] = useState(true);
  const [busy, setBusy] = useState(false); const [gen, setGen] = useState<any>(null); const idem = useRef(`gen-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`);
  const client = clients.data?.find((c) => c.id === clientId);

  // rascunho persistido
  useEffect(() => { const d = localStorage.getItem('ws_wizard'); if (d) try { const j = JSON.parse(d); setB(j.b ?? emptyB()); setName(j.name ?? ''); setClientId(j.clientId ?? ''); } catch { /* rascunho inválido */ } }, []);
  useEffect(() => { localStorage.setItem('ws_wizard', JSON.stringify({ b, name, clientId })); }, [b, name, clientId]);
  useEffect(() => { if (client && !b.city && client.city) setB((s: B) => ({ ...s, city: client.city })); if (client && !name) setName(client.tradeName ?? client.legalName); }, [client]); // eslint-disable-line

  const upd = (k: string, v: any) => setB((s: B) => ({ ...s, [k]: v }));
  const updC = (k: string, v: any) => setB((s: B) => ({ ...s, contact: { ...s.contact, [k]: v } }));
  const clean = (o: any): any => Array.isArray(o) ? o.map(clean).filter((x) => x !== undefined) : o && typeof o === 'object' ? Object.fromEntries(Object.entries(o).map(([k, v]) => [k, clean(v)]).filter(([, v]) => v !== '' && v !== undefined && !(typeof v === 'object' && v && !Array.isArray(v) && !Object.keys(v).length))) : o;
  const payload = () => { const c = clean({ ...b, contact: { ...b.contact, whatsapp: b.contact.whatsapp?.replace(/\D/g, '') } }); if (!c.contact) c.contact = {}; return c; };

  async function interpret() {
    setBusy(true); try { const r = await api('/ai/interpret', { body: { text: nl } }); setB((s: B) => ({ ...s, ...r, colors: { ...s.colors, ...(r.colors ?? {}) }, features: { ...s.features, ...(r.features ?? {}) } })); if (r.companyName && !name) setName(r.companyName); setPath('briefing'); setStep(0); toast('ok', 'Briefing preenchido pela IA. Revise e complete os dados.'); } catch (e) { toast('err', errMsg(e)); } finally { setBusy(false); }
  }
  async function poll(id: string) {
    for (;;) { const g = await api(`/ai/generations/${id}`); setGen(g); if (g.status === 'SUCCEEDED') { localStorage.removeItem('ws_wizard'); router.push(`/editor/${g.siteId}`); return; } if (g.status === 'FAILED') { setBusy(false); return; } await new Promise((r) => setTimeout(r, 700)); }
  }
  async function create() {
    setBusy(true); setGen(null);
    try {
      if (path !== 'template' && useAi && ai.data?.configured) { const r = await api('/ai/generate-site', { body: { clientId, name, templateKey: b.segment, briefing: payload(), idempotencyKey: idem.current } }); await poll(r.id); return; }
      const r = await api('/sites', { body: { clientId, name, mode: path === 'template' ? 'template' : 'briefing', templateKey: b.segment, briefing: payload() } });
      localStorage.removeItem('ws_wizard'); toast('ok', r.pendencies?.length ? `Site criado com ${r.pendencies.length} pendência(s) para completar.` : 'Site criado'); router.push(`/editor/${r.id}`);
    } catch (e) { toast('err', errMsg(e)); setBusy(false); }
  }
  async function retry() { setBusy(true); try { const r = await api('/ai/generate-site', { body: { clientId, name, templateKey: b.segment, briefing: payload(), idempotencyKey: idem.current } }); await poll(r.id); } catch (e) { toast('err', errMsg(e)); setBusy(false); } }

  const needsClient = <div className="card grid gap-3 p-5 sm:grid-cols-2"><div><label className="label" htmlFor="cl">Cliente *</label><select id="cl" className="field" value={clientId} onChange={(e) => setClientId(e.target.value)}><option value="">Selecione…</option>{clients.data?.map((c) => <option key={c.id} value={c.id}>{c.tradeName ?? c.legalName}</option>)}</select>{!clients.data?.length && !clients.isLoading && <p className="mt-1 text-xs text-neural-warning">Cadastre um cliente antes em Clientes.</p>}</div><div><label className="label" htmlFor="nm">Nome do site *</label><input id="nm" className="field" value={name} onChange={(e) => setName(e.target.value)} /></div></div>;

  if (gen) return <GenProgress gen={gen} onRetry={retry} />;
  const T = (k: string, label: string, props: any = {}) => <div className={props.full ? 'sm:col-span-2' : ''}><label className="label" htmlFor={`b-${k}`}>{label}</label><input id={`b-${k}`} className="field" value={b[k] ?? ''} onChange={(e) => upd(k, e.target.value)} {...props} /></div>;
  const list = (k: string, label: string, ph: string) => <div><label className="label" htmlFor={`l-${k}`}>{label}</label><textarea id={`l-${k}`} className="field" placeholder={ph} value={(b[k] as string[]).join('\n')} onChange={(e) => upd(k, e.target.value.split('\n'))} onBlur={() => upd(k, (b[k] as string[]).map((x) => x.trim()).filter(Boolean))} /></div>;
  const svc = (b.services as any[]).map((s) => [s.title, s.text, s.price].filter((x) => x !== undefined).join(' | ')).join('\n');

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      {!path ? (
        <div className="grid gap-4 md:grid-cols-3">
          {[{ k: 'ia', i: Sparkles, t: 'Descrever com IA', d: 'Conte sobre o negócio em linguagem natural e a IA monta o briefing para você revisar.', off: !ai.data?.configured }, { k: 'briefing', i: ClipboardList, t: 'Briefing inteligente', d: 'Responda 6 etapas objetivas. Salvamos o rascunho a cada alteração.' }, { k: 'template', i: LayoutTemplate, t: 'Usar um template', d: 'Escolha o segmento e personalize cores e conteúdo no editor.' }].map((o: any) => (
            <button key={o.k} disabled={o.off} onClick={() => setPath(o.k)} className="card p-5 text-left transition hover:border-primary/70 disabled:cursor-not-allowed disabled:opacity-50"><o.i className="mb-3 h-6 w-6 text-primary" /><div className="font-semibold">{o.t}</div><p className="mt-1 text-sm text-muted-foreground">{o.d}</p>{o.off && <p className="mt-2 text-xs text-neural-warning">Provedor de IA não configurado neste ambiente.</p>}</button>))}
        </div>
      ) : path === 'ia' && step === 0 && !b.companyName ? (
        <div className="space-y-4">{needsClient}<div className="card p-5"><label className="label" htmlFor="nl">Descreva o negócio</label><textarea id="nl" className="field min-h-[160px]" placeholder="Ex.: Site sofisticado para uma clínica odontológica em Curitiba, azul-marinho e branco, com tratamentos, equipe, localização, agendamento e WhatsApp." value={nl} onChange={(e) => setNl(e.target.value)} /><div className="mt-3 flex justify-between"><button className="btn btn-ghost" onClick={() => setPath(null)}>Voltar</button><button className="btn btn-primary" disabled={busy || nl.length < 10 || !clientId} onClick={interpret}>{busy ? <><Loader2 className="h-4 w-4 animate-spin" />Interpretando…</> : 'Interpretar descrição'}</button></div></div></div>
      ) : (
        <div className="space-y-5">
          {path === 'briefing' || path === 'ia' ? (
            <nav aria-label="Etapas" className="flex flex-wrap gap-2">{STEP_NAMES.map((s, i) => <button key={s} onClick={() => setStep(i)} className={`badge min-h-[32px] px-3 ${i === step ? 'border-primary bg-primary/15 text-foreground' : 'border-border text-muted-foreground'}`}>{i + 1}. {s}</button>)}</nav>) : null}
          {(path === 'template' || step === 0) && needsClient}
          {path === 'template' ? (
            <div className="card grid gap-3 p-5 sm:grid-cols-2"><div><label className="label" htmlFor="b-seg">Template</label><select id="b-seg" className="field" value={b.segment} onChange={(e) => upd('segment', e.target.value)}>{SEGMENTS.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></div>{T('city', 'Cidade')}{T('description', 'Descrição curta do negócio', { full: true })}</div>
          ) : step === 0 ? (
            <div className="card grid gap-3 p-5 sm:grid-cols-2"><div><label className="label" htmlFor="b-seg">Segmento *</label><select id="b-seg" className="field" value={b.segment} onChange={(e) => upd('segment', e.target.value)}>{SEGMENTS.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></div>{T('city', 'Cidade')}<div className="sm:col-span-2"><label className="label" htmlFor="b-d">Descrição da empresa</label><textarea id="b-d" className="field" value={b.description} onChange={(e) => upd('description', e.target.value)} /></div></div>
          ) : step === 1 ? (
            <div className="card p-5"><div className="label">Objetivo principal do site</div><div className="grid gap-2 sm:grid-cols-2">{GOALS.map(([k, l]) => <label key={k} className={`card flex min-h-[44px] cursor-pointer items-center gap-2 px-3 text-sm ${b.goal === k ? 'border-primary' : ''}`}><input type="radio" name="goal" checked={b.goal === k} onChange={() => upd('goal', k)} />{l}</label>)}</div></div>
          ) : step === 2 ? (
            <div className="card grid gap-3 p-5 sm:grid-cols-3"><div><label className="label" htmlFor="b-st">Estilo</label><select id="b-st" className="field" value={b.style} onChange={(e) => upd('style', e.target.value)}>{STYLES.map((s) => <option key={s}>{s}</option>)}</select></div>
              {(['primary', 'secondary', 'accent'] as const).map((k) => <div key={k}><label className="label" htmlFor={`col-${k}`}>Cor {k === 'primary' ? 'principal' : k === 'secondary' ? 'secundária' : 'de destaque'} (opcional)</label><div className="flex gap-2"><input id={`col-${k}`} type="color" className="h-10 w-12 rounded border border-border bg-input" value={b.colors[k] ?? '#2563eb'} onChange={(e) => upd('colors', { ...b.colors, [k]: e.target.value })} />{b.colors[k] && <button className="btn btn-ghost" onClick={() => { const c = { ...b.colors }; delete c[k]; upd('colors', c); }}>Padrão</button>}</div></div>)}
              <p className="text-xs text-muted-foreground sm:col-span-3">A logomarca e as imagens são enviadas na Biblioteca de mídia e aplicadas no editor. Sem cores informadas usamos a paleta do template do segmento.</p></div>
          ) : step === 3 ? (
            <div className="card grid gap-3 p-5"><div><label className="label" htmlFor="b-sv">Serviços / produtos — um por linha: título | descrição | preço (opcional)</label><textarea id="b-sv" className="field min-h-[140px]" defaultValue={svc} onBlur={(e) => upd('services', e.target.value.split('\n').map((l) => l.split('|').map((x) => x.trim())).filter((p) => p[0]).map((p) => ({ title: p[0], text: p[1] ?? '', ...(p[2] ? { price: p[2] } : {}) })))} /></div>
              {list('differentials', 'Diferenciais (um por linha — somente fatos reais)', 'Atendimento personalizado')}<div><label className="label" htmlFor="b-ab">Sobre a empresa / história</label><textarea id="b-ab" className="field" value={b.about} onChange={(e) => upd('about', e.target.value)} /></div>
              <div><label className="label" htmlFor="b-fq">Perguntas frequentes — uma por linha: pergunta | resposta</label><textarea id="b-fq" className="field" defaultValue={(b.faq as any[]).map((f) => `${f.q} | ${f.a}`).join('\n')} onBlur={(e) => upd('faq', e.target.value.split('\n').map((l) => l.split('|').map((x) => x.trim())).filter((p) => p[0] && p[1]).map((p) => ({ q: p[0], a: p[1] })))} /></div>
              <div><label className="label" htmlFor="b-tm">Equipe — uma pessoa por linha: nome | função</label><textarea id="b-tm" className="field" defaultValue={(b.team as any[]).map((f) => `${f.name} | ${f.role}`).join('\n')} onBlur={(e) => upd('team', e.target.value.split('\n').map((l) => l.split('|').map((x) => x.trim())).filter((p) => p[0] && p[1]).map((p) => ({ name: p[0], role: p[1] })))} /></div></div>
          ) : step === 4 ? (
            <div className="card grid gap-3 p-5 sm:grid-cols-2">{[['whatsapp', 'Botão de WhatsApp'], ['form', 'Formulário de contato'], ['location', 'Localização'], ['faq', 'Perguntas frequentes'], ['gallery', 'Galeria']].map(([k, l]) => <label key={k} className="card flex min-h-[44px] items-center gap-2 px-3 text-sm"><input type="checkbox" checked={!!b.features[k]} onChange={(e) => upd('features', { ...b.features, [k]: e.target.checked })} />{l}</label>)}
              <div><label className="label" htmlFor="b-wa">WhatsApp (DDI+DDD+número) *se ativo</label><input id="b-wa" className="field" inputMode="numeric" placeholder="5541…" value={b.contact.whatsapp ?? ''} onChange={(e) => updC('whatsapp', e.target.value)} /></div>
              <div><label className="label" htmlFor="b-ph">Telefone</label><input id="b-ph" className="field" value={b.contact.phone ?? ''} onChange={(e) => updC('phone', e.target.value)} /></div>
              <div><label className="label" htmlFor="b-em">E-mail</label><input id="b-em" className="field" type="email" value={b.contact.email ?? ''} onChange={(e) => updC('email', e.target.value)} /></div>
              <div><label className="label" htmlFor="b-ad">Endereço</label><input id="b-ad" className="field" value={b.contact.address ?? ''} onChange={(e) => updC('address', e.target.value)} /></div>
              <div className="sm:col-span-2"><label className="label" htmlFor="b-hr">Horários — um por linha: dias | horário</label><textarea id="b-hr" className="field" defaultValue={(b.contact.hours as any[]).map((h) => `${h.days} | ${h.time}`).join('\n')} onBlur={(e) => updC('hours', e.target.value.split('\n').map((l) => l.split('|').map((x) => x.trim())).filter((p) => p[0] && p[1]).map((p) => ({ days: p[0], time: p[1] })))} /></div>
              {(['instagram', 'facebook', 'linkedin'] as const).map((k) => <div key={k}><label className="label" htmlFor={`s-${k}`}>{k}</label><input id={`s-${k}`} className="field" placeholder="https://" value={b.contact.social?.[k] ?? ''} onChange={(e) => updC('social', { ...b.contact.social, [k]: e.target.value })} /></div>)}</div>
          ) : (
            <div className="card space-y-3 p-5 text-sm"><h2 className="font-display font-bold">Revisão</h2>
              <dl className="grid gap-x-6 gap-y-1 sm:grid-cols-2"><dt className="text-muted-foreground">Cliente</dt><dd>{client?.tradeName ?? client?.legalName ?? <b className="text-neural-danger">não selecionado</b>}</dd><dt className="text-muted-foreground">Segmento / estilo</dt><dd>{b.segment} / {b.style}</dd><dt className="text-muted-foreground">Serviços informados</dt><dd>{b.services.length}</dd><dt className="text-muted-foreground">Diferenciais</dt><dd>{b.differentials.length}</dd><dt className="text-muted-foreground">WhatsApp</dt><dd>{b.contact.whatsapp ? 'informado' : <span className="text-neural-warning">não informado</span>}</dd></dl>
              <ul className="list-disc space-y-1 pl-5 text-neural-warning">{!b.services.length && <li>Sem serviços/produtos: a seção será omitida (não inventamos conteúdo).</li>}{!b.contact.whatsapp && b.features.whatsapp && <li>Sem número de WhatsApp: o botão ficará desativado.</li>}{!b.contact.phone && !b.contact.email && <li>Sem telefone nem e-mail.</li>}</ul>
              <label className="card flex min-h-[44px] items-center gap-2 px-3"><input type="checkbox" checked={b.assetsAuthorized} onChange={(e) => upd('assetsAuthorized', e.target.checked)} />Confirmo que os materiais e imagens do cliente estão autorizados para uso.</label>
              {ai.data?.configured && <label className="flex items-center gap-2"><input type="checkbox" checked={useAi} onChange={(e) => setUseAi(e.target.checked)} />Elaborar os textos com IA ({ai.data.provider})</label>}
              {!ai.data?.configured && <p className="text-xs text-muted-foreground">Provedor de IA não configurado: o site será montado a partir do template e dos dados informados, sem textos gerados.</p>}</div>)}
          <div className="flex justify-between"><button className="btn btn-ghost" onClick={() => (path === 'template' || step === 0 ? setPath(null) : setStep(step - 1))}>Voltar</button>
            {(path === 'template' || step === 5) ? <button className="btn btn-primary" disabled={busy || !clientId || name.length < 2} onClick={create}>{busy ? <><Loader2 className="h-4 w-4 animate-spin" />Criando…</> : 'Gerar site'}</button> : <button className="btn btn-primary" onClick={() => setStep(step + 1)}>Continuar</button>}</div>
        </div>
      )}
    </div>
  );
}

function GenProgress({ gen, onRetry }: { gen: any; onRetry: () => void }) {
  return (<div className="card mx-auto max-w-lg space-y-3 p-6" role="status" aria-live="polite"><h2 className="font-display font-bold">Gerando seu site…</h2><ul className="space-y-2 text-sm">{(gen.steps as any[]).map((s) => <li key={s.idx} className="flex items-center gap-2">{s.state === 'done' ? <CheckCircle2 className="h-4 w-4 text-neural-success" /> : s.state === 'error' ? <AlertTriangle className="h-4 w-4 text-neural-danger" /> : s.state === 'running' ? <Loader2 className="h-4 w-4 animate-spin text-primary" /> : <Circle className="h-4 w-4" />}{s.label}{s.note && <span className="text-xs text-muted-foreground">— {s.note}</span>}</li>)}</ul>{gen.status === 'FAILED' && <div className="space-y-2"><p role="alert" className="text-sm text-neural-danger">{gen.error}</p><button className="btn btn-primary" onClick={onRetry}>Retomar geração</button></div>}</div>);
}

export default function Novo() { return <Shell title="Criar site"><Suspense fallback={<Spinner />}><Wizard /></Suspense></Shell>; }
