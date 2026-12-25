'use client';
import { useQuery } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { Shell, Spinner, useMe } from '@/components/ui';

export default function Config() {
  const { data: me } = useMe(); const ai = useQuery({ queryKey: ['ai-status'], queryFn: () => api<any>('/ai/status') }); const d = useQuery({ queryKey: ['dash'], queryFn: () => api('/dashboard') });
  return (<Shell title="Configurações">{!d.data || !ai.data ? <Spinner /> : <div className="grid gap-4 md:grid-cols-2">
    <div className="card space-y-2 p-5 text-sm"><h2 className="font-display font-bold">Organização</h2><p>{me?.org.name}</p><p className="text-muted-foreground">Seu papel: {me?.role}</p></div>
    <div className="card space-y-2 p-5 text-sm"><h2 className="font-display font-bold">Inteligência artificial</h2><p>Provedor: <b>{ai.data.provider}</b> — {ai.data.configured ? <span className="text-neural-success">configurado</span> : <span className="text-neural-warning">NÃO configurado (defina ANTHROPIC_API_KEY no servidor)</span>}</p><p className="text-muted-foreground">Gerações no mês: {d.data.ai.generations} · tokens: {d.data.ai.inputTokens} entrada / {d.data.ai.outputTokens} saída. Custo em dinheiro não é exibido: o provedor não o informa e não inventamos preços.</p></div>
    <div className="card space-y-2 p-5 text-sm"><h2 className="font-display font-bold">Publicação</h2><p>Destino ativo: <b>homologação local (HTTP)</b>. Domínios próprios e HTTPS exigem destino externo autorizado (Netlify/Vercel/Cloudflare) — não configurado.</p></div>
    <div className="card space-y-2 p-5 text-sm"><h2 className="font-display font-bold">Planos comerciais</h2><p className="text-muted-foreground">Planos START / BUSINESS / PREMIUM AI são atribuídos no cadastro do cliente (campo “Plano contratado” e valor). Cobrança automática não está habilitada.</p></div></div>}</Shell>);
}
