/// <reference types="node" />
// Kontroller för butikskortet (brief 117), körs av db:verify.
// - Butiksbetyg (DUMMYDATA) finns för alla organisationer med erbjudanden.
// Logotyperna kontrolleras i verify-logos.ts (brief 118).
import type { Client } from 'pg';

type Report = (ok: boolean, label: string, detail?: string) => void;

export async function checkOfferCard(pg: Client, report: Report) {
  const missing = (
    await pg.query<{ slug: string }>(
      `select o.slug from public.organizations o
       where exists (select 1 from public.offers f where f.seller_organization_id = o.id)
         and (o.rating is null or o.rating not between 0 and 5 or o.review_count is null)`,
    )
  ).rows.map((r) => r.slug);
  report(missing.length === 0, 'butiksbetyg (demo) och antal omdömen för alla butiker och tjänster med erbjudanden', missing.join(', '));

}
