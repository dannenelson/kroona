// Inloggning (brief 89; fas05-datamodell, Del 2, beslut 1–4). En gäst
// (anonymt konto) blir ett riktigt konto med Apple eller e-post med kod:
//
// - Apple: linkIdentity med Apples id-token. Samma användar-id, inget flyttas.
// - E-post: updateUser({ email }) + verifyOtp({ type: 'email_change' }). Samma id.
// - Hör identiteten eller e-posten redan till ett konto (identity_already_exists,
//   email_exists): gästens token sparas, man loggas in på det befintliga kontot
//   och Edge Function merge-guest lägger över gästens data. Inga frågor.
//
// Efter varje lyckad inloggning förnyas sessionen, så att JWT:n (is_anonymous)
// och useSession stämmer. Efter en ihopslagning hämtas användardatan om.
import * as AppleAuthentication from 'expo-apple-authentication';
import * as Crypto from 'expo-crypto';
import type { AuthError } from '@supabase/supabase-js';
import { supabase } from './supabase';
import { queryClient } from './db/hooks';
import { resetLocalData } from './localData';
import { getAccessToken } from './session';
import { GUIDELINES_VERSION } from './guidelines';

/** Felen arket visar (avbrutet av användaren visas inte). */
export type LoginErrorKind = 'code' | 'invalid_email' | 'rate_limit' | 'network' | 'apple' | 'unknown';

/** Texterna för fellägena; går att byta här. */
export const LOGIN_ERROR_TEXT: Record<LoginErrorKind, string> = {
  code: 'Koden stämmer inte eller har gått ut. Kontrollera den eller skicka en ny kod.',
  invalid_email: 'Kontrollera e-postadressen.',
  rate_limit: 'För många försök. Vänta en stund och försök igen.',
  network: 'Det gick inte att nå Kroona. Kontrollera uppkopplingen och försök igen.',
  apple: 'Det gick inte att logga in med Apple. Försök igen.',
  unknown: 'Något gick fel. Försök igen.',
};

export class LoginError extends Error {
  constructor(
    public kind: LoginErrorKind,
    cause?: unknown,
  ) {
    super(kind);
    this.name = 'LoginError';
    if (cause) console.warn('Inloggning misslyckades', kind, describe(cause));
  }
}

function describe(e: unknown): string {
  if (e && typeof e === 'object') {
    const { code, status, message } = e as { code?: string; status?: number; message?: string };
    return [code, status, message].filter(Boolean).join(' ');
  }
  return String(e);
}

/** Supabase-felet som ett av arkets fellägen. */
function kindOf(error: AuthError | Error | null | undefined, fallback: LoginErrorKind = 'unknown'): LoginErrorKind {
  if (!error) return fallback;
  const e = error as { name?: string; code?: string; status?: number };
  if (e.name === 'AuthRetryableFetchError' || e.status === 0 || /network request failed/i.test(error.message)) return 'network';
  switch (e.code) {
    case 'otp_expired':
    case 'invalid_credentials':
      return 'code';
    case 'email_address_invalid':
    case 'validation_failed':
      return 'invalid_email';
    case 'over_email_send_rate_limit':
    case 'over_request_rate_limit':
      return 'rate_limit';
    default:
      return fallback;
  }
}

/** "Finns redan": e-posten eller Apple-identiteten hör till ett annat konto. */
const EXISTS = new Set(['email_exists', 'user_already_exists', 'identity_already_exists']);

/** Gästens access token, om den inloggade är en gäst (för ihopslagningen). */
async function guestToken(): Promise<string | null> {
  const { data } = await supabase.auth.getSession();
  return data.session?.user.is_anonymous ? data.session.access_token : null;
}

