'use client';
import { use, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Monitor, Smartphone } from 'lucide-react';
import { api, errMsg } from '@/lib/api';
import { Spinner, qc } from '@/components/ui';

export default function Review({ params }: { params: Promise<{ token: string }> }) {
  const { token } = use(params); const [device, setDevice] = useState<'d' | 'm'>('d'); const [name, setName] = useState(''); const [text, setText] = useState(''); const [msg, setMsg] = useState(''); const [err, setErr] = useState('');
  const { data, isLoading, error } = useQuery({ queryKey: ['rev', token], queryFn: () => api<any>(`/public/review/${token}`), retry: false });
  const act = async (fn: () => Promise<any>, ok: string) => { setErr(''); setMsg(''); try { await fn(); setMsg(ok); qc.invalidateQueries({ queryKey: ['rev', token] }); } catch (e) { setErr(errMsg(e)); } };
  if (isLoading) return <div className="grid min-h-screen place-items-center"><Spinner /></div>;
  if (error || !data) return <div className="grid min-h-screen place-items-center p-6 text-center"><div className="card max-w-md p-8"><h1 className="font-display text-xl font-bold">Link indisponível</h1><p className="mt-2 text-sm text-muted-foreground">{errMsg(error)}. Peça um novo link de revisão à equipe da Walletz.</p></div></div>;
  const decided = data.status !== 'PENDING';
  return (
    <div className="min-h-screen">
      <header className="flex flex-wrap items-center gap-3 border-b border-border bg-surface-1 px-4 py-3"><img src="/favicon.svg" alt="" className="h-8 w-8" /><div><div className="font-display font-bold">Revisão de site — {data.siteName}</div><div className="text-xs text-muted-foreground">{data.client} · versão {data.version} · válido até {new Date(data.expiresAt).toLocaleDateString('pt-BR')}</div></div>
        <div className="ml-auto flex gap-1"><button aria-pressed={device === 'd'} className={`btn ${device === 'd' ? 'btn-primary' : 'btn-ghost'}`} onClick={() => setDevice('d')}><Monitor className="h-4 w-4" />Desktop</button><button aria-pressed={device === 'm'} className={`btn ${device === 'm' ? 'btn-primary' : 'btn-ghost'}`} onClick={() => setDevice('m')}><Smartphone className="h-4 w-4" />Celular</button></div></header>
      <div className="grid gap-4 p-4 lg:grid-cols-[1fr_340px]">
        <div className="mx-auto w-full transition-all" style={{ maxWidth: device === 'm' ? 390 : '100%' }}><iframe title="Site para revisão" src={data.previewBase} className="h-[78vh] w-full rounded-lg border border-border bg-white" /></div>
        <aside className="space-y-4">
          {data.stale && <p role="alert" className="card border-neural-warning/50 p-3 text-sm text-neural-warning">O site foi alterado depois deste link. Peça um novo link para aprovar a versão atual.</p>}
          {decided && <p role="status" className="card border-neural-success/50 p-3 text-sm">Resposta registrada: <b>{{ APPROVED: 'Aprovado', REJECTED: 'Rejeitado', CHANGES_REQUESTED: 'Ajustes solicitados' }[data.status as string] ?? data.status}</b>.</p>}
          <div className="card space-y-3 p-4"><div><label className="label" htmlFor="rn">Seu nome *</label><input id="rn" className="field" value={name} onChange={(e) => setName(e.target.value)} /></div><div><label className="label" htmlFor="rt">Comentário</label><textarea id="rt" className="field" value={text} onChange={(e) => setText(e.target.value)} /></div>
            <button className="btn btn-ghost w-full" disabled={name.length < 2 || text.length < 2} onClick={() => act(async () => { await api(`/public/review/${token}/comments`, { body: { author: name, text } }); setText(''); }, 'Comentário registrado')}>Enviar comentário</button>
            {!decided && !data.stale && <div className="grid gap-2"><button className="btn btn-primary" disabled={name.length < 2} onClick={() => act(() => api(`/public/review/${token}/decision`, { body: { decision: 'approve', name, comment: text || undefined } }), 'Versão aprovada. Obrigado!')}>Aprovar esta versão</button><button className="btn btn-ghost" disabled={name.length < 2} onClick={() => act(() => api(`/public/review/${token}/decision`, { body: { decision: 'changes', name, comment: text || undefined } }), 'Pedido de ajustes enviado')}>Solicitar ajustes</button><button className="btn btn-danger" disabled={name.length < 2} onClick={() => act(() => api(`/public/review/${token}/decision`, { body: { decision: 'reject', name, comment: text || undefined } }), 'Versão rejeitada')}>Rejeitar</button></div>}
            {msg && <p role="status" className="text-sm text-neural-success">{msg}</p>}{err && <p role="alert" className="text-sm text-neural-danger">{err}</p>}</div>
          <div className="card space-y-2 p-4 text-sm"><h2 className="font-semibold">Comentários</h2>{data.comments.length ? data.comments.map((c: any) => <p key={c.id}><b>{c.author}:</b> {c.text}</p>) : <p className="text-muted-foreground">Nenhum comentário.</p>}</div>
        </aside>
      </div>
    </div>
  );
}
