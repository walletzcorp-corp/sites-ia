'use client';
import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import Link from 'next/link';
import { QueryClient, QueryClientProvider, useQuery } from '@tanstack/react-query';
import { LayoutDashboard, PlusCircle, Globe, Users, LayoutTemplate, Image as ImageIcon, Inbox, UsersRound, Settings, ShieldCheck, LogOut, X, Loader2, CheckCircle2, AlertTriangle, Menu } from 'lucide-react';
import { api, session } from '@/lib/api';

export const qc = new QueryClient({ defaultOptions: { queries: { retry: false, refetchOnWindowFocus: false } } });

type Toast = { id: number; kind: 'ok' | 'err'; text: string };
const ToastCtx = createContext<(kind: 'ok' | 'err', text: string) => void>(() => undefined);
export const useToast = () => useContext(ToastCtx);

export function Providers({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<Toast[]>([]);
  const push = useCallback((kind: 'ok' | 'err', text: string) => { const id = Date.now() + Math.random(); setToasts((t) => [...t, { id, kind, text }]); setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), 6000); }, []);
  return (
    <QueryClientProvider client={qc}>
      <ToastCtx.Provider value={push}>
        {children}
        <div className="fixed bottom-4 right-4 z-[100] flex flex-col gap-2" aria-live="polite">
          {toasts.map((t) => (
            <div key={t.id} role="status" className={`card flex max-w-sm items-start gap-2 px-4 py-3 text-sm shadow-xl ${t.kind === 'err' ? 'border-neural-danger/50' : 'border-neural-success/50'}`}>
              {t.kind === 'err' ? <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-neural-danger" /> : <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-neural-success" />}<span>{t.text}</span>
            </div>
          ))}
        </div>
      </ToastCtx.Provider>
    </QueryClientProvider>
  );
}

export interface Me { user: { id: string; name: string; email: string }; org: { id: string; name: string }; role: string; clientId: string | null; organizations: { id: string; name: string; role: string }[] }
export const useMe = () => useQuery<Me>({ queryKey: ['me'], queryFn: () => api('/auth/me'), enabled: typeof window !== 'undefined' && !!session.token });
export const STAFF_ROLES = ['SUPER_ADMIN', 'AGENCY_ADMIN', 'EDITOR', 'REVIEWER', 'PUBLISHER'];
export const ADMIN_ROLES = ['SUPER_ADMIN', 'AGENCY_ADMIN'];

const NAV = [
  { href: '/', label: 'Visão geral', icon: LayoutDashboard, roles: null },
  { href: '/sites/novo', label: 'Criar site', icon: PlusCircle, roles: ['SUPER_ADMIN', 'AGENCY_ADMIN', 'EDITOR'] },
  { href: '/sites', label: 'Meus sites', icon: Globe, roles: null },
  { href: '/clientes', label: 'Clientes', icon: Users, roles: STAFF_ROLES },
  { href: '/templates', label: 'Templates', icon: LayoutTemplate, roles: STAFF_ROLES },
  { href: '/midia', label: 'Biblioteca de mídia', icon: ImageIcon, roles: STAFF_ROLES },
  { href: '/contatos', label: 'Formulários e contatos', icon: Inbox, roles: null },
  { href: '/equipe', label: 'Equipe', icon: UsersRound, roles: ADMIN_ROLES },
  { href: '/configuracoes', label: 'Configurações', icon: Settings, roles: ADMIN_ROLES },
  { href: '/auditoria', label: 'Administração', icon: ShieldCheck, roles: ADMIN_ROLES },
];

