'use client';
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { api, errMsg, session } from '@/lib/api';
import { qc } from '@/components/ui';

export default function Login() {
  const router = useRouter(); const [email, setEmail] = useState(''); const [password, setPassword] = useState(''); const [err, setErr] = useState(''); const [busy, setBusy] = useState(false);
  const [mode, setMode] = useState<'login' | 'forgot' | 'reset'>('login'); const [token, setToken] = useState(''); const [info, setInfo] = useState('');
  async function submit(e: React.FormEvent) {
    e.preventDefault(); setErr(''); setInfo(''); setBusy(true);
    try {
      if (mode === 'login') { const r = await api('/auth/login', { body: { email, password } }); session.set(r.token); qc.clear(); router.replace('/'); }
      else if (mode === 'forgot') { const r = await api('/auth/forgot-password', { body: { email } }); setInfo(r.devToken ? `Ambiente de desenvolvimento (sem e-mail configurado). Token: ${r.devToken}` : 'Se o e-mail existir, enviaremos as instruções.'); setMode('reset'); if (r.devToken) setToken(r.devToken); }
      else { await api('/auth/reset-password', { body: { token, password } }); setInfo('Senha alterada. Entre com a nova senha.'); setMode('login'); setPassword(''); }
    } catch (e2) { setErr(errMsg(e2)); } finally { setBusy(false); }
  }
  return (
    <div className="grid min-h-screen place-items-center p-4" style={{ background: 'radial-gradient(900px 500px at 70% -10%, hsl(254 100% 64% / .18), transparent), hsl(var(--background))' }}>
      <form onSubmit={submit} className="card w-full max-w-sm space-y-4 p-8" aria-label="Entrar">
        <div className="flex items-center gap-3"><img src="/favicon.svg" alt="" className="h-10 w-10" /><div><div className="font-display text-xl font-bold">Walletz Sites AI</div><div className="text-xs text-muted-foreground">Sua empresa na internet. Criada com inteligência.</div></div></div>
        <div><label className="label" htmlFor="email">E-mail</label><input id="email" className="field" type="email" required autoComplete="username" value={email} onChange={(e) => setEmail(e.target.value)} /></div>
        {mode === 'reset' && <div><label className="label" htmlFor="tk">Token recebido</label><input id="tk" className="field" required value={token} onChange={(e) => setToken(e.target.value)} /></div>}
        {mode !== 'forgot' && <div><label className="label" htmlFor="pw">{mode === 'reset' ? 'Nova senha (mín. 10, letras e números)' : 'Senha'}</label><input id="pw" className="field" type="password" required autoComplete={mode === 'reset' ? 'new-password' : 'current-password'} value={password} onChange={(e) => setPassword(e.target.value)} /></div>}
        {err && <p role="alert" className="text-sm text-neural-danger">{err}</p>}{info && <p role="status" className="break-all text-xs text-neural-cyan">{info}</p>}
        <button className="btn btn-primary w-full" disabled={busy}>{busy ? 'Aguarde…' : mode === 'login' ? 'Entrar' : mode === 'forgot' ? 'Enviar instruções' : 'Redefinir senha'}</button>
        <div className="text-center text-xs text-muted-foreground">{mode === 'login' ? <button type="button" className="underline" onClick={() => { setMode('forgot'); setErr(''); }}>Esqueci minha senha</button> : <button type="button" className="underline" onClick={() => { setMode('login'); setErr(''); }}>Voltar ao login</button>}</div>
      </form>
    </div>
  );
}
