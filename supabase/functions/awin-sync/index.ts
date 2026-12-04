// supabase/functions/awin-sync/index.ts
//
// Hämtar Kroonas transaktioner från Awin (brief 105, steg E3) och skickar dem
// en och en till public.network_transaction_upsert, som sparar transaktionen,
// matchar clickref och skapar eller uppdaterar köpet. Varje körning skrivs till
// public.network_sync_runs.
//
// - Startas av pg_cron (var sjätte timme, minut 13) via pg_net, eller av
//   public.admin_network_sync_now(). Båda läser hemligheten ur Vault.
// - Behörighet: rubriken x-kroona-sync-secret måste vara AWIN_SYNC_SECRET.
//   Utan rätt hemlighet: 401, och ingenting görs. verify_jwt = false i config.toml.
// - Fönster: senaste 31 dagarna efter transaktionsdatum och efter
//   valideringsdatum (fångar statusbyten på äldre köp). Dubbletter slås ihop på id.
// - Annonsörerna är sources.program_id där network = 'awin' och källan är aktiv.
// - Fel från Awin (t.ex. utgången token) sparas i körningen; svaret är ändå 200.
//
// Secrets: AWIN_API_TOKEN, AWIN_PUBLISHER_ID, AWIN_SYNC_SECRET.
// Deploy: npx supabase functions deploy awin-sync --use-api

import { createClient } from "npm:@supabase/supabase-js@2.120.0";
import { AwinError, fetchTransactions } from "./awin.ts";
import { dedupe, mapTransaction, windows } from "./map.ts";

const SUPABASE_URL = Deno.env.get("SUPABASE_URL");
const SERVICE_ROLE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
const SYNC_SECRET = Deno.env.get("AWIN_SYNC_SECRET");
const AWIN_TOKEN = Deno.env.get("AWIN_API_TOKEN");
const PUBLISHER_ID = Deno.env.get("AWIN_PUBLISHER_ID");

const NETWORK = "awin";
const MAX_ERRORS = 100;

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json", "Cache-Control": "no-store" },
  });
}

/** Jämför i konstant tid (för lika långa strängar). */
function sameSecret(a: string, b: string): boolean {
  const x = new TextEncoder().encode(a);
  const y = new TextEncoder().encode(b);
  let diff = x.length ^ y.length;
  for (let i = 0; i < Math.max(x.length, y.length); i++) diff |= (x[i] ?? 0) ^ (y[i] ?? 0);
  return diff === 0;
}

type Counts = {
  fetched_count: number;
  new_count: number;
  changed_count: number;
  unchanged_count: number;
  unknown_advertiser_count: number;
  failed_count: number;
};

type UpsertResult = { result: string; error?: string; network_status?: string };

Deno.serve(async (req) => {
  if (req.method !== "POST") return json({ error: "method_not_allowed" }, 405);
  if (!SUPABASE_URL || !SERVICE_ROLE_KEY || !SYNC_SECRET) {
    console.error("SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY eller AWIN_SYNC_SECRET saknas");
    return json({ error: "server_misconfigured" }, 500);
  }
  const given = req.headers.get("x-kroona-sync-secret") ?? "";
  if (!given || !sameSecret(given, SYNC_SECRET)) return json({ error: "unauthorized" }, 401);

  const db = createClient(SUPABASE_URL, SERVICE_ROLE_KEY, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  const { data: run, error: runError } = await db
    .from("network_sync_runs")
    .insert({ network: NETWORK })
    .select("id")
    .single();
  if (runError || !run) {
    console.error(`network_sync_runs: ${runError?.message}`);
    return json({ error: "server_error" }, 500);
  }

  const counts: Counts = {
    fetched_count: 0, new_count: 0, changed_count: 0, unchanged_count: 0, unknown_advertiser_count: 0, failed_count: 0,
  };
  const errors: { transaction_id: string | null; error: string }[] = [];
  const windowLog: { dateType: string; startDate: string; endDate: string; fetched: number }[] = [];
  let fatal: string | null = null;

  const addError = (transaction_id: string | null, error: string) => {
    counts.failed_count++;
    if (errors.length < MAX_ERRORS) errors.push({ transaction_id, error });
  };

  try {
    if (!AWIN_TOKEN || !PUBLISHER_ID) throw new AwinError("AWIN_API_TOKEN eller AWIN_PUBLISHER_ID saknas");

    const { data: sources, error: srcError } = await db
      .from("sources")
      .select("program_id")
      .eq("network", NETWORK)
      .eq("is_active", true)
      .not("program_id", "is", null);
    if (srcError) throw new Error(`sources: ${srcError.message}`);
    const advertiserIds = [...new Set((sources ?? []).map((s) => String(s.program_id)))].sort();
    if (advertiserIds.length === 0) throw new AwinError("Inga aktiva Awin-källor med program_id");

    const all: unknown[] = [];
    for (const window of windows(new Date())) {
      const list = await fetchTransactions({ publisherId: PUBLISHER_ID, token: AWIN_TOKEN, advertiserIds, window });
      windowLog.push({ ...window, fetched: list.length });
      all.push(...list);
    }
    const transactions = dedupe(all);
    counts.fetched_count = transactions.length;

    for (const t of transactions) {
      const mapped = mapTransaction(t);
      let payload: Record<string, unknown>;
      if (mapped.ok) {
        payload = mapped.body;
      } else if (mapped.transaction_id) {
        payload = {
          transaction_id: mapped.transaction_id,
          advertiser_id: mapped.advertiser_id,
          format_error: mapped.error,
          raw: t,
        };
      } else {
        addError(null, `${mapped.error} (${JSON.stringify(t).slice(0, 300)})`);
        continue;
      }

      const { data, error } = await db.rpc("network_transaction_upsert", { p_network: NETWORK, p_payload: payload });
      if (error) {
        addError(String(payload.transaction_id), error.message);
        continue;
      }
      const result = data as UpsertResult;
      switch (result.result) {
        case "new": counts.new_count++; break;
        case "changed": counts.changed_count++; break;
        case "unchanged": counts.unchanged_count++; break;
        case "unknown_advertiser": counts.unknown_advertiser_count++; break;
        case "format_error": addError(String(payload.transaction_id), result.error ?? "okänt format"); break;
        case "invalid_amount": addError(String(payload.transaction_id), "negativt belopp, inget köp"); break;
        case "paid_conflict":
          addError(String(payload.transaction_id), `köpet är Paid men Awin säger ${result.network_status}`);
          break;
        default: addError(String(payload.transaction_id), `okänt svar: ${result.result}`);
      }
    }
  } catch (e) {
    fatal = e instanceof Error ? e.message : String(e);
    if (!(e instanceof AwinError)) console.error(`awin-sync: ${fatal}`);
  }

  const summary = { ...counts, windows: windowLog, error: fatal, errors, finished_at: new Date().toISOString() };
  const { error: finishError } = await db.from("network_sync_runs").update(summary).eq("id", run.id);
  if (finishError) console.error(`network_sync_runs (slut): ${finishError.message}`);

  return json({ run_id: run.id, ...summary });
});
