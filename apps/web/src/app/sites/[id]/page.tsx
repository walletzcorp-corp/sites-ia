'use client';
import { use, useState } from 'react';
import Link from 'next/link';
import { useMutation, useQuery } from '@tanstack/react-query';
import { Rocket, RotateCcw, EyeOff, Link2, ShieldCheck, Copy, ExternalLink, History } from 'lucide-react';
import { api, errMsg } from '@/lib/api';
import { Shell, Spinner, ErrorBox, StatusBadge, Modal, qc, useToast, fmtDate, useMe } from '@/components/ui';
import type { SiteDoc } from '@walletz/site-engine';

const TABS = ['Visão geral', 'Publicação', 'Aprovação', 'Domínios', 'SEO', 'Indicadores', 'Versões'] as const;

export default function SitePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params); const toast = useToast(); const { data: me } = useMe(); const [tab, setTab] = useState<(typeof TABS)[number]>('Visão geral');
  const site = useQuery({ queryKey: ['site', id], queryFn: () => api(`/sites/${id}`) });
  const inv = () => { qc.invalidateQueries({ queryKey: ['site', id] }); qc.invalidateQueries({ queryKey: ['deps', id] }); qc.invalidateQueries({ queryKey: ['appr', id] }); qc.invalidateQueries({ queryKey: ['sites'] }); };
  const m = (fn: () => Promise<any>, ok: string, after?: (r: any) => void) => useMutation({ mutationFn: fn, onSuccess: (r) => { toast('ok', ok); inv(); after?.(r); }, onError: (e) => toast('err', errMsg(e)) });
  const isClient = me?.role === 'CLIENT';
  if (site.isLoading) return <Shell title="Site"><Spinner /></Shell>;
  if (site.error) return <Shell title="Site"><ErrorBox error={site.error} /></Shell>;
  const s = site.data.site; const doc: SiteDoc = site.data.doc;
  return (
    <Shell title={s.name} actions={<>{!isClient && <Link className="btn btn-primary" href={`/editor/${id}`}>Abrir editor</Link>}</>}>
      <div className="mb-6 flex flex-wrap items-center gap-3"><StatusBadge status={s.status} /><span className="text-sm text-muted-foreground">Cliente: {s.client?.tradeName ?? s.client?.legalName} · versão {s.version}{site.data.publishedVersion ? ` · no ar: v${site.data.publishedVersion}` : ''}</span>
        {site.data.publishedUrl && <a className="inline-flex items-center gap-1 text-sm text-neural-cyan hover:underline" href={site.data.publishedUrl} target="_blank" rel="noreferrer">{site.data.publishedUrl}<ExternalLink className="h-3 w-3" /></a>}</div>
      <div role="tablist" className="mb-6 flex flex-wrap gap-2">{TABS.filter((t) => !(isClient && ['Publicação', 'Domínios', 'Versões'].includes(t))).map((t) => <button key={t} role="tab" aria-selected={tab === t} onClick={() => setTab(t)} className={`badge min-h-[36px] px-4 text-sm ${tab === t ? 'border-primary bg-primary/15' : 'border-border text-muted-foreground'}`}>{t}</button>)}</div>
      {tab === 'Visão geral' && <Overview id={id} doc={doc} site={site.data} />}
      {tab === 'Publicação' && <Publish id={id} site={site.data} m={m} />}
      {tab === 'Aprovação' && <Approval id={id} site={site.data} m={m} role={me?.role ?? ''} />}
      {tab === 'Domínios' && <Domains id={id} />}
      {tab === 'SEO' && <Checks id={id} />}
      {tab === 'Indicadores' && <Metrics id={id} />}
      {tab === 'Versões' && <Versions id={id} m={m} />}
    </Shell>
  );
}

function Overview({ id, doc, site }: any) {
  const { data: pv } = useQuery({ queryKey: ['pv', id, site.hash], queryFn: () => api(`/sites/${id}/preview-token`, { method: 'POST' }) });
  return (
    <div className="grid gap-6 lg:grid-cols-[2fr_1fr]">
      <div className="card overflow-hidden"><div className="flex items-center justify-between border-b border-border px-4 py-2 text-sm"><span>Pré-visualização privada (não indexável)</span>{pv && <a className="text-primary hover:underline" href={pv.base} target="_blank" rel="noreferrer">Abrir em nova aba</a>}</div>
        {pv ? <iframe title="Pré-visualização do site" src={pv.base} className="h-[560px] w-full bg-white" /> : <Spinner />}</div>
      <div className="space-y-4"><div className="card p-4 text-sm"><h2 className="mb-2 font-display font-bold">Pendências de conteúdo</h2>{doc.pendencies?.length ? <ul className="list-disc space-y-1 pl-5 text-neural-warning">{doc.pendencies.map((p: string) => <li key={p}>{p}</li>)}</ul> : <p className="text-muted-foreground">Nenhuma pendência registrada.</p>}</div>
        <div className="card p-4 text-sm"><h2 className="mb-2 font-display font-bold">Estrutura</h2><ul className="space-y-1">{doc.pages.map((p: any) => <li key={p.id} className="flex justify-between"><span>{p.title}</span><span className="text-muted-foreground">/{p.slug} · {p.sections.length} seções</span></li>)}</ul></div></div>
    </div>
  );
}

