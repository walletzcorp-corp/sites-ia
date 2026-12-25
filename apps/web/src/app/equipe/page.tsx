'use client';
import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { api, errMsg } from '@/lib/api';
import { Shell, Spinner, Modal, qc, useToast, fmtDate } from '@/components/ui';

const ROLES = [['AGENCY_ADMIN', 'Administrador da agência'], ['EDITOR', 'Designer / Editor'], ['REVIEWER', 'Revisor'], ['PUBLISHER', 'Publicador'], ['CLIENT', 'Cliente']];
export default function Equipe() {
  const toast = useToast(); const { data, isLoading } = useQuery({ queryKey: ['team'], queryFn: () => api<any[]>('/team') }); const clients = useQuery({ queryKey: ['clients', '', ''], queryFn: () => api<any[]>('/clients') });
  const [open, setOpen] = useState(false); const [f, setF] = useState({ name: '', email: '', password: '', role: 'EDITOR', clientId: '' });
  const set = (k: string) => (e: any) => setF({ ...f, [k]: e.target.value });
  const patch = async (id: string, body: object) => { try { await api(`/team/${id}`, { method: 'PATCH', body }); toast('ok', 'Usuário atualizado'); qc.invalidateQueries({ queryKey: ['team'] }); } catch (e) { toast('err', errMsg(e)); } };
  return (
    <Shell title="Equipe" actions={<button className="btn btn-primary" onClick={() => setOpen(true)}>Novo usuário</button>}>
      {isLoading ? <Spinner /> : <div className="card overflow-x-auto"><table className="w-full text-sm"><thead className="text-left text-xs text-muted-foreground"><tr>{['Nome', 'E-mail', 'Papel', 'Último acesso', 'Situação'].map((h) => <th key={h} className="px-4 py-3">{h}</th>)}</tr></thead><tbody className="divide-y divide-border">{data!.map((u) => (
        <tr key={u.id} className={u.active ? '' : 'opacity-60'}><td className="px-4 py-3 font-semibold">{u.name}</td><td className="px-4 py-3">{u.email}</td><td className="px-4 py-3"><select className="field max-w-[220px]" aria-label={`Papel de ${u.name}`} value={u.role} onChange={(e) => patch(u.id, { role: e.target.value })}>{[...ROLES, ['SUPER_ADMIN', 'Super admin']].map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></td><td className="px-4 py-3">{fmtDate(u.lastLoginAt)}</td><td className="px-4 py-3"><button className="btn btn-ghost" onClick={() => patch(u.id, { active: !u.active })}>{u.active ? 'Desativar' : 'Reativar'}</button></td></tr>))}</tbody></table></div>}
      {open && <Modal title="Novo usuário" onClose={() => setOpen(false)}><form className="space-y-3" onSubmit={async (e) => { e.preventDefault(); try { await api('/team', { body: { ...f, clientId: f.role === 'CLIENT' ? f.clientId : undefined } }); toast('ok', 'Usuário criado'); setOpen(false); qc.invalidateQueries({ queryKey: ['team'] }); } catch (er) { toast('err', errMsg(er)); } }}>
        <div><label className="label" htmlFor="u1">Nome</label><input id="u1" className="field" required value={f.name} onChange={set('name')} /></div><div><label className="label" htmlFor="u2">E-mail</label><input id="u2" type="email" className="field" required value={f.email} onChange={set('email')} /></div>
        <div><label className="label" htmlFor="u3">Senha inicial (mín. 10, letras e números)</label><input id="u3" type="password" autoComplete="new-password" className="field" required value={f.password} onChange={set('password')} /></div>
        <div><label className="label" htmlFor="u4">Papel</label><select id="u4" className="field" value={f.role} onChange={set('role')}>{ROLES.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></div>
        {f.role === 'CLIENT' && <div><label className="label" htmlFor="u5">Cliente vinculado</label><select id="u5" className="field" required value={f.clientId} onChange={set('clientId')}><option value="">Selecione…</option>{clients.data?.map((c) => <option key={c.id} value={c.id}>{c.tradeName ?? c.legalName}</option>)}</select></div>}
        <div className="flex justify-end gap-2"><button type="button" className="btn btn-ghost" onClick={() => setOpen(false)}>Cancelar</button><button className="btn btn-primary">Criar</button></div></form></Modal>}
    </Shell>
  );
}
