'use client';
import Link from 'next/link';
import { StatusBadge, fmtDate } from '@/components/ui';
import { SiteThumb } from '@/components/thumb';

export function SiteCard({ s }: { s: any }) {
  return (
    <div className="card overflow-hidden">
      <Link href={`/sites/${s.id}`}><SiteThumb id={s.id} /></Link>
      <div className="space-y-2 p-4">
        <div className="flex items-start justify-between gap-2"><div className="min-w-0"><div className="truncate font-semibold">{s.name}</div><div className="truncate text-xs text-muted-foreground">{s.client?.tradeName ?? s.client?.legalName}</div></div><StatusBadge status={s.status} /></div>
        <div className="truncate text-xs text-muted-foreground">{s.publishedUrl ? <a href={s.publishedUrl} target="_blank" rel="noreferrer" className="text-neural-cyan hover:underline">{s.publishedUrl}</a> : 'Não publicado'} · alterado {fmtDate(s.updatedAt)}</div>
        <div className="flex gap-2"><Link className="btn btn-primary flex-1" href={`/editor/${s.id}`}>Editar</Link><Link className="btn btn-ghost flex-1" href={`/sites/${s.id}`}>Gerenciar</Link></div>
      </div>
    </div>
  );
}
