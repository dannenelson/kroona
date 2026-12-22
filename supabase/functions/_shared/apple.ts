// supabase/functions/_shared/apple.ts
//
// Apple-kod för apple-token och delete-account (brief 147, App Store 5.1.1(v)).
// - Klienthemligheten: en kort JWT (ES256, 5 minuter) som skapas per anrop ur
//   secrets. Den skrivs aldrig till fil eller logg.
// - exchangeCode: authorizationCode → refresh_token (/auth/token).
// - revokeToken: återkallar en refresh_token (/auth/revoke).
// Inget här loggar. Fel returneras som en kort felkod: Apples egen
// (invalid_grant, invalid_client …) eller timeout, network, bad_response,
// invalid_key (nyckeln går inte att läsa); not_configured sätts av anroparen.
// Resten av Apples svar lämnar aldrig filen.
//
// Filen använder bara Web Crypto, fetch, atob och btoa, så att den går att
// köra både i Deno och i Node (scripts/verify-apple-secret.ts). Secrets läses
// därför av anroparen (readAppleConfig med Deno.env.get).

export const APPLE_CLIENT_ID = "com.kroona.app";
const APPLE = "https://appleid.apple.com";
/** Klienthemlighetens livstid (Apple tillåter upp till sex månader; vi skapar en per anrop). */
const SECRET_TTL_S = 5 * 60;
const TIMEOUT_MS = 8000;

export type AppleConfig = { teamId: string; keyId: string; privateKey: string; clientId: string };

/** Konfigurationen ur secrets, eller null om något saknas. */
export function readAppleConfig(get: (name: string) => string | undefined): AppleConfig | null {
  const teamId = get("APPLE_TEAM_ID")?.trim();
  const keyId = get("APPLE_KEY_ID")?.trim();
  const privateKey = get("APPLE_PRIVATE_KEY");
  if (!teamId || !keyId || !privateKey) return null;
  return { teamId, keyId, privateKey, clientId: APPLE_CLIENT_ID };
}

// --- Klienthemligheten --------------------------------------------------------

