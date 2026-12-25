'use client';
import { use, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { useMutation, useQuery } from '@tanstack/react-query';
import { DndContext, PointerSensor, KeyboardSensor, closestCenter, useSensor, useSensors, type DragEndEvent } from '@dnd-kit/core';
import { SortableContext, arrayMove, sortableKeyboardCoordinates, useSortable, verticalListSortingStrategy } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { ArrowLeft, Undo2, Redo2, Monitor, Tablet, Smartphone, Save, Eye, EyeOff, Copy, Trash2, GripVertical, Plus, Sparkles, FileText, Layers, Palette, Phone, Tag, Settings2, Send, ImageIcon } from 'lucide-react';
import { SiteDocSchema, VARIANTS, contrastRatio, newId, validateSiteDoc, type SiteDoc, type Section, type SectionType } from '@walletz/site-engine';
import { api, errMsg } from '@/lib/api';
import { Modal, Spinner, StatusBadge, qc, useToast } from '@/components/ui';
import { MediaPicker, PropsEditor } from '@/components/props-editor';
import { pageHtml } from '@/lib/render';

const TYPE_LABEL: Record<string, string> = { header: 'Cabeçalho / menu', hero: 'Banner principal', about: 'Sobre', services: 'Serviços', features: 'Diferenciais', menu: 'Cardápio / produtos', gallery: 'Galeria', team: 'Equipe', faq: 'Perguntas frequentes', contactForm: 'Formulário', location: 'Localização', hours: 'Horários', cta: 'Chamada para ação', footer: 'Rodapé' };
const DEFAULTS: Record<string, any> = {
  header: { links: [], cta: { label: '', href: '' } },
  hero: { eyebrow: '', title: 'Novo título', subtitle: '', imageUrl: '', imageAlt: '', primaryCta: { label: '', href: '' }, secondaryCta: { label: '', href: '' } },
  about: { title: 'Sobre', text: 'Escreva aqui o texto.', imageUrl: '', imageAlt: '', highlights: [] },
  services: { title: 'Serviços', intro: '', items: [{ title: 'Novo serviço', text: '' }] },
  features: { title: 'Diferenciais', intro: '', items: [{ title: 'Novo diferencial', text: '' }] },
  menu: { title: 'Cardápio', intro: '', items: [{ title: 'Novo item', text: '', price: '' }] },
  gallery: { title: 'Galeria', images: [] }, team: { title: 'Equipe', members: [{ name: 'Nome', role: 'Função' }] },
  faq: { title: 'Perguntas frequentes', items: [{ q: 'Pergunta', a: 'Resposta' }] },
  contactForm: { title: 'Fale conosco', intro: '', submitLabel: 'Enviar mensagem', fields: ['name', 'phone', 'email', 'message'], serviceOptions: [], successMessage: 'Recebemos sua mensagem. Entraremos em contato em breve.' },
  location: { title: 'Onde estamos', note: '' }, hours: { title: 'Horário de funcionamento' }, cta: { title: 'Fale com a gente', text: '', button: { label: 'Entrar em contato', href: '#contato' } }, footer: { text: '', showPrivacy: true },
};
const PROPS_ORDER = Object.keys(TYPE_LABEL) as SectionType[];
const withDefaults = (s: Section) => ({ ...DEFAULTS[s.type], ...s.props });
const clone = <T,>(x: T): T => JSON.parse(JSON.stringify(x));

function Row({ s, sel, onSel, onToggle, onDup, onDel }: { s: Section; sel: boolean; onSel: () => void; onToggle: () => void; onDup: () => void; onDel: () => void }) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id: s.id });
  return (
    <div ref={setNodeRef} style={{ transform: CSS.Transform.toString(transform), transition, opacity: isDragging ? 0.5 : 1 }} className={`flex items-center gap-1 rounded-lg border px-1 py-1 text-sm ${sel ? 'border-primary bg-primary/10' : 'border-border bg-surface-2'}`}>
      <button className="cursor-grab p-1 text-muted-foreground" aria-label={`Arrastar seção ${TYPE_LABEL[s.type]}`} {...attributes} {...listeners}><GripVertical className="h-4 w-4" /></button>
      <button className={`min-w-0 flex-1 truncate text-left ${s.hidden ? 'opacity-50 line-through' : ''}`} onClick={onSel}>{TYPE_LABEL[s.type]}</button>
      <button className="p-1" aria-label={s.hidden ? 'Mostrar seção' : 'Ocultar seção'} onClick={onToggle}>{s.hidden ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}</button>
      <button className="p-1" aria-label="Duplicar seção" onClick={onDup}><Copy className="h-4 w-4" /></button>
      <button className="p-1 text-neural-danger" aria-label="Excluir seção" onClick={onDel}><Trash2 className="h-4 w-4" /></button>
    </div>
  );
}

