/// <reference types="node" />
// En fetch för testskriptens Supabase-klienter som tål ett ostadigt nät
// (fynd brief 149). Kastar själva anropet ett nätfel (ingen kontakt, avbruten
// anslutning) görs högst tre nya försök med kort väntan, och varje omförsök
// skrivs ut med ⚠️. Ett svar från servern försöks aldrig igen, inte heller ett
// felsvar. Ett omförsök kan ge "finns redan" om det första anropet ändå gick fram.

const MAX_RETRIES = 3;
const WAIT_MS = 400;

/** Nätfelen som försöks igen. Undici (Node) kastar TypeError "fetch failed" med orsaken i cause. */
const NETWORK_CODES = new Set([
  'ECONNRESET',
  'ECONNREFUSED',
  'ETIMEDOUT',
  'EPIPE',
  'ENOTFOUND',
  'EAI_AGAIN',
  'ENETUNREACH',
  'EHOSTUNREACH',
  'UND_ERR_SOCKET',
  'UND_ERR_CONNECT_TIMEOUT',
  'UND_ERR_HEADERS_TIMEOUT',
  'UND_ERR_BODY_TIMEOUT',
  'UND_ERR_CLOSED',
]);

let retries = 0;

/** Antalet omförsök hittills i körningen. */
export function retryCount(): number {
  return retries;
}

function networkErrorCode(error: unknown): string | null {
  if (!(error instanceof Error) || error.name === 'AbortError') return null;
  const cause = (error as { cause?: { code?: string; name?: string } }).cause;
  if (cause?.code && NETWORK_CODES.has(cause.code)) return cause.code;
  if (error instanceof TypeError && error.message === 'fetch failed') return cause?.code ?? cause?.name ?? 'fetch failed';
  return null;
}

function describe(input: RequestInfo | URL, init?: RequestInit): string {
  const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;
  const method = init?.method ?? (typeof input === 'object' && 'method' in input ? input.method : 'GET');
  const { pathname } = new URL(url);
  return `${method} ${pathname}`;
}

export const retryFetch: typeof fetch = async (input, init) => {
  for (let attempt = 0; ; attempt++) {
    try {
      // En Request kan bara läsas en gång: varje försök får en egen kopia.
      return await fetch(input instanceof Request ? input.clone() : input, init);
    } catch (error) {
      const code = networkErrorCode(error);
      if (!code || attempt >= MAX_RETRIES) throw error;
      retries++;
      console.log(`⚠️  nätfel (${code}) vid ${describe(input, init)}, försöker igen (${attempt + 1}/${MAX_RETRIES})`);
      await new Promise((resolve) => setTimeout(resolve, WAIT_MS * (attempt + 1)));
    }
  }
};

/** Klientinställningarna för testskripten: ingen sparad session, och fetch som tål nätfel. */
export const noSession = {
  auth: { persistSession: false, autoRefreshToken: false },
  global: { fetch: retryFetch },
};