function base64url(bytes: Uint8Array): string {
  let binary = "";
  for (const b of bytes) binary += String.fromCharCode(b);
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

const utf8 = (s: string) => new TextEncoder().encode(s);

/** .p8-innehållet (PKCS#8 i PEM) som bytes. Klarar riktiga radbrytningar och "\n". */
function pemToPkcs8(pem: string): ArrayBuffer {
  const body = pem
    .replace(/\\n/g, "\n")
    .replace(/-----BEGIN PRIVATE KEY-----|-----END PRIVATE KEY-----/g, "")
    .replace(/\s+/g, "");
  const binary = atob(body);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return bytes.buffer as ArrayBuffer;
}

/**
 * Klienthemligheten: JWT med header { alg: ES256, kid } och fälten iss (team),
 * iat, exp (högst 5 minuter), aud (https://appleid.apple.com) och sub (app-id).
 * Web Crypto ger signaturen som r || s (64 byte), som JWS kräver.
 */
export async function appleClientSecret(config: AppleConfig, nowSeconds = Math.floor(Date.now() / 1000)): Promise<string> {
  const key = await crypto.subtle.importKey(
    "pkcs8",
    pemToPkcs8(config.privateKey),
    { name: "ECDSA", namedCurve: "P-256" },
    false,
    ["sign"],
  );
  const header = { alg: "ES256", kid: config.keyId, typ: "JWT" };
  const payload = { iss: config.teamId, iat: nowSeconds, exp: nowSeconds + SECRET_TTL_S, aud: APPLE, sub: config.clientId };
  const input = `${base64url(utf8(JSON.stringify(header)))}.${base64url(utf8(JSON.stringify(payload)))}`;
  const signature = new Uint8Array(await crypto.subtle.sign({ name: "ECDSA", hash: "SHA-256" }, key, utf8(input)));
  return `${input}.${base64url(signature)}`;
}

// --- Anropen till Apple -------------------------------------------------------

/** Apples felkoder (RFC 6749 och Apples TokenResponse). Allt annat blir apple_error. */
const APPLE_ERRORS = new Set([
  "invalid_request",
  "invalid_client",
  "invalid_grant",
  "unauthorized_client",
  "unsupported_grant_type",
  "invalid_scope",
]);

export type AppleError = string;

async function post(path: string, form: Record<string, string>): Promise<{ status: number; body: unknown } | { error: AppleError }> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  try {
    const res = await fetch(`${APPLE}${path}`, {
      method: "POST",
      headers: { "content-type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams(form).toString(),
      signal: controller.signal,
    });
    const text = await res.text();
    let body: unknown = null;
    try {
      body = text ? JSON.parse(text) : null;
    } catch {
      body = null;
    }
    return { status: res.status, body };
  } catch (e) {
    return { error: (e as { name?: string })?.name === "AbortError" ? "timeout" : "network" };
  } finally {
    clearTimeout(timer);
  }
}

function appleErrorOf(body: unknown): AppleError {
  const code = (body as { error?: unknown } | null)?.error;
  return typeof code === "string" && APPLE_ERRORS.has(code) ? code : "apple_error";
}

/** Fälten i en JWT utan att kontrollera signaturen (svaret kommer direkt från Apple över TLS). */
function jwtPayload(token: unknown): Record<string, unknown> | null {
  if (typeof token !== "string") return null;
  const part = token.split(".")[1];
  if (!part) return null;
  try {
    const b64 = part.replace(/-/g, "+").replace(/_/g, "/").padEnd(Math.ceil(part.length / 4) * 4, "=");
    const binary = atob(b64);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
    const parsed = JSON.parse(new TextDecoder().decode(bytes));
    return parsed && typeof parsed === "object" ? parsed : null;
  } catch {
    return null;
  }
}

/** Klienthemligheten, eller null om nyckeln inte går att läsa (felet själv kan innehålla nyckeldata och loggas inte). */
async function secretOrNull(config: AppleConfig): Promise<string | null> {
  try {
    return await appleClientSecret(config);
  } catch {
    return null;
  }
}

/** Apple-identitetens sub i Supabase (auth.identities), eller null om kontot saknar Apple. */
export function appleSubOf(user: { identities?: { provider?: string; id?: string; identity_data?: Record<string, unknown> }[] | null }): string | null {
  const identity = user.identities?.find((i) => i.provider === "apple");
  if (!identity) return null;
  const sub = identity.identity_data?.sub ?? identity.id;
  return typeof sub === "string" && sub ? sub : null;
}

export type ExchangeResult = { ok: true; refreshToken: string; sub: string; aud: unknown } | { ok: false; error: AppleError };

/** Växlar authorizationCode mot en refresh_token, med Apple-användarens sub och aud. */
export async function exchangeCode(config: AppleConfig, code: string): Promise<ExchangeResult> {
  const secret = await secretOrNull(config);
  if (!secret) return { ok: false, error: "invalid_key" };
  const res = await post("/auth/token", {
    client_id: config.clientId,
    client_secret: secret,
    code,
    grant_type: "authorization_code",
  });
  if ("error" in res) return { ok: false, error: res.error };
  if (res.status !== 200) return { ok: false, error: appleErrorOf(res.body) };
  const body = res.body as { refresh_token?: unknown; id_token?: unknown } | null;
  const claims = jwtPayload(body?.id_token);
  const sub = claims?.sub;
  if (typeof body?.refresh_token !== "string" || typeof sub !== "string") return { ok: false, error: "bad_response" };
  return { ok: true, refreshToken: body.refresh_token, sub, aud: claims?.aud };
}

/** Återkallar en refresh_token. Apple svarar 200 när den är återkallad (eller redan ogiltig). */
export async function revokeToken(config: AppleConfig, refreshToken: string): Promise<{ ok: true } | { ok: false; error: AppleError }> {
  const secret = await secretOrNull(config);
  if (!secret) return { ok: false, error: "invalid_key" };
  const res = await post("/auth/revoke", {
    client_id: config.clientId,
    client_secret: secret,
    token: refreshToken,
    token_type_hint: "refresh_token",
  });
  if ("error" in res) return { ok: false, error: res.error };
  return res.status === 200 ? { ok: true } : { ok: false, error: appleErrorOf(res.body) };
}