/** Lägger över gästens data på det konto som nu är inloggat och tar bort gästen. */
async function mergeGuest(token: string): Promise<void> {
  const { data } = await supabase.auth.getSession();
  const access = data.session?.access_token;
  if (!access) throw new LoginError('unknown');
  const res = await fetch(`${process.env.EXPO_PUBLIC_SUPABASE_URL}/functions/v1/merge-guest`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${access}`,
      apikey: process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY ?? '',
      'content-type': 'application/json',
    },
    body: JSON.stringify({ guest_access_token: token }),
  }).catch((e) => {
    throw new LoginError('network', e);
  });
  if (!res.ok) throw new LoginError('unknown', `merge-guest ${res.status}`);
}

/** Efter inloggningen: färsk JWT, och användardatan hämtas om om kontot byttes. */
async function finish(switchedAccount: boolean): Promise<void> {
  await supabase.auth.refreshSession();
  // Inloggningsarket: "Genom att skapa ett konto godkänner du Kroonas
  // riktlinjer" (brief 145). Godkännandet sparas när kontot är riktigt. Går
  // det inte visas arket för riktlinjerna vid nästa start.
  await supabase.rpc('accept_guidelines', { p_version: GUIDELINES_VERSION }).then(
    () => undefined,
    () => undefined,
  );
  if (switchedAccount) {
    // Gästens cache hör till ett konto som inte finns längre.
    queryClient.removeQueries({ queryKey: ['user'] });
    queryClient.removeQueries({ queryKey: ['importLocal'] });
  }
  await queryClient.invalidateQueries({ queryKey: ['user'] });
  // Vilka profiler och samlingar som syns beror på vem man följer (brief 144b).
  for (const key of VIEWER_KEYS) void queryClient.invalidateQueries({ queryKey: key });
}

/** Frågor vars svar beror på tittaren (RLS och följningar, brief 144b), utöver ['user']. */
const VIEWER_KEYS = [['people'], ['collections'], ['profileView'], ['ownerProfile']] as const;

// ---------------------------------------------------------------------------
// Apple
// ---------------------------------------------------------------------------

/** `created` = gästen blev ett nytt konto, `signed_in` = inloggad på ett konto som fanns. */
export type LoginResult = 'created' | 'signed_in';
export type AppleResult = LoginResult | 'cancelled';

export async function signInWithApple(): Promise<AppleResult> {
  const rawNonce = Crypto.randomUUID();
  const hashedNonce = await Crypto.digestStringAsync(Crypto.CryptoDigestAlgorithm.SHA256, rawNonce);
  let credential: AppleAuthentication.AppleAuthenticationCredential;
  try {
    credential = await AppleAuthentication.signInAsync({
      requestedScopes: [
        AppleAuthentication.AppleAuthenticationScope.FULL_NAME,
        AppleAuthentication.AppleAuthenticationScope.EMAIL,
      ],
      nonce: hashedNonce,
    });
  } catch (e) {
    if ((e as { code?: string }).code === 'ERR_REQUEST_CANCELED') return 'cancelled';
    throw new LoginError('apple', e);
  }
  const token = credential.identityToken;
  if (!token) throw new LoginError('apple', 'identityToken saknas');

  const guest = await guestToken();
  let switched = false;
  if (guest) {
    const linked = await supabase.auth.linkIdentity({ provider: 'apple', token, nonce: rawNonce });
    if (linked.error) {
      if (!EXISTS.has(linked.error.code ?? '')) throw new LoginError(kindOf(linked.error, 'apple'), linked.error);
      // Apple-kontot har redan ett Kroona-konto: logga in där och slå ihop.
      const signed = await supabase.auth.signInWithIdToken({ provider: 'apple', token, nonce: rawNonce });
      if (signed.error) throw new LoginError(kindOf(signed.error, 'apple'), signed.error);
      await mergeGuest(guest);
      switched = true;
    }
  } else {
    const signed = await supabase.auth.signInWithIdToken({ provider: 'apple', token, nonce: rawNonce });
    if (signed.error) throw new LoginError(kindOf(signed.error, 'apple'), signed.error);
  }

  // Apple skickar namnet bara första gången; databasen sätter det om namnet är tomt.
  const fullName = [credential.fullName?.givenName, credential.fullName?.familyName].filter(Boolean).join(' ').trim();
  if (fullName) await supabase.auth.updateUser({ data: { full_name: fullName } });

  await finish(switched);
  // Apples kod växlas mot en refresh-token på servern (brief 147), efter en
  // eventuell ihopslagning så att den hamnar på rätt konto. JWT:n läses nu,
  // innan anropet startar, så att en snabb utloggning inte byter konto.
  // Inloggningen väntar inte på det.
  const code = credential.authorizationCode;
  if (code) {
    const { data } = await supabase.auth.getSession();
    const access = data.session?.access_token;
    if (access) void saveAppleToken(code, access);
  }
  // Kopplad gäst = nytt konto; annars inloggning på ett konto som fanns.
  return guest && !switched ? 'created' : 'signed_in';
}

/**
 * Skickar Apples authorizationCode till Edge Function apple-token, som växlar
 * den mot en refresh-token och sparar den (brief 147). Provar en gång till vid
 * nätverksfel med samma JWT och ger sedan upp tyst. Koden gäller bara en gång,
 * så ett svar från servern (även ett fel) prövas inte igen. I Expo Go hör
 * koden till Expos app-id och Apple svarar nej; det är också tyst.
 * Koden loggas aldrig.
 */
async function saveAppleToken(code: string, access: string): Promise<void> {
  for (let attempt = 1; attempt <= 2; attempt++) {
    try {
      const res = await fetch(`${process.env.EXPO_PUBLIC_SUPABASE_URL}/functions/v1/apple-token`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${access}`,
          apikey: process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY ?? '',
          'content-type': 'application/json',
        },
        body: JSON.stringify({ authorization_code: code }),
      });
      if (!res.ok && __DEV__) {
        const body = (await res.json().catch(() => null)) as { error?: string } | null;
        console.warn('apple-token', res.status, body?.error ?? '');
      }
      return;
    } catch {
      // Nätverksfel: ett försök till.
    }
  }
}

