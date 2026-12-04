// supabase/functions/go/link.ts
//
// Länken som klicket skickar användaren till (brief 103). En ren funktion utan
// beroenden, så att den kan testas direkt från scripts/tracking-verify.ts.
//
// - direct: cid=<click_id> läggs till (en befintlig cid ersätts). Övriga
//   parametrar och #fragment behålls som de är.
// - network + awin: clickref=<click_id> läggs in direkt före destinationen,
//   `ued` (cread.php) eller `p` (pclick.php), som Awin kräver. En befintlig
//   clickref tas bort. Allt från `ued=` och framåt lämnas orört, eftersom
//   destinationsadressen kan ha egna parametrar. Saknas både ued och p läggs
//   clickref sist och en varning returneras.
// - Andra nätverk eller kanal none: länken lämnas oförändrad, med en varning.
//
// Awin tillåter högst 250 tecken i clickref och inte tecknen #&+. Ett click_id
// är alltid kr_ + 12 tecken a–z0–9, så det håller sig inom det.

export type Channel = "direct" | "network" | "none";

export type Target = { url: string; warning?: string };

const CLICK_ID = /^kr_[a-z0-9]{12}$/;

/** Delar en adress i bas, frågesträng (utan ?) och fragment (med #). */
function split(url: string): { base: string; query: string; hash: string } {
  const hashAt = url.indexOf("#");
  const hash = hashAt >= 0 ? url.slice(hashAt) : "";
  const rest = hashAt >= 0 ? url.slice(0, hashAt) : url;
  const queryAt = rest.indexOf("?");
  return queryAt >= 0
    ? { base: rest.slice(0, queryAt), query: rest.slice(queryAt + 1), hash }
    : { base: rest, query: "", hash };
}

function join(base: string, params: string[], hash: string): string {
  const query = params.filter((p) => p !== "").join("&");
  return `${base}${query ? `?${query}` : ""}${hash}`;
}

const nameOf = (param: string) => param.split("=")[0].toLowerCase();

export function directTarget(url: string, clickId: string): string {
  const { base, query, hash } = split(url);
  const params = query ? query.split("&").filter((p) => nameOf(p) !== "cid") : [];
  return join(base, [...params, `cid=${clickId}`], hash);
}

export function awinTarget(url: string, clickId: string): Target {
  // Awins länkar har inget eget fragment; ett # efter ued hör till destinationen.
  const queryAt = url.indexOf("?");
  if (queryAt < 0) return { url: `${url}?clickref=${clickId}`, warning: "awin_link_without_query" };
  const base = url.slice(0, queryAt);
  const params = url.slice(queryAt + 1).split("&");
  const out: string[] = [];
  for (let i = 0; i < params.length; i++) {
    const name = nameOf(params[i]);
    if (name === "ued") {
      // Destinationen: clickref före, resten orört.
      out.push(`clickref=${clickId}`, ...params.slice(i));
      return { url: `${base}?${out.join("&")}` };
    }
    if (name === "clickref") continue;
    if (name === "p") out.push(`clickref=${clickId}`, params[i]);
    else out.push(params[i]);
  }
  if (out.some((p) => p === `clickref=${clickId}`)) return { url: `${base}?${out.join("&")}` };
  return { url: `${base}?${[...out, `clickref=${clickId}`].join("&")}`, warning: "awin_link_without_ued_or_p" };
}

/** Länken användaren skickas till. Kastar om click_id har fel form. */
export function buildTarget(url: string, clickId: string, channel: Channel, network: string | null): Target {
  if (!CLICK_ID.test(clickId)) throw new Error(`Ogiltigt click_id: ${clickId}`);
  if (channel === "direct") return { url: directTarget(url, clickId) };
  if (channel === "network" && network === "awin") return awinTarget(url, clickId);
  return { url, warning: `unsupported_channel:${channel}/${network ?? "none"}` };
}

/** kr_ + 12 tecken a–z0–9, kryptografiskt slumpade (utan skevhet). */
export function newClickId(): string {
  const alphabet = "abcdefghijklmnopqrstuvwxyz0123456789"; // 36 tecken
  let id = "";
  while (id.length < 12) {
    const bytes = crypto.getRandomValues(new Uint8Array(16));
    for (const b of bytes) {
      // 252 = 7 × 36: högre värden kastas, så att alla tecken är lika troliga.
      if (b < 252 && id.length < 12) id += alphabet[b % 36];
    }
  }
  return `kr_${id}`;
}