function Publish({ id, site, m }: any) {
  const deps = useQuery({ queryKey: ['deps', id], queryFn: () => api<any[]>(`/sites/${id}/deployments`) });
  const pub = m(() => api(`/sites/${id}/publish`, { method: 'POST' }), 'Publicado e verificado em homologação');
  const unpub = m(() => api(`/sites/${id}/unpublish`, { method: 'POST' }), 'Site despublicado');
  const toast = useToast();
  const doRollback = async (depId: string) => { try { await api(`/sites/${id}/deployments/${depId}/rollback`, { method: 'POST' }); toast('ok', 'Rollback aplicado e verificado'); qc.invalidateQueries({ queryKey: ['deps', id] }); qc.invalidateQueries({ queryKey: ['site', id] }); } catch (e) { toast('err', errMsg(e)); } };
  return (
    <div className="space-y-4">
      <div className="card flex flex-wrap items-center gap-3 p-4"><button className="btn btn-primary" disabled={pub.isPending || !site.approved} onClick={() => pub.mutate()}><Rocket className="h-4 w-4" />{pub.isPending ? 'Publicando…' : 'Publicar em homologação'}</button>
        <button className="btn btn-danger" disabled={unpub.isPending || !site.publishedUrl} onClick={() => unpub.mutate()}><EyeOff className="h-4 w-4" />Despublicar</button>
        {!site.approved && <span className="text-sm text-neural-warning">A versão {site.site.version} ainda não está aprovada — aprove na aba Aprovação.</span>}
        <p className="basis-full text-xs text-muted-foreground">Destino: hospedagem de homologação local (HTTP). HTTPS e domínio próprio exigem um destino externo autorizado, ainda não configurado. O site só passa a "Publicado" após a verificação HTTP real do endereço.</p></div>
      {deps.isLoading ? <Spinner /> : <div className="card divide-y divide-border">{!deps.data?.length ? <p className="p-4 text-sm text-muted-foreground">Nenhuma publicação ainda.</p> : deps.data.map((d) => (
        <details key={d.id} className="px-4 py-3 text-sm"><summary className="flex cursor-pointer flex-wrap items-center gap-3"><span className={`badge ${d.status === 'PUBLISHED' ? 'border-neural-success/40 text-neural-success' : d.status === 'FAILED' ? 'border-neural-danger/40 text-neural-danger' : 'border-border text-muted-foreground'}`}>{d.status}{d.isCurrent ? ' · atual' : ''}</span><span>v{d.versionNumber}</span><span className="text-muted-foreground">{fmtDate(d.createdAt)}</span>{d.verifiedStatus && <span className="text-neural-success">HTTP {d.verifiedStatus}</span>}
          {['SUPERSEDED', 'UNPUBLISHED'].includes(d.status) && <button type="button" className="btn btn-ghost ml-auto" onClick={(e) => { e.preventDefault(); doRollback(d.id); }}><RotateCcw className="h-4 w-4" />Restaurar esta</button>}</summary>
          <div className="mt-2 space-y-1 text-xs text-muted-foreground">{d.error && <p className="text-neural-danger">{d.error}</p>}<p>{d.fileCount} arquivos · {d.buildBytes} bytes · build {d.buildMs ?? '—'} ms</p>{d.logs.map((l: any) => <p key={l.id}>[{l.level}] {l.message}</p>)}</div></details>))}</div>}
    </div>
  );
}