export function Shell({ children, title, actions }: { children: ReactNode; title: string; actions?: ReactNode }) {
  const router = useRouter(); const path = usePathname(); const { data: me, error } = useMe(); const [open, setOpen] = useState(false);
  useEffect(() => { if (!session.token) router.replace('/login'); }, [router]);
  useEffect(() => { setOpen(false); }, [path]);
  if (!me) return <div className="grid min-h-screen place-items-center">{error ? <p className="text-sm text-neural-danger">Sessão inválida. <Link className="underline" href="/login">Entrar</Link></p> : <Loader2 className="h-6 w-6 animate-spin text-primary" aria-label="Carregando" />}</div>;
  const items = NAV.filter((n) => !n.roles || n.roles.includes(me.role));
  const active = (h: string) => (h === '/' ? path === '/' : h === '/sites' ? path === '/sites' || (path.startsWith('/sites/') && !path.startsWith('/sites/novo')) : path.startsWith(h));
  return (
    <div className="min-h-screen lg:grid lg:grid-cols-[256px_1fr]">
      <aside className={`${open ? 'fixed inset-0 z-50 flex' : 'hidden'} lg:static lg:flex flex-col border-r border-border bg-surface-1`}>
        <div className="flex h-16 items-center gap-3 border-b border-border px-5">
          <img src="/favicon.svg" alt="" className="h-8 w-8" />
          <div className="leading-tight"><div className="font-display text-sm font-bold">Walletz Sites AI</div><div className="text-[11px] text-muted-foreground">Sua empresa na internet.</div></div>
          <button className="ml-auto lg:hidden" onClick={() => setOpen(false)} aria-label="Fechar menu"><X className="h-5 w-5" /></button>
        </div>
        <nav className="flex-1 space-y-1 overflow-y-auto p-3" aria-label="Principal">
          {items.map((n) => (
            <Link key={n.href} href={n.href} className={`flex min-h-[40px] items-center gap-3 rounded-lg px-3 text-sm font-medium transition ${active(n.href) ? 'bg-primary/15 text-foreground shadow-[inset_2px_0_0_hsl(var(--primary))]' : 'text-muted-foreground hover:bg-surface-2 hover:text-foreground'}`}>
              <n.icon className="h-4 w-4" />{n.label}
            </Link>
          ))}
        </nav>
        <div className="border-t border-border p-3 text-xs">
          <div className="mb-2 px-2"><div className="truncate font-semibold">{me.user.name}</div><div className="truncate text-muted-foreground">{me.org.name} · {me.role}</div></div>
          <button className="btn btn-ghost w-full" onClick={async () => { try { await api('/auth/logout', { method: 'POST' }); } catch { /* sessão já inválida */ } session.clear(); qc.clear(); router.replace('/login'); }}><LogOut className="h-4 w-4" />Sair</button>
        </div>
      </aside>
      <div className="min-w-0">
        <header className="sticky top-0 z-30 flex h-16 items-center gap-3 border-b border-border bg-background/90 px-4 backdrop-blur lg:px-8">
          <button className="lg:hidden" onClick={() => setOpen(true)} aria-label="Abrir menu"><Menu className="h-5 w-5" /></button>
          <h1 className="font-display text-lg font-bold">{title}</h1><div className="ml-auto flex items-center gap-2">{actions}</div>
        </header>
        <main className="p-4 lg:p-8">{children}</main>
      </div>
    </div>
  );
}

export function Modal({ title, onClose, children, wide }: { title: string; onClose: () => void; children: ReactNode; wide?: boolean }) {
  useEffect(() => { const h = (e: KeyboardEvent) => e.key === 'Escape' && onClose(); window.addEventListener('keydown', h); return () => window.removeEventListener('keydown', h); }, [onClose]);
  return (
    <div className="fixed inset-0 z-[90] grid place-items-center bg-black/70 p-4" role="dialog" aria-modal="true" aria-label={title} onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className={`card max-h-[90vh] w-full overflow-y-auto p-6 ${wide ? 'max-w-3xl' : 'max-w-lg'}`}>
        <div className="mb-4 flex items-center justify-between"><h2 className="font-display text-lg font-bold">{title}</h2><button onClick={onClose} aria-label="Fechar"><X className="h-5 w-5" /></button></div>
        {children}
      </div>
    </div>
  );
}

export const STATUS: Record<string, { label: string; cls: string }> = {
  DRAFT: { label: 'Rascunho', cls: 'border-border text-muted-foreground' }, GENERATING: { label: 'Gerando', cls: 'border-neural-blue/40 text-neural-blue' },
  READY_FOR_REVIEW: { label: 'Pronto p/ revisão', cls: 'border-neural-cyan/40 text-neural-cyan' }, AWAITING_APPROVAL: { label: 'Aguardando aprovação', cls: 'border-neural-warning/40 text-neural-warning' },
  APPROVED: { label: 'Aprovado', cls: 'border-neural-success/40 text-neural-success' }, BUILDING: { label: 'Construindo', cls: 'border-neural-blue/40 text-neural-blue' },
  DEPLOYING: { label: 'Publicando', cls: 'border-neural-blue/40 text-neural-blue' }, PUBLISHED: { label: 'Publicado', cls: 'border-neural-success/40 bg-neural-success/10 text-neural-success' },
  FAILED: { label: 'Falhou', cls: 'border-neural-danger/40 text-neural-danger' }, ROLLED_BACK: { label: 'Rollback aplicado', cls: 'border-neural-warning/40 text-neural-warning' }, ARCHIVED: { label: 'Arquivado', cls: 'border-border text-muted-foreground' },
};
export const StatusBadge = ({ status }: { status: string }) => { const s = STATUS[status] ?? { label: status, cls: 'border-border' }; return <span className={`badge ${s.cls}`}>{s.label}</span>; };
export const Empty = ({ icon, title, hint, action }: { icon?: ReactNode; title: string; hint?: string; action?: ReactNode }) => (
  <div className="card grid place-items-center gap-2 px-6 py-14 text-center"><div className="text-primary">{icon}</div><div className="font-semibold">{title}</div>{hint && <p className="max-w-md text-sm text-muted-foreground">{hint}</p>}{action}</div>
);
export const Spinner = () => <div className="grid place-items-center py-16"><Loader2 className="h-6 w-6 animate-spin text-primary" aria-label="Carregando" /></div>;
export const ErrorBox = ({ error }: { error: unknown }) => <div role="alert" className="card border-neural-danger/50 p-4 text-sm text-neural-danger">{error instanceof Error ? error.message : 'Erro ao carregar'}</div>;
export const fmtDate = (d?: string | Date | null) => (d ? new Date(d).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' }) : '—');
export const brl = (cents: number) => (cents / 100).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
