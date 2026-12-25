'use client';
import { useQuery } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { Shell, Spinner, fmtDate } from '@/components/ui';

export default function Auditoria() {
  const { data, isLoading } = useQuery({ queryKey: ['audit'], queryFn: () => api<any[]>('/audit?limit=300') });
  return (<Shell title="Administração · Auditoria">{isLoading ? <Spinner /> : <div className="card overflow-x-auto"><table className="w-full text-sm"><thead className="text-left text-xs text-muted-foreground"><tr>{['Data', 'Ação', 'Entidade', 'Usuário', 'Rastreio'].map((h) => <th key={h} className="px-4 py-3">{h}</th>)}</tr></thead><tbody className="divide-y divide-border">{data!.map((a) => <tr key={a.id}><td className="whitespace-nowrap px-4 py-2">{fmtDate(a.createdAt)}</td><td className="px-4 py-2"><code className="text-primary">{a.action}</code></td><td className="px-4 py-2">{a.entity} <span className="text-xs text-muted-foreground">{a.entityId?.slice(0, 8)}</span></td><td className="px-4 py-2 text-xs">{a.userId?.slice(0, 8) ?? 'externo'}</td><td className="px-4 py-2 text-xs text-muted-foreground">{a.traceId?.slice(0, 8)}</td></tr>)}</tbody></table></div>}</Shell>);
}
