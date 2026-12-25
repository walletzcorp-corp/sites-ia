'use client';
import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Inbox } from 'lucide-react';
import { API, api, errMsg, session } from '@/lib/api';
import { Shell, Spinner, Empty, qc, useToast, fmtDate, useMe, STAFF_ROLES } from '@/components/ui';

const ST: Record<string, string> = { NEW: 'Novo', IN_PROGRESS: 'Em atendimento', DONE: 'Concluído', SPAM: 'Spam' };
export default function Contatos() {
  const toast = useToast(); const { data: me } = useMe(); const [status, setStatus] = useState(''); const [q, setQ] = useState(''); const staff = me ? STAFF_ROLES.includes(me.role) : false;
  const { data, isLoading } = useQuery({ queryKey: ['contacts', status, q], queryFn: () => api<any[]>(`/contacts?${new URLSearchParams({ ...(status ? { status } : {}), ...(q ? { q } : {}) })}`) });
  const team = useQuery({ queryKey: ['team'], queryFn: () => api<any[]>('/team'), enabled: me?.role === 'AGENCY_ADMIN' || me?.role === 'SUPER_ADMIN' });
  const patch = async (id: string, body: object) => { try { await api(`/contacts/${id}`, { method: 'PATCH', body }); qc.invalidateQueries({ queryKey: ['contacts'] }); } catch (e) { toast('err', errMsg(e)); } };
  const exp = async () => { const r = await fetch(`${API}/contacts-export`, { headers: { Authorization: `Bearer ${session.token}` } }); if (!r.ok) return toast('err', 'Falha ao exportar'); const u = URL.createObjectURL(await r.blob()); const a = document.createElement('a'); a.href = u; a.download = 'contatos.csv'; a.click(); URL.revokeObjectURL(u); };
  return (
    <Shell title="Formulários e contatos" actions={staff ? <button className="btn btn-ghost" onClick={exp}>Exportar CSV</button> : null}>
      <div className="mb-4 flex flex-wrap gap-3"><input className="field max-w-xs" aria-label="Buscar contato" placeholder="Buscar nome, e-mail, telefone…" value={q} onChange={(e) => setQ(e.target.value)} /><select className="field max-w-[200px]" aria-label="Status" value={status} onChange={(e) => setStatus(e.target.value)}><option value="">Todos</option>{Object.entries(ST).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></div>
      {isLoading ? <Spinner /> : !data?.length ? <Empty icon={<Inbox className="h-8 w-8" />} title="Nenhum contato recebido" hint="Os envios dos formulários dos sites publicados aparecem aqui assim que são registrados." /> : (
        <div className="space-y-3">{data.map((c) => (<div key={c.id} className="card space-y-2 p-4 text-sm"><div className="flex flex-wrap items-center gap-3"><b>{c.name ?? 'Sem nome'}</b><span className="text-muted-foreground">{c.phone} {c.email}</span><span className="text-xs text-muted-foreground">{fmtDate(c.createdAt)} · {c.page ?? '/'}</span>
          {staff && <select className="field ml-auto max-w-[180px]" aria-label="Alterar status" value={c.status} onChange={(e) => patch(c.id, { status: e.target.value })}>{Object.entries(ST).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select>}</div>
          {c.service && <div><span className="text-muted-foreground">Serviço:</span> {c.service}</div>}{c.message && <p className="whitespace-pre-wrap">{c.message}</p>}
          {staff && <div className="flex flex-wrap gap-2">{team.data && <select className="field max-w-[200px]" aria-label="Responsável" value={c.assigneeId ?? ''} onChange={(e) => patch(c.id, { assigneeId: e.target.value || null })}><option value="">Sem responsável</option>{team.data.map((u) => <option key={u.id} value={u.id}>{u.name}</option>)}</select>}<input className="field min-w-[220px] flex-1" aria-label="Observação" placeholder="Observação interna" defaultValue={c.notes ?? ''} onBlur={(e) => e.target.value !== (c.notes ?? '') && patch(c.id, { notes: e.target.value })} /></div>}</div>))}</div>)}
    </Shell>
  );
}
