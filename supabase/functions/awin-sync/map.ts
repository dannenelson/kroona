// supabase/functions/awin-sync/map.ts
//
// Mappningen från Awins transaktion till kroppen för
// public.network_transaction_upsert (brief 105). Ren modul utan beroenden, så
// att den kan testas direkt från scripts/tracking-verify.ts (som go/link.ts).
//
// Fältnamnen (se docs/briefs/105-rapport.md för källa per fält):
//   id, advertiserId, commissionStatus, saleAmount { amount, currency },
//   commissionAmount { amount, currency }, transactionDate, validationDate,
//   clickRefs { clickRef } eller clickRef, amended, paidToPublisher, paymentId.
//
// Ingen gissning: saknas ett obligatoriskt fält (id, advertiserId, status,
// belopp, provision, valuta, transaktionsdatum) blir resultatet
// { ok: false, error: "okänt format: <fält>" }, och inget köp skapas.

export type NetworkStatus = "pending" | "approved" | "declined" | "deleted";

export type NetworkBody = {
  transaction_id: string;
  advertiser_id: string;
  click_ref: string | null;
  network_status: NetworkStatus;
  paid_to_publisher: boolean;
  sale_amount_minor: number;
  commission_minor: number;
  currency: string;
  transaction_date: string;
  validation_date: string | null;
  amended: boolean;
  raw: unknown;
};

export type Mapped =
  | { ok: true; body: NetworkBody }
  | { ok: false; error: string; transaction_id: string | null; advertiser_id: string | null };

const STATUSES: NetworkStatus[] = ["pending", "approved", "declined", "deleted"];

type Obj = Record<string, unknown>;
const isObj = (v: unknown): v is Obj => typeof v === "object" && v !== null && !Array.isArray(v);

/** Ett id (tal eller sträng av siffror/tecken) som text, annars null. */
function idText(v: unknown): string | null {
  if (typeof v === "number" && Number.isSafeInteger(v) && v >= 0) return String(v);
  if (typeof v === "string" && /^[A-Za-z0-9_-]{1,100}$/.test(v.trim())) return v.trim();
  return null;
}

/**
 * Belopp i kronor (tal eller sträng, t.ex. 499.2 eller "499.20") → ören.
 * Räknas på texten, så att 0.1 + 0.2-fel inte uppstår. Tredje decimalen
 * avrundas (halva bort från noll). Annars null.
 */
export function toMinor(v: unknown): number | null {
  let s: string;
  if (typeof v === "number") {
    if (!Number.isFinite(v)) return null;
    s = v.toFixed(3);
  } else if (typeof v === "string") {
    s = v.trim();
  } else {
    return null;
  }
  const m = s.match(/^(-)?(\d{1,12})(?:\.(\d+))?$/);
  if (!m) return null;
  const sign = m[1] ? -1 : 1;
  const frac = (m[3] ?? "").padEnd(3, "0");
  let minor = Number(m[2]) * 100 + Number(frac.slice(0, 2));
  if (Number(frac[2]) >= 5) minor += 1;
  return minor === 0 ? 0 : sign * minor;
}

/** ISO-datum. Utan tidszon tolkas det som UTC (vi frågar alltid med timezone=UTC). */
export function toIsoUtc(v: unknown): string | null {
  if (typeof v !== "string") return null;
  const s = v.trim();
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d+)?(Z|[+-]\d{2}:?\d{2})?$/.test(s)) return null;
  const withZone = /(Z|[+-]\d{2}:?\d{2})$/.test(s) ? s : `${s}Z`;
  const t = Date.parse(withZone);
  return Number.isNaN(t) ? null : new Date(t).toISOString();
}

function clickRefOf(t: Obj): string | null {
  const nested = isObj(t.clickRefs) ? t.clickRefs.clickRef : undefined;
  const v = nested ?? t.clickRef;
  if (typeof v !== "string") return null;
  const s = v.trim();
  return s.length > 0 && s.length <= 250 ? s : null;
}

