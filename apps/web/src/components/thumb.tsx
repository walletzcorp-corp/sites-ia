'use client';
import { useQuery } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { pageHtml } from '@/lib/render';
import type { SiteDoc } from '@walletz/site-engine';

export function SiteThumb({ id }: { id: string }) {
  const { data } = useQuery({ queryKey: ['thumb', id], queryFn: () => api<{ doc: SiteDoc }>(`/sites/${id}`), staleTime: 60_000 });
  return (
    <div className="relative h-40 overflow-hidden rounded-t-lg border-b border-border bg-surface-2" aria-hidden="true">
      {data ? <iframe title="" tabIndex={-1} sandbox="" srcDoc={pageHtml(data.doc, '', {}, 'thumb')} className="pointer-events-none absolute left-0 top-0 origin-top-left border-0" style={{ width: 1280, height: 800, transform: 'scale(0.3)' }} /> : <div className="h-full w-full animate-pulse" />}
    </div>
  );
}