export default function Editor({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params); const toast = useToast();
  const siteQ = useQuery({ queryKey: ['site', id], queryFn: () => api(`/sites/${id}`), staleTime: Infinity, refetchOnMount: 'always' });
  const mediaQ = useQuery({ queryKey: ['media', ''], queryFn: () => api<any[]>('/media') });
  const [doc, setDoc] = useState<SiteDoc | null>(null); const [hash, setHash] = useState(''); const [past, setPast] = useState<SiteDoc[]>([]); const [future, setFuture] = useState<SiteDoc[]>([]);
  const [pageId, setPageId] = useState(''); const [selId, setSelId] = useState(''); const [device, setDevice] = useState<'desktop' | 'tablet' | 'mobile'>('desktop');
  const [left, setLeft] = useState<'secoes' | 'paginas' | 'ia'>('secoes'); const [right, setRight] = useState<'secao' | 'tema' | 'marca' | 'contato' | 'pagina'>('secao');
  const [state, setState] = useState<'idle' | 'dirty' | 'saving' | 'saved' | 'error' | 'conflict'>('idle'); const [err, setErr] = useState(''); const [confirmDel, setConfirmDel] = useState<null | { kind: 'section' | 'page'; id: string }>(null);
  const [adding, setAdding] = useState(false); const [recover, setRecover] = useState<SiteDoc | null>(null); const [logoPick, setLogoPick] = useState<'logoUrl' | 'faviconUrl' | 'shareImageUrl' | null>(null);
  const hashRef = useRef(''); const timer = useRef<ReturnType<typeof setTimeout>>(undefined); const iframe = useRef<HTMLIFrameElement>(null); const scrollY = useRef(0); const docRef = useRef<SiteDoc | null>(null);
  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 6 } }), useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }));

  const mediaMap = useMemo(() => Object.fromEntries((mediaQ.data ?? []).map((m) => [m.id, m.url])), [mediaQ.data]);
  useEffect(() => {
    if (!siteQ.data || doc) return;
    const d: SiteDoc = siteQ.data.doc; setDoc(d); docRef.current = d; setHash(siteQ.data.hash); hashRef.current = siteQ.data.hash; setPageId(d.pages[0].id);
    const raw = localStorage.getItem(`ws_draft_${id}`); if (raw) try { const j = JSON.parse(raw); if (j.base === siteQ.data.hash && JSON.stringify(j.doc) !== JSON.stringify(d)) setRecover(j.doc); } catch { /* rascunho inválido */ }
  }, [siteQ.data, doc, id]);
  const page = doc?.pages.find((p) => p.id === pageId) ?? doc?.pages[0]; const sel = page?.sections.find((s) => s.id === selId);

  const persist = useCallback(async (manual: boolean) => {
    const d = docRef.current; if (!d) return;
    const v = validateSiteDoc(d); if (!v.ok) { setState('error'); setErr(v.errors[0]); return; }
    setState('saving');
    try { const r = await api(`/sites/${id}/doc`, { method: 'PUT', body: { doc: d, baseHash: hashRef.current, autosave: !manual, note: manual ? 'Salvo manualmente' : undefined } }); hashRef.current = r.hash; setHash(r.hash); setState('saved'); setErr(''); localStorage.removeItem(`ws_draft_${id}`); qc.invalidateQueries({ queryKey: ['thumb', id] }); if (manual) toast('ok', r.changed ? `Versão ${r.number} salva` : 'Sem alterações'); }
    catch (e: any) { if (e?.status === 409) { setState('conflict'); setErr('O site foi alterado em outra sessão.'); } else { setState('error'); setErr(errMsg(e)); } }
  }, [id, toast]);
  const commit = useCallback((next: SiteDoc, track = true) => {
    setPast((p) => (track && docRef.current ? [...p.slice(-60), docRef.current] : p)); if (track) setFuture([]);
    docRef.current = next; setDoc(next); setState('dirty'); localStorage.setItem(`ws_draft_${id}`, JSON.stringify({ base: hashRef.current, doc: next }));
    clearTimeout(timer.current); timer.current = setTimeout(() => persist(false), 1800);
  }, [id, persist]);
  useEffect(() => { const h = (e: BeforeUnloadEvent) => { if (state === 'dirty' || state === 'saving') { e.preventDefault(); } }; window.addEventListener('beforeunload', h); return () => window.removeEventListener('beforeunload', h); }, [state]);
  const undo = () => { if (!past.length || !doc) return; const prev = past[past.length - 1]; setPast(past.slice(0, -1)); setFuture([doc, ...future]); commit(prev, false); };
  const redo = () => { if (!future.length || !doc) return; const nx = future[0]; setFuture(future.slice(1)); setPast([...past, doc]); commit(nx, false); };

  const edit = (fn: (d: SiteDoc) => void) => { if (!docRef.current) return; const n = clone(docRef.current); fn(n); commit(n); };
  const editSection = (sid: string, fn: (s: Section) => void) => edit((d) => { for (const p of d.pages) { const s = p.sections.find((x) => x.id === sid); if (s) fn(s); } });
  const curPage = (d: SiteDoc) => d.pages.find((p) => p.id === pageId) ?? d.pages[0];

  // iframe <-> editor
  useEffect(() => {
    const h = (e: MessageEvent) => {
      if (e.source !== iframe.current?.contentWindow) return; const m = e.data;
      if (m?.t === 'sel') { setSelId(m.id); setRight('secao'); } else if (m?.t === 'scroll') scrollY.current = m.y; else if (m?.t === 'ready') iframe.current?.contentWindow?.postMessage({ t: 'restore', y: scrollY.current, id: selId }, '*');
    };
    window.addEventListener('message', h); return () => window.removeEventListener('message', h);
  }, [selId]);
  useEffect(() => { iframe.current?.contentWindow?.postMessage({ t: 'mark', id: selId, scroll: true }, '*'); }, [selId]);
  const html = useMemo(() => (doc ? pageHtml(doc, page?.slug ?? '', mediaMap, 'editor').replace('</body>', `<script>(function(){var t;addEventListener('scroll',function(){clearTimeout(t);t=setTimeout(function(){parent.postMessage({t:'scroll',y:scrollY},'*')},120)});addEventListener('message',function(e){if(e.data&&e.data.t==='restore'){scrollTo(0,e.data.y);if(e.data.id){var n=document.querySelector('[data-sec="'+e.data.id+'"]');if(n)n.classList.add('sel');}}});parent.postMessage({t:'ready'},'*');})();</script></body>`) : ''), [doc, page?.slug, mediaMap]);

  // IA
  const [cmd, setCmd] = useState(''); const [prop, setProp] = useState<any>(null);
  const aiStatus = useQuery({ queryKey: ['ai-status'], queryFn: () => api<{ configured: boolean }>('/ai/status') });
  const propose = useMutation({ mutationFn: () => api(`/ai/sites/${id}/edit`, { body: { command: cmd, sectionId: selId || undefined } }), onSuccess: (r) => setProp(r), onError: (e) => toast('err', errMsg(e)) });
  const apply = useMutation({ mutationFn: async () => { clearTimeout(timer.current); await persist(false); return api(`/ai/sites/${id}/edit/${prop.proposalId}/apply`, { method: 'POST' }); }, onSuccess: async () => { const r = await api(`/sites/${id}`); docRef.current = r.doc; setDoc(r.doc); hashRef.current = r.hash; setHash(r.hash); setProp(null); setCmd(''); setPast([]); setFuture([]); toast('ok', 'Alteração da IA aplicada (nova versão). Você pode desfazer restaurando a versão anterior.'); }, onError: (e) => toast('err', errMsg(e)) });

  if (siteQ.isLoading || !doc || !page) return <div className="grid min-h-screen place-items-center"><Spinner /></div>;
  const site = siteQ.data.site;
  const onDragEnd = (e: DragEndEvent) => { const { active, over } = e; if (!over || active.id === over.id) return; edit((d) => { const p = curPage(d); const a = p.sections.findIndex((s) => s.id === active.id); const b = p.sections.findIndex((s) => s.id === over.id); p.sections = arrayMove(p.sections, a, b); }); };
  const t = doc.theme; const cr = (a: string, b: string) => contrastRatio(a, b);
  const colorRow = (k: 'primary' | 'secondary' | 'accent' | 'background' | 'surface' | 'text' | 'muted', label: string) => <label key={k} className="flex items-center justify-between gap-2 text-sm"><span>{label}</span><span className="flex items-center gap-2"><code className="text-xs text-muted-foreground">{t[k]}</code><input type="color" aria-label={label} value={t[k]} onChange={(e) => edit((d) => { d.theme[k] = e.target.value; })} className="h-8 w-10 rounded border border-border bg-input" /></span></label>;
  const width = device === 'desktop' ? '100%' : device === 'tablet' ? 768 : 390;

  return (
    <div className="flex h-screen flex-col bg-background">
      <header className="flex h-14 shrink-0 items-center gap-2 border-b border-border bg-surface-1 px-3">
        <Link href={`/sites/${id}`} className="btn btn-ghost px-3" aria-label="Voltar ao painel"><ArrowLeft className="h-4 w-4" /></Link>
        <div className="min-w-0 leading-tight"><div className="truncate text-sm font-bold">{site.name}</div><div className="flex items-center gap-2 text-[11px] text-muted-foreground"><StatusBadge status={site.status} />
          <span role="status" aria-live="polite">{{ idle: 'Sem alterações', dirty: 'Alterações não salvas…', saving: 'Salvando…', saved: 'Salvo ✓', error: `Erro: ${err}`, conflict: 'Conflito de edição' }[state]}</span></div></div>
        <div className="ml-auto flex items-center gap-1">
          <button className="btn btn-ghost px-3" disabled={!past.length} onClick={undo} aria-label="Desfazer"><Undo2 className="h-4 w-4" /></button><button className="btn btn-ghost px-3" disabled={!future.length} onClick={redo} aria-label="Refazer"><Redo2 className="h-4 w-4" /></button>
          <span className="mx-2 hidden gap-1 md:flex">{([['desktop', Monitor], ['tablet', Tablet], ['mobile', Smartphone]] as const).map(([k, I]) => <button key={k} aria-label={`Visualização ${k}`} aria-pressed={device === k} onClick={() => setDevice(k)} className={`btn px-3 ${device === k ? 'btn-primary' : 'btn-ghost'}`}><I className="h-4 w-4" /></button>)}</span>
          <button className="btn btn-ghost" onClick={async () => { clearTimeout(timer.current); await persist(true); }}><Save className="h-4 w-4" />Salvar</button>
          <button className="btn btn-ghost hidden sm:inline-flex" onClick={async () => { await persist(false); const r = await api(`/sites/${id}/preview-token`, { method: 'POST' }); window.open(r.base, '_blank'); }}><Eye className="h-4 w-4" />Prévia</button>
          <Link className="btn btn-primary" href={`/sites/${id}`}><Send className="h-4 w-4" />Aprovar / Publicar</Link>
        </div>
      </header>
      {(state === 'conflict') && <div role="alert" className="flex items-center gap-3 bg-neural-danger/20 px-4 py-2 text-sm">O site foi alterado em outra sessão. Suas alterações locais não foram salvas.<button className="btn btn-ghost" onClick={() => location.reload()}>Recarregar versão do servidor</button></div>}
      {recover && <div role="alert" className="flex items-center gap-3 bg-neural-warning/20 px-4 py-2 text-sm">Encontramos um rascunho local não salvo desta página.<button className="btn btn-primary" onClick={() => { commit(recover); setRecover(null); }}>Recuperar rascunho</button><button className="btn btn-ghost" onClick={() => { localStorage.removeItem(`ws_draft_${id}`); setRecover(null); }}>Descartar</button></div>}
      <div className="grid min-h-0 flex-1 grid-cols-1 lg:grid-cols-[280px_1fr_320px]">
        <aside className="flex min-h-0 flex-col border-r border-border bg-surface-1" aria-label="Estrutura">
          <div className="flex border-b border-border text-xs">{([['secoes', Layers, 'Seções'], ['paginas', FileText, 'Páginas'], ['ia', Sparkles, 'IA']] as const).map(([k, I, l]) => <button key={k} onClick={() => setLeft(k)} className={`flex min-h-[44px] flex-1 items-center justify-center gap-1 ${left === k ? 'border-b-2 border-primary font-bold' : 'text-muted-foreground'}`}><I className="h-4 w-4" />{l}</button>)}</div>
          <div className="min-h-0 flex-1 space-y-2 overflow-y-auto p-3">
            {left === 'secoes' && <>
              <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={onDragEnd}><SortableContext items={page.sections.map((s) => s.id)} strategy={verticalListSortingStrategy}>
                {page.sections.map((s) => <Row key={s.id} s={s} sel={s.id === selId} onSel={() => { setSelId(s.id); setRight('secao'); }} onToggle={() => editSection(s.id, (x) => { x.hidden = !x.hidden; })}
                  onDup={() => edit((d) => { const p = curPage(d); const i = p.sections.findIndex((x) => x.id === s.id); const c = clone(s); c.id = newId(s.type); p.sections.splice(i + 1, 0, c); })} onDel={() => setConfirmDel({ kind: 'section', id: s.id })} />)}
              </SortableContext></DndContext>
              <button className="btn btn-ghost w-full" onClick={() => setAdding(true)}><Plus className="h-4 w-4" />Adicionar seção</button></>}
            {left === 'paginas' && <>
              {doc.pages.map((p) => <div key={p.id} className={`flex items-center gap-1 rounded-lg border px-2 py-1 text-sm ${p.id === page.id ? 'border-primary bg-primary/10' : 'border-border bg-surface-2'}`}><button className="min-h-[36px] min-w-0 flex-1 truncate text-left" onClick={() => { setPageId(p.id); setSelId(''); }}>{p.title} <span className="text-xs text-muted-foreground">/{p.slug}</span></button>{p.slug !== '' && <button className="p-1 text-neural-danger" aria-label={`Excluir página ${p.title}`} onClick={() => setConfirmDel({ kind: 'page', id: p.id })}><Trash2 className="h-4 w-4" /></button>}</div>)}
              <button className="btn btn-ghost w-full" onClick={() => edit((d) => { const n = d.pages.length; const base = d.pages[0].sections; const hdr = clone(base.find((s) => s.type === 'header')!); const ftr = clone(base.find((s) => s.type === 'footer')!); hdr.id = newId('header'); ftr.id = newId('footer'); const pid = newId('page'); d.pages.push({ id: pid, slug: `pagina-${n}`, title: `Nova página ${n}`, seoTitle: `Nova página ${n} | ${d.brand.name}`.slice(0, 70), seoDescription: '', noindex: false, sections: [hdr, { id: newId('about'), type: 'about', variant: 'stacked', hidden: false, showOnDesktop: true, showOnMobile: true, props: { ...DEFAULTS.about, title: `Nova página ${n}` } }, ftr] }); setTimeout(() => { setPageId(pid); setRight('pagina'); }, 0); })}><Plus className="h-4 w-4" />Nova página</button></>}
            {left === 'ia' && <div className="space-y-3 text-sm"><p className="text-muted-foreground">Descreva a alteração em linguagem natural. {selId ? 'Será restrita à seção selecionada.' : 'Selecione uma seção para limitar o escopo.'} A IA só propõe — você revisa antes de aplicar.</p>
              {!aiStatus.data?.configured ? <p className="rounded-lg border border-neural-warning/40 p-3 text-neural-warning">Provedor de IA não configurado neste ambiente.</p> : <>
                <textarea className="field" aria-label="Comando para a IA" placeholder="Ex.: Troque o fundo por azul-marinho" value={cmd} onChange={(e) => setCmd(e.target.value)} /><button className="btn btn-primary w-full" disabled={propose.isPending || cmd.length < 3} onClick={() => propose.mutate()}>{propose.isPending ? 'Gerando proposta…' : 'Gerar proposta'}</button></>}
              {prop && <div className="card space-y-2 p-3"><b>{prop.summary || 'Proposta'}</b><ul className="list-disc pl-5 text-xs">{prop.changes.map((c: string) => <li key={c}>{c}</li>)}</ul><div className="flex gap-2"><button className="btn btn-primary flex-1" disabled={apply.isPending} onClick={() => apply.mutate()}>Aplicar</button><button className="btn btn-ghost flex-1" onClick={() => setProp(null)}>Descartar</button></div></div>}</div>}
          </div>
        </aside>
        <main className="min-h-0 overflow-auto bg-[#0b0f1a] p-4" aria-label="Visualização">
          <div className="mx-auto h-full transition-all" style={{ width, maxWidth: '100%' }}><iframe ref={iframe} title="Visualização do site" sandbox="allow-scripts" srcDoc={html} className="h-full min-h-[500px] w-full rounded-lg border border-border bg-white" /></div>
        </main>
        <aside className="flex min-h-0 flex-col border-l border-border bg-surface-1" aria-label="Propriedades">
          <div className="flex border-b border-border text-[11px]">{([['secao', Settings2, 'Seção'], ['pagina', FileText, 'Página'], ['tema', Palette, 'Tema'], ['marca', Tag, 'Marca'], ['contato', Phone, 'Contato']] as const).map(([k, I, l]) => <button key={k} onClick={() => setRight(k)} className={`flex min-h-[44px] flex-1 flex-col items-center justify-center ${right === k ? 'border-b-2 border-primary font-bold' : 'text-muted-foreground'}`}><I className="h-4 w-4" />{l}</button>)}</div>
          <div className="min-h-0 flex-1 space-y-4 overflow-y-auto p-3">
            {right === 'secao' && (sel ? <>
              <h2 className="font-display font-bold">{TYPE_LABEL[sel.type]}</h2>
              <div><label className="label" htmlFor="var">Layout (variação)</label><select id="var" className="field" value={sel.variant} onChange={(e) => editSection(sel.id, (s) => { s.variant = e.target.value; })}>{VARIANTS[sel.type].map((v) => <option key={v}>{v}</option>)}</select></div>
              <div className="flex gap-4 text-sm"><label className="flex items-center gap-2"><input type="checkbox" checked={sel.showOnDesktop} onChange={(e) => editSection(sel.id, (s) => { s.showOnDesktop = e.target.checked; })} />Desktop</label><label className="flex items-center gap-2"><input type="checkbox" checked={sel.showOnMobile} onChange={(e) => editSection(sel.id, (s) => { s.showOnMobile = e.target.checked; })} />Celular</label></div>
              <PropsEditor key={sel.id} value={withDefaults(sel)} clientId={siteQ.data.site.client?.id} onChange={(v) => editSection(sel.id, (s) => { s.props = v; })} />
            </> : <p className="text-sm text-muted-foreground">Clique em uma seção na visualização ou na lista para editar textos, imagens, links e layout.</p>)}
            {right === 'pagina' && <div className="space-y-3"><h2 className="font-display font-bold">Página e SEO</h2>
              {([['title', 'Nome da página'], ['slug', 'Endereço (slug)'], ['seoTitle', 'Title SEO (até 60)'], ['seoDescription', 'Meta description (até 155)']] as const).map(([k, l]) => <div key={k}><label className="label" htmlFor={`pg-${k}`}>{l}</label>{k === 'seoDescription' ? <textarea id={`pg-${k}`} className="field" value={page[k]} onChange={(e) => edit((d) => { (curPage(d) as any)[k] = e.target.value; })} /> : <input id={`pg-${k}`} className="field" disabled={k === 'slug' && page.slug === ''} value={page[k]} onChange={(e) => edit((d) => { (curPage(d) as any)[k] = k === 'slug' ? e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, '') : e.target.value; })} />}<div className="text-right text-[11px] text-muted-foreground">{page[k].length}</div></div>)}
              <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={page.noindex} onChange={(e) => edit((d) => { curPage(d).noindex = e.target.checked; })} />Não indexar esta página</label></div>}
            {right === 'tema' && <div className="space-y-3"><h2 className="font-display font-bold">Cores e tipografia</h2>
              {colorRow('primary', 'Principal')}{colorRow('secondary', 'Secundária')}{colorRow('accent', 'Destaque')}{colorRow('background', 'Fundo')}{colorRow('surface', 'Superfície')}{colorRow('text', 'Texto')}{colorRow('muted', 'Texto secundário')}
              {cr(t.text, t.background) < 4.5 && <p role="alert" className="text-xs text-neural-warning">Contraste texto/fundo {cr(t.text, t.background).toFixed(1)}:1 — abaixo de 4,5:1.</p>}{cr(t.muted, t.background) < 4.5 && <p role="alert" className="text-xs text-neural-warning">Contraste do texto secundário {cr(t.muted, t.background).toFixed(1)}:1 — abaixo de 4,5:1.</p>}
              {(['headingStack', 'fontStack'] as const).map((k) => <div key={k}><label className="label" htmlFor={k}>{k === 'headingStack' ? 'Fonte dos títulos' : 'Fonte do texto'}</label><select id={k} className="field" value={t[k]} onChange={(e) => edit((d) => { d.theme[k] = e.target.value as any; })}><option value="sans">Sans (moderna)</option><option value="serif">Serifada (clássica)</option><option value="display">Display condensada</option><option value="mono-tech">Monoespaçada (tech)</option></select></div>)}
              <div><label className="label" htmlFor="rad">Arredondamento dos cantos: {t.radius}px</label><input id="rad" type="range" min={0} max={32} value={t.radius} onChange={(e) => edit((d) => { d.theme.radius = +e.target.value; })} className="w-full" /></div></div>}
            {right === 'marca' && <div className="space-y-3"><h2 className="font-display font-bold">Marca</h2>
              <div><label className="label" htmlFor="bn">Nome</label><input id="bn" className="field" value={doc.brand.name} onChange={(e) => edit((d) => { d.brand.name = e.target.value; })} /></div><div><label className="label" htmlFor="bt">Descrição curta</label><input id="bt" className="field" value={doc.brand.tagline} onChange={(e) => edit((d) => { d.brand.tagline = e.target.value; })} /></div>
              {([['logoUrl', 'Logomarca'], ['faviconUrl', 'Favicon'], ['shareImageUrl', 'Imagem de compartilhamento']] as const).map(([k, l]) => <div key={k}><div className="label">{l}</div><div className="flex gap-2"><input className="field" aria-label={l} value={doc.brand[k] ?? ''} onChange={(e) => edit((d) => { d.brand[k] = e.target.value || undefined; })} /><button className="btn btn-ghost px-3" aria-label={`Escolher ${l}`} onClick={() => setLogoPick(k)}><ImageIcon className="h-4 w-4" /></button></div></div>)}</div>}
            {right === 'contato' && <div className="space-y-3"><h2 className="font-display font-bold">Contato, WhatsApp e redes</h2>
              <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={doc.contact.whatsappEnabled} onChange={(e) => edit((d) => { d.contact.whatsappEnabled = e.target.checked; })} />Botão flutuante de WhatsApp</label>
              {([['whatsapp', 'WhatsApp (DDI+DDD+número, só dígitos)'], ['whatsappMessage', 'Mensagem inicial'], ['whatsappLabel', 'Texto do botão'], ['phone', 'Telefone'], ['email', 'E-mail'], ['address', 'Endereço'], ['mapsUrl', 'Link do Google Maps']] as const).map(([k, l]) => <div key={k}><label className="label" htmlFor={`ct-${k}`}>{l}</label><input id={`ct-${k}`} className="field" value={(doc.contact as any)[k] ?? ''} onChange={(e) => edit((d) => { (d.contact as any)[k] = e.target.value || undefined; })} /></div>)}
              <div><label className="label" htmlFor="wpos">Posição do botão</label><select id="wpos" className="field" value={doc.contact.whatsappPosition} onChange={(e) => edit((d) => { d.contact.whatsappPosition = e.target.value as any; })}><option value="right">Direita</option><option value="left">Esquerda</option></select></div>
              {(['instagram', 'facebook', 'linkedin', 'tiktok', 'youtube'] as const).map((k) => <div key={k}><label className="label" htmlFor={`so-${k}`}>{k}</label><input id={`so-${k}`} className="field" placeholder="https://" value={doc.contact.social[k] ?? ''} onChange={(e) => edit((d) => { d.contact.social[k] = e.target.value || undefined; })} /></div>)}
              <PropsEditor name="hours" value={{ hours: doc.contact.hours }} onChange={(v) => edit((d) => { d.contact.hours = v.hours; })} />
              <p className="text-xs text-muted-foreground">Ícones só aparecem para redes com endereço informado.</p></div>}
          </div>
        </aside>
      </div>
      {adding && <Modal title="Adicionar seção" onClose={() => setAdding(false)}><div className="grid grid-cols-2 gap-2">{PROPS_ORDER.filter((x) => x !== 'header' && x !== 'footer').map((ty) => <button key={ty} className="card min-h-[44px] p-3 text-left text-sm hover:border-primary" onClick={() => { const nid = newId(ty); edit((d) => { const p = curPage(d); const at = sel ? p.sections.findIndex((s) => s.id === sel.id) + 1 : Math.max(p.sections.length - 1, 1); p.sections.splice(at, 0, { id: nid, type: ty, variant: VARIANTS[ty][0], hidden: false, showOnDesktop: true, showOnMobile: true, props: clone(DEFAULTS[ty]) }); }); setSelId(nid); setRight('secao'); setAdding(false); }}>{TYPE_LABEL[ty]}</button>)}</div></Modal>}
      {confirmDel && <Modal title="Confirmar exclusão" onClose={() => setConfirmDel(null)}><p className="mb-4 text-sm">{confirmDel.kind === 'page' ? 'Excluir esta página e todas as suas seções? Links para ela deixarão de funcionar (a publicação é bloqueada enquanto houver links quebrados).' : 'Excluir esta seção?'} Você pode desfazer com o botão Desfazer ou restaurar uma versão anterior.</p><div className="flex justify-end gap-2"><button className="btn btn-ghost" onClick={() => setConfirmDel(null)}>Cancelar</button><button className="btn btn-danger" onClick={() => { const c = confirmDel; setConfirmDel(null); if (c.kind === 'section') { edit((d) => { const p = curPage(d); p.sections = p.sections.filter((s) => s.id !== c.id); }); if (selId === c.id) setSelId(''); } else { edit((d) => { d.pages = d.pages.filter((p) => p.id !== c.id); }); setPageId(doc.pages[0].id); } }}>Excluir</button></div></Modal>}
      {logoPick && <MediaPicker onPick={(r) => edit((d) => { d.brand[logoPick] = r; })} onClose={() => setLogoPick(null)} />}
    </div>
  );
}
void SiteDocSchema;
