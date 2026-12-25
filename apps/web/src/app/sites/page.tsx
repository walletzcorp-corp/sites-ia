'use client';
import { Suspense, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { useQuery } from '@tanstack/react-query';
import Link from 'next/link';
import { Globe } from 'lucide-react';
import { api } from '@/lib/api';
import { Shell, Spinner, ErrorBox, Empty, STATUS, useMe, STAFF_ROLES } from '@/components/ui';
import { SiteCard } from '@/components/site-card';

function List() {
  const sp = useSearchParams(); const [status, setStatus] = useState(sp.get('status') ?? ''); const [q, setQ] = useState(''); const { data: me } = useMe();
  const { data, isLoading, error } = useQuery({ queryKey: ['sites', status, q], queryFn: () => api<any[]>(`/sites?${new URLSearchParams({ ...(status ? { status } : {}), ...(q ? { q } : {}) })}`) });
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-3"><input className="field max-w-xs" placeholder="Buscar site…" aria-label="Buscar site" value={q} onChange={(e) => setQ(e.target.value)} />
        <select className="field max-w-[220px]" aria-label="Filtrar por status" value={status} onChange={(e) => setStatus(e.target.value)}><option value="">Todos os status</option>{Object.entries(STATUS).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}</select></div>
      {isLoading ? <Spinner /> : error ? <ErrorBox error={error} /> : !data?.length ? <Empty icon={<Globe className="h-8 w-8" />} title="Nenhum site encontrado" hint="Ajuste os filtros ou crie um novo site." action={me && STAFF_ROLES.includes(me.role) ? <Link className="btn btn-primary" href="/sites/novo">Criar site</Link> : undefined} /> : <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">{data.map((s) => <SiteCard key={s.id} s={s} />)}</div>}
    </div>
  );
}
export default function Sites() { return <Shell title="Meus sites" actions={<Link className="btn btn-primary" href="/sites/novo">Criar site</Link>}><Suspense fallback={<Spinner />}><List /></Suspense></Shell>; }