// ---------------------------------------------------------------------------
// E-post med kod
// ---------------------------------------------------------------------------

/** `link` = gästen får e-posten (samma konto), `existing` = inloggning på ett konto som finns. */
export type EmailMode = 'link' | 'existing';

/** Skickar en kod. Returnerar vilket läge koden gäller. */
export async function startEmail(email: string): Promise<EmailMode> {
  const address = email.trim().toLowerCase();
  const guest = await guestToken();
  if (guest) {
    const { error } = await supabase.auth.updateUser({ email: address });
    if (!error) return 'link';
    if (!EXISTS.has(error.code ?? '')) throw new LoginError(kindOf(error), error);
  }
  // Kontot finns redan (eller ingen gäst): vanlig inloggning med kod, inget nytt konto.
  const { error } = await supabase.auth.signInWithOtp({ email: address, options: { shouldCreateUser: !guest } });
  if (error) throw new LoginError(kindOf(error), error);
  return 'existing';
}

/** Skickar koden igen (efter 60 sekunder i arket). */
export async function resendEmail(email: string, mode: EmailMode): Promise<void> {
  const address = email.trim().toLowerCase();
  const { error } =
    mode === 'link'
      ? await supabase.auth.resend({ type: 'email_change', email: address })
      : await supabase.auth.signInWithOtp({ email: address, options: { shouldCreateUser: false } });
  if (error) throw new LoginError(kindOf(error), error);
}

/** Kontrollerar koden och loggar in. */
export async function verifyEmail(email: string, code: string, mode: EmailMode): Promise<LoginResult> {
  const address = email.trim().toLowerCase();
  const token = code.replace(/\D/g, '');
  if (mode === 'link') {
    const { error } = await supabase.auth.verifyOtp({ email: address, token, type: 'email_change' });
    if (error) throw new LoginError(kindOf(error, 'code'), error);
    await finish(false);
    return 'created';
  }
  const guest = await guestToken();
  const { error } = await supabase.auth.verifyOtp({ email: address, token, type: 'email' });
  if (error) throw new LoginError(kindOf(error, 'code'), error);
  if (guest) await mergeGuest(guest);
  await finish(!!guest);
  return 'signed_in';
}

/** Koden är 6–8 siffror (längden styrs av projektets inställning). */
export const CODE_LENGTH = { min: 6, max: 8 } as const;

// ---------------------------------------------------------------------------
// Logga ut och radera konto (brief 90; fas05-datamodell, Del 2, beslut 7–8)
// ---------------------------------------------------------------------------

/**
 * Efter utloggning eller radering: lokal data och användarcachen bort, och en
 * ny anonym session (session.ts skapar den vid SIGNED_OUT). Den nya gästen får
 * förvalt följda av databasen.
 */
async function startOverAsGuest(): Promise<void> {
  await resetLocalData();
  queryClient.removeQueries({ queryKey: ['user'] });
  queryClient.removeQueries({ queryKey: ['importLocal'] });
  for (const key of VIEWER_KEYS) queryClient.removeQueries({ queryKey: key });
  await getAccessToken();
}

/** Loggar ut på den här enheten (övriga enheter förblir inloggade). */
export async function signOut(): Promise<void> {
  await supabase.auth.signOut({ scope: 'local' });
  await startOverAsGuest();
}

/**
 * Apple efter raderingen (brief 147): revoked = Kroona är borttagen hos Apple,
 * not_revoked = Apple gick inte att nå eller token saknas (användaren får ta
 * bort Kroona hos Apple själv), none = kontot hade ingen Apple-inloggning.
 */
export type AppleRevocation = 'revoked' | 'not_revoked' | 'none';

/**
 * Raderar kontot (riktigt eller gäst) med all data, via Edge Function
 * delete-account som läser användaren ur JWT:n. Kastar LoginError om det inte
 * gick; då har inget rensats. Returnerar hur det gick med Apple.
 */
export async function deleteAccount(): Promise<AppleRevocation> {
  const { data } = await supabase.auth.getSession();
  const access = data.session?.access_token;
  if (!access) throw new LoginError('network');
  const res = await fetch(`${process.env.EXPO_PUBLIC_SUPABASE_URL}/functions/v1/delete-account`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${access}`, apikey: process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY ?? '' },
  }).catch((e) => {
    throw new LoginError('network', e);
  });
  if (!res.ok) throw new LoginError('unknown', `delete-account ${res.status}`);
  const body = (await res.json().catch(() => null)) as { apple?: unknown } | null;
  const apple: AppleRevocation = body?.apple === 'revoked' || body?.apple === 'not_revoked' ? body.apple : 'none';
  // Användaren finns inte längre; utloggningen rensar bara sessionen på enheten.
  await supabase.auth.signOut({ scope: 'local' }).catch(() => undefined);
  await startOverAsGuest();
  return apple;
}
