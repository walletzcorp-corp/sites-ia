'use client';
import { useState } from 'react';
import { ImageIcon, Plus, Trash2 } from 'lucide-react';
import { useMutation, useQuery } from '@tanstack/react-query';
import { api, errMsg } from '@/lib/api';
import { Modal, Spinner, qc, useToast } from '@/components/ui';

const LABELS: Record<string, string> = {
  title: 'Título', subtitle: 'Subtítulo', eyebrow: 'Chamada acima do título', text: 'Texto', intro: 'Introdução', label: 'Rótulo', href: 'Link', imageUrl: 'Imagem', imageAlt: 'Texto alternativo da imagem',
  primaryCta: 'Botão principal', secondaryCta: 'Botão secundário', cta: 'Botão', button: 'Botão', links: 'Menu', items: 'Itens', price: 'Preço', highlights: 'Destaques', images: 'Imagens', url: 'Imagem', alt: 'Texto alternativo',
  members: 'Pessoas', name: 'Nome', role: 'Função', photoUrl: 'Foto', q: 'Pergunta', a: 'Resposta', submitLabel: 'Texto do botão de envio', fields: 'Campos', serviceOptions: 'Opções de serviço', successMessage: 'Mensagem de sucesso', note: 'Observação', showPrivacy: 'Mostrar link de privacidade', category: 'Categoria', days: 'Dias', time: 'Horário', hours: 'Horários de funcionamento', icon: 'Ícone',
};
const LONG = new Set(['text', 'subtitle', 'intro', 'a', 'note', 'successMessage']);
const IMG = new Set(['imageUrl', 'url', 'photoUrl']);
const BLANK: Record<string, any> = { items: { title: '', text: '' }, links: { label: '', href: '#' }, images: { url: '', alt: '' }, members: { name: '', role: '' }, hours: { days: '', time: '' }, faq: { q: '', a: '' } };
const FIELDS = ['name', 'phone', 'email', 'subject', 'service', 'message'];
const FIELD_LABEL: Record<string, string> = { name: 'Nome', phone: 'Telefone', email: 'E-mail', subject: 'Assunto', service: 'Serviço', message: 'Mensagem' };