function Approval({ id, site, m, role }: any) {
  const toast = useToast(); const list = useQuery({ queryKey: ['appr', id], queryFn: () => api<any[]>(`/sites/${id}/approvals`) }); const [link, setLink] = useState('');
  const req = m(() => api(`/sites/${id}/approvals`, { body: { validDays: 14 } }), 'Link de revisão gerado', (r: any) => setLink(r.reviewUrl));
  const internal = m(() => api(`/sites/${id}/approvals/internal`, { method: 'POST' }), 'Versão aprovada internamente');
  const can = ['SUPER_ADMIN', 'AGENCY_ADMIN', 'REVIEWER'].includes(role);
  return (
    <div className="space-y-4"><div className="card flex flex-wrap items-center gap-3 p-4">
      {role !== 'CLIENT' && <button className="btn btn-primary" onClick={() => req.mutate()} disabled={req.isPending}><Link2 className="h-4 w-4" />Gerar link para o cliente</button>}
      {can && <button className="btn btn-ghost" onClick={() => internal.mutate()} disabled={internal.isPending}><ShieldCheck className="h-4 w-4" />Aprovar internamente</button>}
      <span className="text-sm text-muted-foreground">Aprovação vinculada à versão {site.site.version}. Qualquer alteração material invalida a aprovação.</span>
      {link && <div className="basis-full rounded-lg border border-border bg-surface-2 p-3 text-xs break-all"><div className="mb-1 font-semibold">Link privado (válido por 14 dias — exibido apenas agora):</div>{link} <button className="ml-2 inline-flex items-center gap-1 text-primary" onClick={() => { navigator.clipboard.writeText(link); toast('ok', 'Link copiado'); }}><Copy className="h-3 w-3" />Copiar</button></div>}</div>
      <div className="card divide-y divide-border">{list.data?.length ? list.data.map((a) => (<div key={a.id} className="space-y-1 px-4 py-3 text-sm"><div className="flex flex-wrap items-center gap-3"><span className="badge border-border">{a.status}</span><span>versão {a.versionNumber}</span><span className="text-muted-foreground">{fmtDate(a.createdAt)} · expira {fmtDate(a.expiresAt)}</span>{a.decidedBy && <span>por {a.decidedBy}</span>}{a.status === 'PENDING' && <button className="btn btn-danger ml-auto" onClick={async () => { try { await api(`/approvals/${a.id}/revoke`, { method: 'POST' }); toast('ok', 'Link revogado'); qc.invalidateQueries({ queryKey: ['appr', id] }); } catch (e) { toast('err', errMsg(e)); } }}>Revogar</button>}</div>{a.comments.map((c: any) => <p key={c.id} className="text-xs text-muted-foreground"><b>{c.author}:</b> {c.text}</p>)}</div>)) : <p className="p-4 text-sm text-muted-foreground">Nenhuma solicitação de aprovação.</p>}</div></div>
  );
}

function Domains({ id }: { id: string }) {
  const toast = useToast(); const [host, setHost] = useState(''); const [last, setLast] = useState<any>(null);
  const list = useQuery({ queryKey: ['doms', id], queryFn: () => api<any[]>(`/sites/${id}/domains`) });
  return (
    <div className="space-y-4"><form className="card flex flex-wrap items-end gap-3 p-4" onSubmit={async (e) => { e.preventDefault(); try { setLast(await api(`/sites/${id}/domains`, { body: { hostname: host } })); setHost(''); qc.invalidateQueries({ queryKey: ['doms', id] }); } catch (er) { toast('err', errMsg(er)); } }}>
      <div className="min-w-[260px] flex-1"><label className="label" htmlFor="host">Domínio personalizado</label><input id="host" className="field" placeholder="www.empresa.com.br" value={host} onChange={(e) => setHost(e.target.value)} /></div><button className="btn btn-primary">Adicionar domínio</button>
      <p className="basis-full text-xs text-muted-foreground">A Walletz não registra domínios nem altera DNS. Você receberá o registro TXT para provar a propriedade.</p></form>
      {last && <div className="card p-4 text-sm"><b>Instruções DNS</b><p className="mt-1 text-muted-foreground">{last.note}</p><code className="mt-2 block break-all rounded bg-surface-2 p-2 text-xs">{last.dns[0].type} {last.dns[0].name} = {last.dns[0].value}</code></div>}
      <div className="card divide-y divide-border">{list.data?.length ? list.data.map((d) => (<div key={d.id} className="flex flex-wrap items-center gap-3 px-4 py-3 text-sm"><b>{d.hostname}</b><span className={`badge ${d.status === 'VERIFIED' ? 'border-neural-success/40 text-neural-success' : 'border-neural-warning/40 text-neural-warning'}`}>{d.status === 'VERIFIED' ? 'Verificado' : 'Pendente'}</span><span className="text-xs text-muted-foreground">TXT: {d.verifyToken}</span>
        <button className="btn btn-ghost ml-auto" onClick={async () => { try { const r = await api(`/domains/${d.id}/verify`, { method: 'POST' }); toast(r.verified ? 'ok' : 'err', r.detail); qc.invalidateQueries({ queryKey: ['doms', id] }); } catch (er) { toast('err', errMsg(er)); } }}>Verificar DNS</button></div>)) : <p className="p-4 text-sm text-muted-foreground">Nenhum domínio vinculado.</p>}</div></div>
  );
}

