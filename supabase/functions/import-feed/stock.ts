// Lagret ur källan (brief 114): Kroona visar aldrig knapphet som inte är sann.
// Bara det filen uttryckligen anger används; saknas uppgiften är lagret okänt
// (null) och appen säger inget om det. Ingen härledning, ingen gissning.
// Ordning: ett uttryckligt antal (stock_quantity, number_available) går först,
// sedan en lagerstatus i text (stock_status), sist ja/nej-kolumnen in_stock.
// Ren modul utan Deno-API:er, så att kontrollerna kan köra den i Node.

/** "Få kvar" bara när källans antal är högst så här många (och minst 1). */
export const FEW_LEFT_MAX = 3;

/** Samma värden som databasens enum `stock_status`; null = källan anger inget. */
export type SourceStock = "in_stock" | "low" | "out" | null;

type Row = Record<string, string | undefined>;

function quantity(row: Row): number | null {
  for (const key of ["stock_quantity", "number_available"]) {
    const v = (row[key] ?? "").trim();
    if (/^\d+$/.test(v)) return Number(v);
  }
  return null;
}

export function stockFrom(row: Row): SourceStock {
  const n = quantity(row);
  if (n !== null) return n === 0 ? "out" : n <= FEW_LEFT_MAX ? "low" : "in_stock";

  const status = (row.stock_status ?? "").trim().toLowerCase();
  if (status) {
    if (/out|slut|sold|ej i lager|inte i lager|unavailable/.test(status)) return "out";
    if (/low|few|få kvar|limited/.test(status)) return "low";
    if (/in.?stock|i lager|available|yes|ja/.test(status)) return "in_stock";
  }

  const flag = (row.in_stock ?? "").trim().toLowerCase();
  if (["1", "true", "yes", "y", "ja"].includes(flag)) return "in_stock";
  if (["0", "false", "no", "n", "nej"].includes(flag)) return "out";
  return null;
}
