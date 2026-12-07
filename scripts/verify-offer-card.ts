/// <reference types="node" />
// Kontroller för butikskortet (brief 117), körs av db:verify.
// - Butiksbetyg (DUMMYDATA) finns för alla organisationer med erbjudanden.
// - Plattan: vita logotyper på den mörka plattan, övriga på den ljusa.
import type { Client } from 'pg';
import { isWhiteLogo } from '../lib/db/logos';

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

  const logos = (await pg.query<{ slug: string; logo_url: string }>(`select slug, logo_url from public.organizations where logo_url is not null order by slug`)).rows;
  const white: string[] = [];
  for (const l of logos) {
    const xml = await (await fetch(l.logo_url)).text();
    if (isWhiteLogo(xml)) white.push(l.slug);
  }
  const want = ['brand-filippa-k', 'store-nordic-nest', 'store-royal-design'];
  report(
    JSON.stringify(white) === JSON.stringify(want),
    `plattan: vita logotyper på den mörka plattan (${want.length}), övriga på den ljusa`,
    `vita: ${white.join(', ')}`,
  );
  report(!isWhiteLogo('<svg><path fill="#E1081E"/></svg>') && !isWhiteLogo('<svg><path d="M0 0"/></svg>') && isWhiteLogo('<svg><path fill="#FFF"/></svg>'), 'isWhiteLogo: färg och standardsvart är inte vita');
}