export function MediaPicker({ onPick, onClose, clientId }: { onPick: (ref: string) => void; onClose: () => void; clientId?: string }) {
  const toast = useToast(); const { data, isLoading } = useQuery({ queryKey: ['media', ''], queryFn: () => api<any[]>('/media') });
  const up = useMutation({ mutationFn: async (f: File) => { const fd = new FormData(); fd.append('file', f); if (clientId) fd.append('clientId', clientId); return api('/media', { form: fd }); }, onSuccess: () => { toast('ok', 'Imagem enviada e otimizada'); qc.invalidateQueries({ queryKey: ['media'] }); }, onError: (e) => toast('err', errMsg(e)) });
  return (
    <Modal title="Biblioteca de mídia" onClose={onClose} wide>
      <div className="mb-3"><label className="btn btn-primary cursor-pointer">Enviar imagem (PNG, JPEG, WebP até 8 MB)<input type="file" accept="image/png,image/jpeg,image/webp" className="sr-only" onChange={(e) => e.target.files?.[0] && up.mutate(e.target.files[0])} /></label>{up.isPending && <span className="ml-3 text-sm">Enviando…</span>}</div>
      {isLoading ? <Spinner /> : !data?.length ? <p className="text-sm text-muted-foreground">Nenhuma imagem enviada.</p> : <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">{data.map((m) => <button key={m.id} className="card overflow-hidden text-left hover:border-primary" onClick={() => { onPick(m.ref); onClose(); }}><img src={new URL(m.url, process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:3020/v1').toString()} alt={m.alt || m.filename} className="h-24 w-full object-cover" /><div className="truncate px-2 py-1 text-xs">{m.filename}</div></button>)}</div>}
    </Modal>
  );
}

function Leaf({ k, v, set, clientId }: { k: string; v: any; set: (x: any) => void; clientId?: string }) {
  const [pick, setPick] = useState(false); const id = `pe-${k}-${Math.random().toString(36).slice(2, 7)}`; const label = LABELS[k] ?? k;
  if (typeof v === 'boolean') return <label className="flex min-h-[36px] items-center gap-2 text-sm"><input type="checkbox" checked={v} onChange={(e) => set(e.target.checked)} />{label}</label>;
  return (
    <div><label className="label" htmlFor={id}>{label}</label>
      {LONG.has(k) ? <textarea id={id} className="field" value={v ?? ''} onChange={(e) => set(e.target.value)} /> : <div className="flex gap-2"><input id={id} className="field" value={v ?? ''} onChange={(e) => set(e.target.value)} placeholder={IMG.has(k) ? 'media://… ou https://…' : ''} />{IMG.has(k) && <button type="button" className="btn btn-ghost px-3" aria-label="Escolher da biblioteca" onClick={() => setPick(true)}><ImageIcon className="h-4 w-4" /></button>}</div>}
      {pick && <MediaPicker clientId={clientId} onPick={set} onClose={() => setPick(false)} />}
    </div>
  );
}

export function PropsEditor({ value, onChange, clientId, name = '' }: { value: any; onChange: (v: any) => void; clientId?: string; name?: string }) {
  if (Array.isArray(value)) {
    if (name === 'fields') return <div><div className="label">{LABELS.fields}</div><div className="grid grid-cols-2 gap-1">{FIELDS.map((f) => <label key={f} className="flex min-h-[32px] items-center gap-2 text-sm"><input type="checkbox" checked={value.includes(f)} onChange={(e) => { const n = e.target.checked ? FIELDS.filter((x) => value.includes(x) || x === f) : value.filter((x: string) => x !== f); if (n.length) onChange(n); }} />{FIELD_LABEL[f]}</label>)}</div></div>;
    if ((!value.length && !BLANK[name]) || typeof value[0] === 'string') return <div><label className="label">{LABELS[name] ?? name} (um por linha)</label><textarea className="field" defaultValue={value.join('\n')} onChange={(e) => onChange(e.target.value.split('\n').map((x) => x.trim()).filter(Boolean))} /></div>;
    return (
      <div className="space-y-2"><div className="label">{LABELS[name] ?? name}</div>
        {value.map((it: any, i: number) => (
          <div key={i} className="card space-y-2 p-3"><div className="flex justify-between text-xs text-muted-foreground"><span>#{i + 1}</span><button type="button" className="text-neural-danger" aria-label={`Remover item ${i + 1}`} onClick={() => onChange(value.filter((_: any, j: number) => j !== i))}><Trash2 className="h-4 w-4" /></button></div>
            <PropsEditor value={it} clientId={clientId} onChange={(v) => onChange(value.map((x: any, j: number) => (j === i ? v : x)))} /></div>))}
        <button type="button" className="btn btn-ghost w-full" onClick={() => onChange([...value, { ...(BLANK[name] ?? Object.fromEntries(Object.keys(value[0]).map((k) => [k, '']))) }])}><Plus className="h-4 w-4" />Adicionar</button></div>
    );
  }
  if (value && typeof value === 'object') {
    return <div className="space-y-3">{Object.entries(value).map(([k, v]) => (v && typeof v === 'object') ? <div key={k} className={Array.isArray(v) ? '' : 'card space-y-2 p-3'}>{!Array.isArray(v) && <div className="label">{LABELS[k] ?? k}</div>}<PropsEditor name={k} value={v} clientId={clientId} onChange={(nv) => onChange({ ...value, [k]: nv })} /></div> : <Leaf key={k} k={k} v={v} clientId={clientId} set={(nv) => onChange({ ...value, [k]: nv })} />)}</div>;
  }
  return null;
}