function Checks({ id }: { id: string }) {
  const { data, isLoading } = useQuery({ queryKey: ['checks', id], queryFn: () => api(`/sites/${id}/checks`) });
  if (isLoading) return <Spinner />;
  return (<div className="space-y-4"><div className={`card p-4 text-sm ${data.ok ? 'border-neural-success/50' : 'border-neural-warning/50'}`}>{data.ok ? 'Checklist aprovado: nenhum erro bloqueante.' : 'Há itens a corrigir antes de publicar.'}</div>
    <div className="card divide-y divide-border">{[...data.seo.map((i: any) => `${i.level === 'erro' ? '❌' : '⚠️'} ${i.page}: ${i.message}`), ...data.brokenLinks.map((l: string) => `❌ Link quebrado — ${l}`), ...data.warnings.map((w: string) => `⚠️ ${w}`)].map((t: string, i: number) => <p key={i} className="px-4 py-2 text-sm">{t}</p>)}{!data.seo.length && !data.brokenLinks.length && !data.warnings.length && <p className="p-4 text-sm text-muted-foreground">Sem apontamentos de SEO, links ou WhatsApp.</p>}</div></div>);
}

function Metrics({ id }: { id: string }) {
  const { data, isLoading } = useQuery({ queryKey: ['an', id], queryFn: () => api(`/sites/${id}/analytics`) });
  if (isLoading) return <Spinner />;
  const k = [['Visitas (30 dias)', data.pageViews], ['Cliques no WhatsApp', data.whatsappClicks], ['Cliques em telefone', data.phoneClicks], ['Cliques em redes sociais', data.socialClicks], ['Formulários confirmados', data.formsConfirmed]];
  return (<div className="space-y-4"><div className="grid grid-cols-2 gap-3 md:grid-cols-5">{k.map(([l, v]) => <div key={l as string} className="card p-4"><div className="text-xs text-muted-foreground">{l}</div><div className="font-display text-2xl font-bold">{v}</div></div>)}</div><p className="text-xs text-muted-foreground">{data.note}</p>
    <div className="grid gap-4 md:grid-cols-3">{[['Páginas', data.topPages.map((p: any) => [p.path ?? '/', p.views])], ['Dispositivos', data.devices.map((p: any) => [p.device ?? '—', p.views])], ['Origem', data.referrers.map((p: any) => [p.referrer, p.views])]].map(([t, rows]: any) => <div key={t} className="card p-4 text-sm"><h3 className="mb-2 font-semibold">{t}</h3>{rows.length ? rows.map((r: any) => <div key={r[0]} className="flex justify-between"><span>{r[0]}</span><span>{r[1]}</span></div>) : <p className="text-muted-foreground">Sem dados.</p>}</div>)}</div></div>);
}

function Versions({ id, m }: any) {
  const toast = useToast(); const list = useQuery({ queryKey: ['vers', id], queryFn: () => api<any[]>(`/sites/${id}/versions`) }); const [diff, setDiff] = useState<any>(null);
  const restore = (n: number) => m(() => api(`/sites/${id}/versions/${n}/restore`, { method: 'POST' }), `Versão ${n} restaurada como nova versão`, () => qc.invalidateQueries({ queryKey: ['vers', id] }));
  const R = ({ n }: { n: number }) => { const r = restore(n); return <button className="btn btn-ghost" onClick={() => r.mutate()}><RotateCcw className="h-4 w-4" />Restaurar</button>; };
  return (<div className="card divide-y divide-border">{list.data?.map((v, i) => (<div key={v.number} className="flex flex-wrap items-center gap-3 px-4 py-3 text-sm"><History className="h-4 w-4 text-muted-foreground" /><b>v{v.number}</b><span className="badge border-border">{v.source}</span><span className="text-muted-foreground">{v.note ?? ''} · {fmtDate(v.createdAt)}</span>
    <span className="ml-auto flex gap-2">{list.data![i + 1] && <button className="btn btn-ghost" onClick={async () => { try { setDiff(await api(`/sites/${id}/diff?from=${list.data![i + 1].number}&to=${v.number}`)); } catch (e) { toast('err', errMsg(e)); } }}>Comparar com anterior</button>}{i > 0 && <R n={v.number} />}</span></div>))}
    {diff && <Modal title={`Alterações v${diff.from} → v${diff.to}`} onClose={() => setDiff(null)}>{diff.changes.length ? <ul className="space-y-1 text-sm">{diff.changes.map((c: any, i: number) => <li key={i}><span className={`badge mr-2 ${c.change === 'removido' ? 'border-neural-danger/40 text-neural-danger' : c.change === 'adicionado' ? 'border-neural-success/40 text-neural-success' : 'border-neural-warning/40 text-neural-warning'}`}>{c.change}</span>{c.item}</li>)}</ul> : <p className="text-sm">Sem diferenças.</p>}</Modal>}</div>);
}
