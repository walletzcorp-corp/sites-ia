'use client';
import { useState } from 'react';
import Link from 'next/link';
import { useQuery } from '@tanstack/react-query';
import { generateSiteDoc, type TemplateKey } from '@walletz/site-engine';
import { api } from '@/lib/api';
import { Shell, Spinner, Modal } from '@/components/ui';
import { pageHtml } from '@/lib/render';

const DEMO = { companyName: 'Empresa Exemplo', city: 'Curitiba', description: 'Pré-visualização do template com dados de exemplo.', services: [{ title: 'Serviço de exemplo', text: 'Descrição ilustrativa.' }, { title: 'Outro serviço', text: 'Texto de exemplo.' }, { title: 'Terceiro serviço', text: 'Texto de exemplo.' }], differentials: ['Atendimento próximo', 'Processo transparente'], about: 'Texto institucional de exemplo para visualizar o layout.', contact: { phone: '(00) 0000-0000', address: 'Endereço de exemplo', hours: [{ days: 'Seg a Sex', time: '9h às 18h' }] } };

export default function Templates() {
  const { data, isLoading } = useQuery({ queryKey: ['templates'], queryFn: () => api<any[]>('/templates') });
  const [seg, setSeg] = useState(''); const [view, setView] = useState<any>(null);
  const segs = [...new Set((data ?? []).map((t) => t.segment))];
  const doc = (k: string) => generateSiteDoc({ ...DEMO, segment: k }, k as TemplateKey).doc;
  return (
    <Shell title="Templates">
      <div className="mb-4 flex gap-3"><select className="field max-w-[220px]" aria-label="Filtrar por segmento" value={seg} onChange={(e) => setSeg(e.target.value)}><option value="">Todos os segmentos</option>{segs.map((s) => <option key={s}>{s}</option>)}</select></div>
      {isLoading ? <Spinner /> : <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">{data!.filter((t) => !seg || t.segment === seg).map((t) => (
        <div key={t.key} className="card overflow-hidden"><div className="relative h-44 overflow-hidden border-b border-border"><iframe title={`Prévia ${t.name}`} sandbox="" tabIndex={-1} srcDoc={pageHtml(doc(t.key), '', {}, 'thumb')} className="pointer-events-none absolute left-0 top-0 origin-top-left border-0" style={{ width: 1280, height: 800, transform: 'scale(0.32)' }} /></div>
          <div className="space-y-2 p-4"><div className="flex items-center justify-between"><div className="font-semibold">{t.name}</div><span className="badge border-border text-muted-foreground">{t.segment}</span></div><p className="text-sm text-muted-foreground">{t.description}</p>
            <div className="flex gap-2"><button className="btn btn-ghost flex-1" onClick={() => setView(t)}>Visualizar</button><Link className="btn btn-primary flex-1" href={`/sites/novo?template=${t.key}`}>Usar template</Link></div></div></div>))}</div>}
      {view && <Modal title={`Template: ${view.name}`} onClose={() => setView(null)} wide><iframe title="Prévia do template" sandbox="allow-same-origin" srcDoc={pageHtml(doc(view.key), '', {}, 'preview')} className="h-[65vh] w-full rounded-lg border border-border bg-white" /></Modal>}
    </Shell>
  );
}
