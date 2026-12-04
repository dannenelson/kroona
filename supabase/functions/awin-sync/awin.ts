// supabase/functions/awin-sync/awin.ts
//
// Hämtar transaktioner från Awins Publisher API (brief 105). Ingen Deno-kod,
// och fetch och väntan går att byta ut, så att felvägarna kan testas från
// scripts/tracking-verify.ts.
//
// GET https://api.awin.com/publishers/{publisherId}/transactions/
//   ?startDate&endDate (yyyy-MM-ddThh:mm:ss, högst 31 dagar)&timezone=UTC
//   &dateType=transaction|validation&advertiserId=<kommalista>
// Behörighet: Authorization: Bearer <token> (help.awin.com, API authentication).
// Gräns: 20 anrop per minut och användare (Legacy APIs). En körning gör 2.

import type { Window } from "./map.ts";

export const TOKEN_ERROR = "Awin-token ogiltig eller utgången";

export class AwinError extends Error {}

type FetchLike = (url: string, init: { headers: Record<string, string> }) => Promise<Response>;

export type FetchOptions = {
  publisherId: string;
  token: string;
  advertiserIds: string[];
  window: Window;
  fetchImpl?: FetchLike;
  sleep?: (ms: number) => Promise<void>;
};

const MAX_WAIT_MS = 30_000;
const DEFAULT_WAIT_MS = 10_000;

export function transactionsUrl(o: Pick<FetchOptions, "publisherId" | "advertiserIds" | "window">): string {
  const q = new URLSearchParams({
    startDate: o.window.startDate,
    endDate: o.window.endDate,
    timezone: "UTC",
    dateType: o.window.dateType,
    advertiserId: o.advertiserIds.join(","),
  });
  return `https://api.awin.com/publishers/${encodeURIComponent(o.publisherId)}/transactions/?${q}`;
}

/** Retry-After i sekunder eller som datum → millisekunder, högst 30 s. */
export function retryAfterMs(header: string | null, now = Date.now()): number {
  if (!header) return DEFAULT_WAIT_MS;
  const secs = Number(header);
  if (Number.isFinite(secs) && secs >= 0) return Math.min(secs * 1000, MAX_WAIT_MS);
  const at = Date.parse(header);
  if (!Number.isNaN(at)) return Math.min(Math.max(at - now, 0), MAX_WAIT_MS);
  return DEFAULT_WAIT_MS;
}

export async function fetchTransactions(o: FetchOptions): Promise<unknown[]> {
  const doFetch: FetchLike = o.fetchImpl ?? ((url, init) => fetch(url, init));
  const sleep = o.sleep ?? ((ms: number) => new Promise<void>((r) => setTimeout(r, ms)));
  const url = transactionsUrl(o);
  const init = { headers: { Authorization: `Bearer ${o.token}`, Accept: "application/json" } };

  let res = await doFetch(url, init);
  if (res.status === 429) {
    await res.body?.cancel();
    await sleep(retryAfterMs(res.headers.get("Retry-After")));
    res = await doFetch(url, init);
    if (res.status === 429) {
      await res.body?.cancel();
      throw new AwinError("Awin: för många anrop (429), även efter nytt försök");
    }
  }
  if (res.status === 401 || res.status === 403) {
    await res.body?.cancel();
    throw new AwinError(TOKEN_ERROR);
  }
  if (!res.ok) {
    const text = (await res.text().catch(() => "")).slice(0, 200);
    throw new AwinError(`Awin svarade ${res.status}${text ? `: ${text}` : ""}`);
  }
  const data = await res.json().catch(() => undefined);
  if (!Array.isArray(data)) throw new AwinError("Awin: oväntat svar (inte en lista)");
  return data;
}
