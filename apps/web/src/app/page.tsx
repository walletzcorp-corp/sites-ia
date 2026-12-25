'use client';
import Link from 'next/link';
import { useQuery } from '@tanstack/react-query';
import { Users, Globe, CheckCircle2, Hammer, Clock, AlertTriangle, Link2Off, Rocket, Inbox, Eye, Target, Sparkles, Banknote, PlusCircle, UserPlus } from 'lucide-react';
import { api } from '@/lib/api';
import { Shell, Spinner, ErrorBox, StatusBadge, Empty, fmtDate, brl, useMe, STAFF_ROLES } from '@/components/ui';
import { SiteCard } from '@/components/site-card';

export default function Home() {
  const { data: me } = useMe();
  const d = useQuery({ queryKey: ['dash'], queryFn: () => api('/dashboard') });
  const sites = useQuery({ queryKey: ['sites', 'recent'], queryFn: () => api<any[]>('/sites') });
  const staff = me ? STAFF_ROLES.includes(me.role) : false;
  const kpis = d.data ? [
    ...(staff ? [{ l: 'Clientes', v: d.data.clients, i: Users, h: '/clientes' }] : []),
    { l: 'Sites', v: d.data.sites, i: Globe, h: '/sites' }, { l: 'Publicados', v: d.data.published, i: CheckCircle2, h: '/sites?status=PUBLISHED' },
    { l: 'Em desenvolvimento', v: d.data.inDevelopment, i: Hammer, h: '/sites?status=DRAFT' }, { l: 'Aguardando aprovação', v: d.data.awaitingApproval, i: Clock, h: '/sites?status=AWAITING_APPROVAL' },
    { l: 'Com falhas', v: d.data.failed, i: AlertTriangle, h: '/sites?status=FAILED' }, { l: 'Sem domínio verificado', v: d.data.withoutDomain, i: Link2Off, h: '/sites?status=PUBLISHED' },
    { l: 'Publicações', v: d.data.deployments, i: Rocket, h: '/sites' }, { l: 'Contatos recebidos', v: d.data.contacts, i: Inbox, h: '/contatos' },
    { l: 'Visitas registradas', v: d.data.visits, i: Eye, h: '/sites' }, { l: 'Conversões confirmadas', v: d.data.conversions, i: Target, h: '/contatos' },
    ...(staff ? [{ l: 'Gerações de IA no mês', v: d.data.ai.generations, i: Sparkles, h: '/configuracoes', sub: `${d.data.ai.inputTokens + d.data.ai.outputTokens} tokens · custo não informado pelo provedor` }, { l: 'Receita recorrente cadastrada', v: brl(d.data.recurringRevenueCents), i: Banknote, h: '/clientes' }] : []),
  ] : [];
  return (
    <Shell title="Visão geral" actions={staff ? <><Link className="btn btn-ghost" href="/clientes?novo=1"><UserPlus className="h-4 w-4" />Cadastrar cliente</Link><Link className="btn btn-primary" href="/sites/novo"><PlusCircle className="h-4 w-4" />Criar novo site</Link></> : null}>
      {d.isLoading ? <Spinner /> : d.error ? <ErrorBox error={d.error} /> : (
        <div className="space-y-8">
          <section aria-label="Indicadores" className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-4">
            {kpis.map((k: any) => (
              <Link key={k.l} href={k.h} className="card group p-4 transition hover:border-primary/60 hover:shadow-[0_0_20px_hsl(var(--neural-violet)/0.15)]">
                <div className="flex items-center justify-between text-muted-foreground"><span className="text-xs font-semibold">{k.l}</span><k.i className="h-4 w-4 group-hover:text-primary" /></div>
                <div className="mt-2 font-display text-2xl font-bold">{k.v}</div>{k.sub && <div className="mt-1 text-[11px] text-muted-foreground">{k.sub}</div>}
              </Link>
            ))}
          </section>
          <section>
            <div className="mb-3 flex items-center justify-between"><h2 className="font-display text-base font-bold">Sites recentes</h2><Link href="/sites" className="text-sm text-primary hover:underline">Ver todos</Link></div>
            {sites.isLoading ? <Spinner /> : !sites.data?.length ? <Empty icon={<Globe className="h-8 w-8" />} title="Nenhum site ainda" hint="Cadastre um cliente e crie o primeiro site em poucos minutos." action={staff ? <Link className="btn btn-primary" href="/sites/novo">Criar site</Link> : undefined} /> : (
              <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">{sites.data.slice(0, 6).map((s) => <SiteCard key={s.id} s={s} />)}</div>)}
          </section>
          <section>
            <h2 className="mb-3 font-display text-base font-bold">Atividades recentes</h2>
            <div className="card divide-y divide-border">{d.data.recent.length ? d.data.recent.map((r: any) => (<div key={r.id} className="flex items-center justify-between px-4 py-2.5 text-sm"><span><code className="text-primary">{r.action}</code> <span className="text-muted-foreground">{r.entity}</span></span><span className="text-xs text-muted-foreground">{fmtDate(r.at)}</span></div>)) : <p className="p-4 text-sm text-muted-foreground">Sem atividades registradas.</p>}</div>
          </section>
        </div>)}
    </Shell>
  );
}

