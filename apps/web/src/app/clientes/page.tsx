'use client';
import { Suspense, useEffect, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { useMutation, useQuery } from '@tanstack/react-query';
import { Users } from 'lucide-react';
import { api, errMsg } from '@/lib/api';
import { Shell, Spinner, ErrorBox, Empty, Modal, qc, useToast, fmtDate } from '@/components/ui';

const EMPTY = { personType: 'PJ', legalName: '', tradeName: '', document: '', segment: '', contactName: '', phone: '', whatsapp: '', email: '', address: '', city: '', state: '', website: '', hours: '', notes: '', planKey: '', contractValue: '' };

function ClientForm({ initial, onClose }: { initial?: any; onClose: () => void }) {
  const toast = useToast(); const [f, setF] = useState<any>(initial ? { ...EMPTY, ...Object.fromEntries(Object.entries(initial).map(([k, v]) => [k, v ?? ''])), contractValue: initial.contractValueCents ? (initial.contractValueCents / 100).toFixed(2) : '' } : EMPTY);
  const set = (k: string) => (e: any) => setF((s: any) => ({ ...s, [k]: e.target.value }));
  const save = useMutation({
    mutationFn: () => { const body: any = {}; for (const k of Object.keys(EMPTY)) if (f[k] !== '' && k !== 'contractValue') body[k] = f[k]; if (f.contractValue !== '') body.contractValueCents = Math.round(parseFloat(String(f.contractValue).replace(',', '.')) * 100); return initial ? api(`/clients/${initial.id}`, { method: 'PATCH', body }) : api('/clients', { body }); },
    onSuccess: () => { toast('ok', initial ? 'Cliente atualizado' : 'Cliente cadastrado'); qc.invalidateQueries({ queryKey: ['clients'] }); onClose(); }, onError: (e) => toast('err', errMsg(e)),
  });
  const F = (k: string, label: string, p: any = {}) => <div className={p.full ? 'sm:col-span-2' : ''}><label className="label" htmlFor={`c-${k}`}>{label}</label><input id={`c-${k}`} className="field" value={f[k]} onChange={set(k)} {...p} /></div>;
  return (
    <Modal title={initial ? 'Editar cliente' : 'Novo cliente'} onClose={onClose} wide>
      <form onSubmit={(e) => { e.preventDefault(); save.mutate(); }} className="grid gap-3 sm:grid-cols-2">
        <div><label className="label" htmlFor="c-pt">Tipo</label><select id="c-pt" className="field" value={f.personType} onChange={set('personType')}><option value="PJ">Pessoa jurídica</option><option value="PF">Pessoa física</option></select></div>
        {F('document', f.personType === 'PF' ? 'CPF (opcional)' : 'CNPJ (opcional)')}
        {F('legalName', f.personType === 'PF' ? 'Nome completo *' : 'Razão social *', { required: true })}{F('tradeName', 'Nome fantasia')}
        {F('segment', 'Segmento')}{F('contactName', 'Responsável')}{F('phone', 'Telefone')}{F('whatsapp', 'WhatsApp')}{F('email', 'E-mail', { type: 'email' })}{F('website', 'Site atual', { placeholder: 'https://' })}
        {F('address', 'Endereço', { full: true })}{F('city', 'Cidade')}{F('state', 'UF', { maxLength: 2 })}{F('hours', 'Horário de funcionamento', { full: true })}
        {F('planKey', 'Plano contratado')}{F('contractValue', 'Valor contratado (R$/mês)', { inputMode: 'decimal' })}
        <div className="sm:col-span-2"><label className="label" htmlFor="c-n">Observações</label><textarea id="c-n" className="field" value={f.notes} onChange={set('notes')} /></div>
        <div className="flex justify-end gap-2 sm:col-span-2"><button type="button" className="btn btn-ghost" onClick={onClose}>Cancelar</button><button className="btn btn-primary" disabled={save.isPending}>{save.isPending ? 'Salvando…' : 'Salvar'}</button></div>
      </form>
    </Modal>
  );
}

function List() {
  const sp = useSearchParams(); const toast = useToast(); const [q, setQ] = useState(''); const [status, setStatus] = useState(''); const [edit, setEdit] = useState<any>(null);
  useEffect(() => { if (sp.get('novo')) setEdit({}); }, [sp]);
  const { data, isLoading, error } = useQuery({ queryKey: ['clients', q, status], queryFn: () => api<any[]>(`/clients?${new URLSearchParams({ ...(q ? { q } : {}), ...(status ? { status } : {}) })}`) });
  const toggle = useMutation({ mutationFn: (c: any) => api(`/clients/${c.id}/${c.archivedAt ? 'reactivate' : 'archive'}`, { method: 'POST' }), onSuccess: () => { toast('ok', 'Cliente atualizado'); qc.invalidateQueries({ queryKey: ['clients'] }); }, onError: (e) => toast('err', errMsg(e)) });
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-3"><input className="field max-w-xs" placeholder="Buscar cliente…" aria-label="Buscar cliente" value={q} onChange={(e) => setQ(e.target.value)} />
        <select className="field max-w-[200px]" aria-label="Situação" value={status} onChange={(e) => setStatus(e.target.value)}><option value="">Ativos</option><option value="archived">Arquivados</option><option value="all">Todos</option></select>
        <button className="btn btn-primary ml-auto" onClick={() => setEdit({})}>Novo cliente</button></div>
      {isLoading ? <Spinner /> : error ? <ErrorBox error={error} /> : !data?.length ? <Empty icon={<Users className="h-8 w-8" />} title="Nenhum cliente" hint="Cadastre o primeiro cliente para começar a criar sites." action={<button className="btn btn-primary" onClick={() => setEdit({})}>Novo cliente</button>} /> : (
        <div className="card overflow-x-auto"><table className="w-full text-sm"><thead className="text-left text-xs text-muted-foreground"><tr>{['Cliente', 'Segmento', 'Cidade', 'Sites', 'Plano', 'Cadastro', ''].map((h) => <th key={h} className="px-4 py-3 font-semibold">{h}</th>)}</tr></thead>
          <tbody className="divide-y divide-border">{data.map((c) => (<tr key={c.id} className={c.archivedAt ? 'opacity-60' : ''}><td className="px-4 py-3"><div className="font-semibold">{c.tradeName ?? c.legalName}</div><div className="text-xs text-muted-foreground">{c.email}</div></td><td className="px-4 py-3">{c.segment ?? '—'}</td><td className="px-4 py-3">{c.city ?? '—'}</td><td className="px-4 py-3">{c._count.sites}</td><td className="px-4 py-3">{c.planKey ?? '—'}</td><td className="px-4 py-3">{fmtDate(c.createdAt)}</td>
            <td className="space-x-2 px-4 py-3 text-right whitespace-nowrap"><button className="btn btn-ghost" onClick={() => setEdit(c)}>Editar</button><button className="btn btn-ghost" onClick={() => toggle.mutate(c)}>{c.archivedAt ? 'Reativar' : 'Arquivar'}</button></td></tr>))}</tbody></table></div>)}
      {edit && <ClientForm initial={edit.id ? edit : undefined} onClose={() => setEdit(null)} />}
    </div>
  );
}
export default function Clientes() { return <Shell title="Clientes"><Suspense fallback={<Spinner />}><List /></Suspense></Shell>; }