export function mapTransaction(t: unknown): Mapped {
  const tx = isObj(t) ? t : {};
  const transaction_id = idText(tx.id);
  const advertiser_id = idText(tx.advertiserId);
  const fail = (error: string): Mapped => ({ ok: false, error, transaction_id, advertiser_id });
  const unknown = (field: string) => fail(`okänt format: ${field}`);

  if (!isObj(t)) return unknown("transaktion");
  if (!transaction_id) return unknown("id");
  if (!advertiser_id) return unknown("advertiserId");

  const status = typeof tx.commissionStatus === "string" ? tx.commissionStatus.trim().toLowerCase() : "";
  if (!STATUSES.includes(status as NetworkStatus)) return unknown("commissionStatus");

  if (!isObj(tx.saleAmount)) return unknown("saleAmount");
  if (!isObj(tx.commissionAmount)) return unknown("commissionAmount");
  const sale = toMinor(tx.saleAmount.amount);
  if (sale === null) return unknown("saleAmount.amount");
  const commission = toMinor(tx.commissionAmount.amount);
  if (commission === null) return unknown("commissionAmount.amount");

  const currency = typeof tx.saleAmount.currency === "string" ? tx.saleAmount.currency.trim().toUpperCase() : "";
  if (!/^[A-Z]{3}$/.test(currency)) return unknown("saleAmount.currency");
  if (tx.commissionAmount.currency !== undefined && tx.commissionAmount.currency !== null) {
    const cc = typeof tx.commissionAmount.currency === "string" ? tx.commissionAmount.currency.trim().toUpperCase() : "";
    if (!/^[A-Z]{3}$/.test(cc)) return unknown("commissionAmount.currency");
    if (cc !== currency) return fail(`olika valutor: ${currency} och ${cc}`);
  }

  const transaction_date = toIsoUtc(tx.transactionDate);
  if (!transaction_date) return unknown("transactionDate");
  let validation_date: string | null = null;
  if (tx.validationDate !== undefined && tx.validationDate !== null && tx.validationDate !== "") {
    validation_date = toIsoUtc(tx.validationDate);
    if (!validation_date) return unknown("validationDate");
  }

  // Valfria fält: saknas de är transaktionen inte ändrad respektive inte utbetald.
  if (tx.amended !== undefined && tx.amended !== null && typeof tx.amended !== "boolean") return unknown("amended");
  if (tx.paidToPublisher !== undefined && tx.paidToPublisher !== null && typeof tx.paidToPublisher !== "boolean") {
    return unknown("paidToPublisher");
  }
  const paymentId = typeof tx.paymentId === "number" ? tx.paymentId : Number(tx.paymentId ?? 0);
  const paid = tx.paidToPublisher === true || (Number.isFinite(paymentId) && paymentId > 0);

  return {
    ok: true,
    body: {
      transaction_id,
      advertiser_id,
      click_ref: clickRefOf(tx),
      network_status: status as NetworkStatus,
      paid_to_publisher: paid,
      sale_amount_minor: sale,
      commission_minor: commission,
      currency,
      transaction_date,
      validation_date,
      amended: tx.amended === true,
      raw: t,
    },
  };
}

export type DateType = "transaction" | "validation";
export type Window = { dateType: DateType; startDate: string; endDate: string };

/** yyyy-MM-ddTHH:mm:ss i UTC, som Awin vill ha. */
export function awinDate(d: Date): string {
  return d.toISOString().slice(0, 19);
}

/** Två fönster: senaste 31 dagarna (minus en minut) efter transaktions- och valideringsdatum. */
export function windows(now: Date): Window[] {
  const end = awinDate(now);
  const start = awinDate(new Date(now.getTime() - 31 * 24 * 60 * 60 * 1000 + 60 * 1000));
  return (["transaction", "validation"] as const).map((dateType) => ({ dateType, startDate: start, endDate: end }));
}

/** Slår ihop transaktioner med samma id (den sista vinner). Rader utan id behålls. */
export function dedupe(list: unknown[]): unknown[] {
  const byId = new Map<string, unknown>();
  const noId: unknown[] = [];
  for (const t of list) {
    const id = isObj(t) ? idText(t.id) : null;
    if (id) byId.set(id, t);
    else noId.push(t);
  }
  return [...byId.values(), ...noId];
}
