'use client';
import { useState } from 'react';
import { useMutation, useQuery } from '@tanstack/react-query';
import { ImageIcon } from 'lucide-react';
import { API, api, errMsg } from '@/lib/api';
import { Shell, Spinner, Empty, qc, useToast, fmtDate } from '@/components/ui';

export default function Midia() {
  const toast = useToast(); const [clientId, setClientId] = useState(''); const [q, setQ] = useState('');
  const clients = useQuery({ queryKey: ['clients', '', ''], queryFn: () => api<any[]>('/clients') });
  const { data, isLoading } = useQuery({ queryKey: ['media', clientId, q], queryFn: () => api<any[]>(`/media?${new URLSearchParams({ ...(clientId ? { clientId } : {}), ...(q ? { q } : {}) })}`) });
  const inv = () => qc.invalidateQueries({ queryKey: ['media'] });
  const up = useMutation({ mutationFn: async (f: File) => { const fd = new FormData(); fd.append('file', f); if (clientId) fd.append('clientId', clientId); return api('/media', { form: fd }); }, onSuccess: (r: any) => { toast('ok', `Enviada e otimizada: ${(r.originalBytes / 1024).toFixed(0)} KB → ${(r.bytes / 1024).toFixed(0)} KB (WebP)`); inv(); }, onError: (e) => toast('err', errMsg(e)) });
  const alt = async (m: any, v: string) => { try { await api(`/media/${m.id}`, { method: 'PATCH', body: { alt: v } }); toast('ok', 'Texto alternativo salvo'); inv(); } catch (e) { toast('err', errMsg(e)); } };
  const del = async (m: any) => { if (!confirm(`Excluir "${m.filename}"? Não é possível desfazer.`)) return; try { await api(`/media/${m.id}`, { method: 'DELETE' }); toast('ok', 'Arquivo excluído'); inv(); } catch (e) { toast('err', errMsg(e)); } };
  return (
    <Shell title="Biblioteca de mídia" actions={<label className="btn btn-primary cursor-pointer">Enviar imagem<input type="file" accept="image/png,image/jpeg,image/webp" className="sr-only" onChange={(e) => { if (e.target.files?.[0]) up.mutate(e.target.files[0]); e.target.value = ''; }} /></label>}>
      <div className="mb-4 flex flex-wrap gap-3"><input className="field max-w-xs" aria-label="Buscar arquivo" placeholder="Buscar…" value={q} onChange={(e) => setQ(e.target.value)} /><select className="field max-w-[240px]" aria-label="Cliente" value={clientId} onChange={(e) => setClientId(e.target.value)}><option value="">Todos os clientes</option>{clients.data?.map((c) => <option key={c.id} value={c.id}>{c.tradeName ?? c.legalName}</option>)}</select>{up.isPending && <span className="self-center text-sm">Enviando…</span>}</div>
      {isLoading ? <Spinner /> : !data?.length ? <Empty icon={<ImageIcon className="h-8 w-8" />} title="Nenhuma imagem" hint="Envie PNG, JPEG ou WebP (até 8 MB). As imagens são otimizadas automaticamente. Use apenas imagens com licença/autorização." /> : <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">{data.map((m) => (
        <div key={m.id} className="card overflow-hidden"><img src={new URL(m.url, API).toString()} alt={m.alt || m.filename} className="h-36 w-full object-cover" /><div className="space-y-2 p-3 text-xs"><div className="truncate font-semibold">{m.filename}</div><div className="text-muted-foreground">{m.width}×{m.height} · {(m.sizeBytes / 1024).toFixed(0)} KB · {fmtDate(m.createdAt)}</div>
          <input className="field" aria-label={`Texto alternativo de ${m.filename}`} placeholder="Texto alternativo" defaultValue={m.alt} onBlur={(e) => e.target.value !== m.alt && alt(m, e.target.value)} /><button className="btn btn-danger w-full" onClick={() => del(m)}>Excluir</button></div></div>))}</div>}
    </Shell>
  );
}
