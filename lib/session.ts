// Sessionen (brief 88): varje installation får ett anonymt konto i Supabase vid
// första start (fas05-datamodell, Del 2, beslut 1). Katalogen väntar inte på
// sessionen; användardatan hämtas först när den finns.
//
// Utan nät vid första start: nya försök med stigande väntan (5 s → 60 s) och
// direkt när appen blir aktiv igen. Inget kastas vidare, appen kraschar inte.
import { useSyncExternalStore } from 'react';
import { AppState } from 'react-native';
import type { Session } from '@supabase/supabase-js';
import { supabase } from './supabase';

export type SessionState = {
  /** Användarens id, eller null tills en session finns. */
  userId: string | null;
  /** Anonymt konto (gäst). Permanent efter inloggning (brief 89). */
  isAnonymous: boolean;
  /** Sant när en session finns. */
  ready: boolean;
  /** Kontots e-post (riktiga konton, brief 89). Kan vara en relay-adress från Apple. */
  email: string | null;
  /**
   * Hur kontot loggar in (brief 141): identiteterna i Supabase Auth. Apple vinner
   * om båda finns. null för gäster och okända sätt.
   */
  signInWith: 'apple' | 'email' | null;
};

const EMPTY: SessionState = { userId: null, isAnonymous: false, ready: false, email: null, signInWith: null };

/** Inloggningssättet ur användarens identiteter (och app_metadata som reserv). */
function signInWithOf(user: Session['user']): SessionState['signInWith'] {
  if (user.is_anonymous) return null;
  const providers = new Set<string>([
    ...(user.identities ?? []).map((i) => i.provider),
    ...((user.app_metadata?.providers as string[] | undefined) ?? []),
    ...(typeof user.app_metadata?.provider === 'string' ? [user.app_metadata.provider] : []),
  ]);
  if (providers.has('apple')) return 'apple';
  if (providers.has('email')) return 'email';
  return null;
}
const RETRY_MIN_MS = 5_000;
const RETRY_MAX_MS = 60_000;

let state: SessionState = EMPTY;
const listeners = new Set<() => void>();
let started = false;
let pending: Promise<void> | null = null;
let retryDelay = RETRY_MIN_MS;
let retryTimer: ReturnType<typeof setTimeout> | null = null;

function setSession(session: Session | null) {
  const next: SessionState = session
    ? {
        userId: session.user.id,
        isAnonymous: !!session.user.is_anonymous,
        ready: true,
        email: session.user.email ?? null,
        signInWith: signInWithOf(session.user),
      }
    : EMPTY;
  if (
    next.userId === state.userId &&
    next.isAnonymous === state.isAnonymous &&
    next.ready === state.ready &&
    next.email === state.email &&
    next.signInWith === state.signInWith
  ) {
    return;
  }
  state = next;
  listeners.forEach((l) => l());
}

function scheduleRetry() {
  if (retryTimer) return;
  retryTimer = setTimeout(() => {
    retryTimer = null;
    void ensureSession();
  }, retryDelay);
  retryDelay = Math.min(retryDelay * 2, RETRY_MAX_MS);
}

/**
 * Ser till att en session finns: befintlig, annars ett nytt anonymt konto.
 * Samtidiga anrop delar samma försök (aldrig två anonyma konton).
 */
function ensureSession(): Promise<void> {
  pending ??= trySession().finally(() => {
    pending = null;
  });
  return pending;
}

async function trySession(): Promise<void> {
  try {
    const { data } = await supabase.auth.getSession();
    if (data.session) {
      setSession(data.session);
      retryDelay = RETRY_MIN_MS;
      return;
    }
    const { data: created, error } = await supabase.auth.signInAnonymously();
    if (error || !created.session) throw error ?? new Error('Ingen session');
    setSession(created.session);
    retryDelay = RETRY_MIN_MS;
  } catch (error) {
    console.warn('Kunde inte skapa anonym session, försöker igen', error instanceof Error ? error.message : error);
    scheduleRetry();
  }
}

/** Startas en gång (från useSession). */
function start() {
  if (started) return;
  started = true;
  supabase.auth.onAuthStateChange((_event, session) => {
    setSession(session);
    // Utloggning (brief 90) ger ett nytt anonymt konto.
    if (!session) void ensureSession();
  });
  AppState.addEventListener('change', (s) => {
    if (s === 'active' && !state.ready) void ensureSession();
  });
  void ensureSession();
}

function subscribe(listener: () => void) {
  start();
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** Användar-id just nu (utanför React, t.ex. när en ändring skickas). */
export function currentUserId(): string | null {
  return state.userId;
}

/** Användar-id och om kontot är anonymt. Startar sessionen vid första anropet. */
export function useSession(): SessionState {
  return useSyncExternalStore(subscribe, () => state);
}

/** Access token för anrop utanför supabase-js (AI-proxyn); skapar en session om den saknas. */
export async function getAccessToken(): Promise<string | null> {
  const { data } = await supabase.auth.getSession();
  if (data.session) return data.session.access_token;
  start();
  await ensureSession();
  return (await supabase.auth.getSession()).data.session?.access_token ?? null;
}
