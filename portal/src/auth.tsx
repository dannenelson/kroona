// Inloggning med e-postkod (samma som appen). Portalen skapar aldrig konton
// (shouldCreateUser: false). Inloggad men inte Kroona-admin: "Du har inte åtkomst".
import { createContext, useContext, useEffect, useState, type FormEvent, type ReactNode } from 'react';
import type { Session } from '@supabase/supabase-js';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { supabase } from './supabase';
import { api } from './api';
import { Logo } from './Icon';

type Auth = { session: Session; email: string; signOut: () => Promise<void> };
const Ctx = createContext<Auth | null>(null);
export const useAuth = () => useContext(Ctx)!;

export function AuthGate({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null | undefined>(undefined);
  const qc = useQueryClient();

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => setSession(data.session));
    const { data } = supabase.auth.onAuthStateChange((_e, s) => setSession(s));
    return () => data.subscription.unsubscribe();
  }, []);

  const userId = session?.user.id;
  const who = useQuery({ queryKey: ['whoami', userId], queryFn: api.whoami, enabled: !!userId, staleTime: Infinity });

  const signOut = async () => {
    await supabase.auth.signOut();
    qc.clear();
  };

  if (session === undefined || (session && who.isPending)) return <Centered><p className="muted">Laddar …</p></Centered>;
  if (!session) return <Login />;
  if (who.isError) return <Centered><p className="danger">Kunde inte kontrollera behörigheten: {who.error.message}</p><button className="btn" onClick={signOut}>Logga ut</button></Centered>;
  if (!who.data?.is_admin) {
    return (
      <Centered>
        <h1 className="page-title">Du har inte åtkomst</h1>
        <p className="muted">Portalen är bara för Kroona-admin. Du är inloggad som {session.user.email}.</p>
        <button className="btn" onClick={signOut}>Logga ut</button>
      </Centered>
    );
  }
  return <Ctx.Provider value={{ session, email: session.user.email ?? '', signOut }}>{children}</Ctx.Provider>;
}

function Centered({ children }: { children: ReactNode }) {
  return (
    <main className="centered">
      <div className="centered-card">
        <div className="centered-logo"><Logo /> <span className="portal-word">Portal</span></div>
        {children}
      </div>
    </main>
  );
}

function Login() {
  const [email, setEmail] = useState('');
  const [code, setCode] = useState('');
  const [sent, setSent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const send = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    const { error } = await supabase.auth.signInWithOtp({ email: email.trim(), options: { shouldCreateUser: false } });
    setBusy(false);
    if (error) setError(error.message.includes('Signups not allowed') ? 'Det finns inget konto med den adressen.' : error.message);
    else setSent(true);
  };

  const verify = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    const { error } = await supabase.auth.verifyOtp({ email: email.trim(), token: code.trim(), type: 'email' });
    setBusy(false);
    if (error) setError('Koden stämmer inte eller har gått ut.');
  };

  return (
    <Centered>
      <h1 className="page-title">Logga in</h1>
      {!sent ? (
        <form onSubmit={send} className="form">
          <label className="field">
            <span>E-post</span>
            <input type="email" autoComplete="email" required autoFocus value={email} onChange={(e) => setEmail(e.target.value)} />
          </label>
          <button className="btn primary" disabled={busy}>Skicka kod</button>
        </form>
      ) : (
        <form onSubmit={verify} className="form">
          <p className="muted">Vi har skickat en kod till {email}.</p>
          <label className="field">
            <span>Kod</span>
            <input inputMode="numeric" autoComplete="one-time-code" required autoFocus value={code} onChange={(e) => setCode(e.target.value)} />
          </label>
          <button className="btn primary" disabled={busy}>Logga in</button>
          <button type="button" className="btn ghost" onClick={() => { setSent(false); setCode(''); }}>Byt adress</button>
        </form>
      )}
      {error && <p className="danger" role="alert">{error}</p>}
    </Centered>
  );
}
