/// <reference types="node" />
// Delade önskelistor (brief 136), körs av db:verify mot den riktiga databasen.
// Fallen 1–15 i briefen. Huvudregeln: ägaren ser aldrig en reservation, inte
// som rad, antal eller svar från en funktion (fall 6). Kräver migrationen
// shared_wishlists; innan den är körd syns det i utskriften och kontrollerna
// hoppas över (räknas inte som godkända).
import type { Client } from 'pg';
import type { SupabaseClient } from '@supabase/supabase-js';
import { createClient } from '@supabase/supabase-js';
import { env } from './lib/env';

type Report = (ok: boolean, label: string, detail?: string) => void;
type Account = { client: SupabaseClient; id: string; token: string };
type Deps = {
  pg: Client;
  admin: SupabaseClient;
  report: Report;
  newPermanent: (admin: SupabaseClient, tag: string) => Promise<Account>;
  guest: () => Promise<Account>;
};

const noSession = { auth: { persistSession: false, autoRefreshToken: false } };
const SEED_WISHLIST = 'o-maja-onskelista';

/** Svaret från en rpc som data, eller felkoden. */
async function call(client: SupabaseClient, fn: string, args: Record<string, unknown> = {}) {
  const { data, error } = await client.rpc(fn, args);
  return error ? { error: error.code ?? error.message } : data;
}

export async function checkSharedWishlists({ pg, admin, report, newPermanent, guest }: Deps) {
  const migrated = (await pg.query(`select to_regclass('public.wishlist_reservations') is not null as ok`)).rows[0].ok;
  if (!migrated) {
    console.log('⚠️  delade önskelistor: INTE KONTROLLERAT (kör migrationen 20261218100000_shared_wishlists)');
    return;
  }
  const count = async (sql: string, params: unknown[] = []) => Number((await pg.query(sql, params)).rows[0].n);
  // Delningsläget för ägaren (brief 137). Innan migrationen är körd hoppas det över.
  const hasSharing = (await pg.query(`select to_regprocedure('public.wishlist_sharing()') is not null as ok`)).rows[0].ok;
  if (!hasSharing) console.log('⚠️  wishlist_sharing: INTE KONTROLLERAT (kör migrationen 20261219090000_wishlist_sharing_status)');

  // Seeden skapar länken direkt i wishlist_links med secret key (service role),
  // och token kommer från kolumnens standardvärde (brief 136, tillägg 2).
  // Kontrollen gör likadant på seedens lista, eller en tillfällig lista, och tar
  // sedan bort länken.
  {
    const host = (
      await pg.query<{ id: string }>(
        `select c.id from public.collections c where c.kind = 'wishlist' and c.owner_user_id is not null
         and not exists (select 1 from public.wishlist_links l where l.collection_id = c.id and l.revoked_at is null)
         order by (c.slug = $1) desc limit 1`,
        [SEED_WISHLIST],
      )
    ).rows[0]?.id;
    if (!host) {
      console.log('⚠️  länk som service role: INTE KONTROLLERAT (ingen önskelista utan aktiv länk)');
    } else {
      const created = await admin.from('wishlist_links').insert({ collection_id: host }).select('id, token').single();
      const link = created.data as { id: string; token: string } | null;
      if (link) await admin.from('wishlist_links').delete().eq('id', link.id);
      const left = link ? await count(`select count(*) as n from public.wishlist_links where id = $1`, [link.id]) : 0;
      report(
        !created.error && /^[A-Za-z0-9_-]{22}$/.test(link?.token ?? '') && left === 0,
        'service role skapar en länk direkt i wishlist_links som seeden gör (token från standardvärdet), och tar bort den',
        created.error?.message ?? '',
      );
    }
  }

  // Produkter: tre som säljs (en med flera storlekar) och en som inte säljs längre.
  const sold = (
    await pg.query<{ id: string }>(
      `select p.id from public.products p
       where p.status = 'active' and exists (select 1 from public.offers o where o.product_id = p.id and o.status = 'active')
       order by (select count(*) from public.variants v where v.product_id = p.id) desc, p.slug limit 3`,
    )
  ).rows.map((r) => r.id);
  const [p1, p2, p3] = sold;
  const sizes = (await pg.query<{ id: string; size: string }>(`select id, size from public.variants where product_id = $1 order by size limit 2`, [p1])).rows;
  const otherVariant = (await pg.query<{ id: string }>(`select id from public.variants where product_id = $1 limit 1`, [p2])).rows[0].id;
  const gone = (
    await pg.query<{ id: string }>(
      `select p.id from public.products p where p.status = 'active'
       and not exists (select 1 from public.offers o where o.product_id = p.id and o.status = 'active') limit 1`,
    )
  ).rows[0]?.id;

  const ids: string[] = [];
  const account = async (tag: string) => {
    const a = await newPermanent(admin, tag);
    ids.push(a.id);
    return a;
  };
  try {
    const owner = await account('wl-owner');
    const a = await account('wl-a');
    const b = await account('wl-b');
    const outsider = await account('wl-c');
    await admin.from('profiles').update({ name: 'Lisa Ägare' }).eq('id', owner.id);
    const o = owner.client;

    // Fall 14: önskemål bara i önskelistor, rätt variant, högst 140 tecken.
    const plain = (await o.from('collections').insert({ name: 'Vanlig (kontroll)', owner_user_id: owner.id }).select('id').single()).data!.id as string;
    const plainWish = await o.from('collection_items').insert({ collection_id: plain, product_id: p1, quantity: 2 });
    const list = (await o.from('collections').insert({ name: 'Födelsedag (kontroll)', owner_user_id: owner.id, kind: 'wishlist' }).select('id').single()).data!.id as string;
    const rows = [p1, p2, p3, ...(gone ? [gone] : [])].map((product_id, position) => ({ collection_id: list, product_id, position }));
    const added = await o.from('collection_items').insert(rows);
    const item = (product: string, values: Record<string, unknown>) =>
      o.from('collection_items').update(values).eq('collection_id', list).eq('product_id', product);
    const wrongVariant = await item(p1, { variant_id: otherVariant });
    const longNote = await item(p1, { note: 'x'.repeat(141) });
    const okWish = await item(p2, { quantity: 3, note: '  helst den mörka  ' }).select('note').single();
    await item(p1, { variant_id: sizes[0]?.id ?? null });
    const foreign = await a.client.from('collection_items').update({ quantity: 5 }).eq('collection_id', list).eq('product_id', p3).select('product_id');
    report(
      plainWish.error?.code === '23514' && wrongVariant.error?.code === '23503' && longNote.error?.code === '23514' &&
        !added.error && okWish.data?.note === 'helst den mörka' && (foreign.data ?? []).length === 0,
      '14 önskemål: nekas i vanlig samling, fel variant och över 140 tecken; trimmas; bara ägaren ändrar',
      [plainWish.error?.code, wrongVariant.error?.code, longNote.error?.code, added.error?.message, okWish.data?.note].join(),
    );

    // Fall 1: länken.
    const t1 = await call(o, 'wishlist_share_link', { p_collection: list });
    const t1again = await call(o, 'wishlist_share_link', { p_collection: list });
    const t2 = await call(o, 'wishlist_rotate_link', { p_collection: list });
    const oldJoin = (await call(a.client, 'wishlist_join', { p_token: t1 })) as { status: string };
    const foreignLink = await call(a.client, 'wishlist_share_link', { p_collection: list });
    report(
      typeof t1 === 'string' && /^[A-Za-z0-9_-]{22}$/.test(t1) && t1 === t1again && t2 !== t1 && oldJoin.status === 'invalid' &&
        (foreignLink as { error?: string }).error === '42501',
      '1 länk: samma två gånger, ny vid rotering, den gamla blir invalid, bara ägaren',
    );

    // Fall 2 och 3: gå med.
    const joinA = (await call(a.client, 'wishlist_join', { p_token: t2 })) as { status: string; collection_id: string };
    const againA = (await call(a.client, 'wishlist_join', { p_token: t2 })) as { status: string };
    const joinB = (await call(b.client, 'wishlist_join', { p_token: t2 })) as { status: string };
    report(joinA.status === 'joined' && joinA.collection_id === list && againA.status === 'already' && joinB.status === 'joined', '2 mottagare: joined, sedan already');
    const asOwner = (await call(o, 'wishlist_join', { p_token: t2 })) as { status: string };
    const g = await guest();
    const asGuest = (await call(g.client, 'wishlist_join', { p_token: t2 })) as { status: string; collection_id: string | null };
    const revoked = (await call(b.client, 'wishlist_join', { p_token: t1 })) as { status: string };
    const anonJoin = (await call(createClient(env.url, env.anonKey, noSession), 'wishlist_join', { p_token: t2 })) as { error?: string };
    report(
      asOwner.status === 'owner' && asGuest.status === 'guest' && asGuest.collection_id === null && revoked.status === 'invalid' && !!anonJoin.error,
      '3 ägaren får owner, en gäst guest, en återkallad länk invalid, anon nekas',
      [asOwner.status, asGuest.status, revoked.status, anonJoin.error].join(),
    );
    report(
      (await count(`select count(*) as n from public.wishlist_members where user_id = $1`, [g.id])) === 0,
      '3 gästen läggs inte till',
    );

    // Ägarens hela vy: allt hon kan läsa eller anropa. Ska vara identisk före och efter.
    const ownerView = async () =>
      JSON.stringify([
        (await o.from('wishlist_reservations').select('*')).data,
        await call(o, 'wishlist_state', { p_collection: list }),
        (await o.from('collection_items').select('product_id, position, variant_id, quantity, note').eq('collection_id', list).order('position')).data,
        (await o.from('collections').select('id, name, kind, visibility').eq('id', list)).data,
        await call(o, 'wishlist_members_list', { p_collection: list }),
        (await o.from('wishlist_members').select('collection_id, user_id').order('user_id')).data,
        await call(o, 'wishlist_share_link', { p_collection: list }),
        await call(o, 'wishlist_reserve', { p_collection: list, p_product: p3, p_quantity: 1 }),
        await call(o, 'wishlists_shared_with_me'),
        hasSharing ? await call(o, 'wishlist_sharing') : null,
        (await o.from('notifications').select('*')).data,
        await call(o, 'shared_wishlist', { p_token: t2 }),
      ]);
    const before = await ownerView();

    if (hasSharing) {
      type Sharing = { collection_id: string; link_active: boolean; member_count: number }[];
      const mine = ((await call(o, 'wishlist_sharing')) as Sharing).find((r) => r.collection_id === list);
      const others = (await call(a.client, 'wishlist_sharing')) as Sharing;
      const asGuestSharing = (await call(g.client, 'wishlist_sharing')) as Sharing;
      report(
        mine?.link_active === true && mine.member_count === 2 && !others.some((r) => r.collection_id === list) &&
          asGuestSharing.length === 0 && Object.keys(mine).sort().join() === 'collection_id,link_active,member_count,slug',
        'wishlist_sharing: ägaren ser länk och antal mottagare, inga andra fält; mottagare och gäster ser inte listan',
        JSON.stringify(mine),
      );
    }

    // Fall 4: två reserverar samma rad med antal 1 samtidigt, fem gånger.
    const races: string[] = [];
    for (let round = 0; round < 5; round++) {
      const answers = await Promise.all([
        call(a.client, 'wishlist_reserve', { p_collection: list, p_product: p1, p_quantity: 1 }),
        call(b.client, 'wishlist_reserve', { p_collection: list, p_product: p1, p_quantity: 1 }),
      ]);
      races.push(answers.map(String).sort().join('+'));
      const stored = await count(`select count(*) as n from public.wishlist_reservations where collection_id = $1 and product_id = $2`, [list, p1]);
      if (stored !== 1) races.push(`rader:${stored}`);
      if (round < 4) await pg.query(`delete from public.wishlist_reservations where collection_id = $1 and product_id = $2`, [list, p1]);
    }
    report(races.every((r) => r === 'ok+taken'), '4 två samtidiga reservationer: en ok och en taken, varje gång', races.join(' '));
    const winner = (await pg.query<{ user_id: string }>(`select user_id from public.wishlist_reservations where collection_id = $1 and product_id = $2`, [list, p1])).rows[0].user_id;

    // Fall 5: antal 3.
    const r5 = [
      await call(a.client, 'wishlist_reserve', { p_collection: list, p_product: p2, p_quantity: 2 }),
      await call(b.client, 'wishlist_reserve', { p_collection: list, p_product: p2, p_quantity: 2 }),
      await call(b.client, 'wishlist_reserve', { p_collection: list, p_product: p2, p_quantity: 1 }),
    ];
    report(r5.join() === 'ok,taken,ok', '5 antal 3: 2 + 2 nekas, 2 + 1 går', r5.join());
    const deniedAnswers = [
      await call(o, 'wishlist_reserve', { p_collection: list, p_product: p3, p_quantity: 1 }),
      await call(g.client, 'wishlist_reserve', { p_collection: list, p_product: p3, p_quantity: 1 }),
      await call(outsider.client, 'wishlist_reserve', { p_collection: list, p_product: p3, p_quantity: 1 }),
      gone ? await call(b.client, 'wishlist_reserve', { p_collection: list, p_product: gone, p_quantity: 1 }) : 'unavailable',
    ];
    report(deniedAnswers.join() === 'denied,denied,denied,unavailable', 'reservera: ägaren, gästen och en utomstående nekas, en produkt som inte säljs längre också', deniedAnswers.join());

    // Fall 6.
    report(before === (await ownerView()), '6 ägaren: tabellen, wishlist_state, listan, raderna och alla ägarfunktioner svarar likadant före och efter reservationer');
    report(JSON.parse(before)[0]?.length === 0 && JSON.parse(before)[1]?.length === 0, '6 ägaren läser inga reservationer och får ett tomt läge');

    // Fall 7.
    const stateB = (await call(b.client, 'wishlist_state', { p_collection: list })) as { product_id: string; reserved_total: number; reserved_by_me: number }[];
    const rowP2 = stateB.find((r) => r.product_id === p2);
    const reservationsB = (await b.client.from('wishlist_reservations').select('user_id')).data ?? [];
    const membersB = (await b.client.from('wishlist_members').select('user_id')).data ?? [];
    report(
      rowP2?.reserved_total === 3 && rowP2.reserved_by_me === 1 && !JSON.stringify(stateB).includes(a.id) &&
        reservationsB.every((r) => r.user_id === b.id) && membersB.every((r) => r.user_id === b.id),
      '7 en mottagare ser andras reservationer bara som antal, aldrig ett användar-id',
      JSON.stringify(rowP2),
    );
    const readsB = (await b.client.from('collection_items').select('product_id').eq('collection_id', list)).data ?? [];
    report(readsB.length === rows.length, 'mottagaren läser listan och raderna');

    // Fall 8.
    const outsiderList = (await outsider.client.from('collections').select('id').eq('id', list)).data ?? [];
    const outsiderItems = (await outsider.client.from('collection_items').select('product_id').eq('collection_id', list)).data ?? [];
    const outsiderState = (await call(outsider.client, 'wishlist_state', { p_collection: list })) as unknown[];
    report(outsiderList.length === 0 && outsiderItems.length === 0 && outsiderState.length === 0, '8 en som inte är mottagare läser inte listan och kan inte reservera');

    // Fall 9.
    const anon = createClient(env.url, env.anonKey, noSession);
    const web = (await call(anon, 'shared_wishlist', { p_token: t2 })) as { owner_name: string; items: { product_id: string; unavailable: boolean; offer_id: string | null; size: string | null; quantity: number; note: string | null }[] };
    const webText = JSON.stringify(web);
    const goneRow = gone ? web.items.find((i) => i.product_id === gone) : undefined;
    report(
      web.owner_name === 'Lisa Ägare' && web.items.length === rows.length && !webText.includes(a.id) && !webText.includes(b.id) &&
        !/reserv|member/i.test(webText) && web.items[1].quantity === 3 && web.items[1].note === 'helst den mörka' &&
        (!gone || (goneRow?.unavailable === true && goneRow.offer_id === null)),
      '9 shared_wishlist som anon: listan med önskemål, utan reservationer och mottagare, säljs inte längre märkt',
    );
    report((await call(anon, 'shared_wishlist', { p_token: t1 })) === null, '9 en återkallad länk ger tomt svar');

    // Brief 08 (sajten): antal butiker och begagnat per rad, bara säljare som syns i appen.
    const webItems = (web as unknown as { items: Record<string, unknown>[] }).items;
    if (!webItems.some((i) => 'store_count' in i)) {
      console.log('⚠️  store_count och has_used: INTE KONTROLLERAT (kör migrationen 20261221120000_shared_wishlist_store_count)');
    } else {
      const expected = (
        await pg.query<{ product_id: string; store_count: number; has_used: boolean; hidden: number }>(
          `select p.id as product_id,
                  count(distinct o.seller_organization_id) filter (where org.status = 'active' and p.status = 'active')::int as store_count,
                  coalesce(bool_or(o.condition_type = 'used') filter (where org.status = 'active' and p.status = 'active'), false) as has_used,
                  count(*) filter (where org.status <> 'active')::int as hidden
           from public.products p
           left join public.offers o on o.product_id = p.id and o.status = 'active'
           left join public.organizations org on org.id = o.seller_organization_id
           where p.id = any($1) group by p.id`,
          [webItems.map((i) => i.product_id)],
        )
      ).rows;
      const byId = new Map(expected.map((r) => [r.product_id, r]));
      const wrong = webItems.filter((i) => {
        const e = byId.get(i.product_id as string);
        return !e || i.store_count !== e.store_count || i.has_used !== e.has_used || (i.unavailable === true && i.store_count !== 0);
      });
      const known = webItems.find((i) => (i.store_count as number) > 0);
      report(
        wrong.length === 0 && !!known,
        '9 shared_wishlist: store_count och has_used per produkt (aktiva erbjudanden från säljare som syns i appen)',
        wrong.length ? `fel för ${wrong.length} rad(er)` : `t.ex. ${known?.store_count} butiker, begagnad ${known?.has_used}`,
      );
      const keys = new Set<string>([...Object.keys(web as object), ...webItems.flatMap((i) => Object.keys(i))]);
      const bad = [...keys].filter((k) => /reserv|member|recipient|mottag|joined|user/i.test(k));
      report(bad.length === 0, '9 shared_wishlist: inga nycklar som rör reservationer eller mottagare', bad.join(', '));
    }
    const direct = [
      (await anon.from('wishlist_links').select('token')).data?.length ?? 0,
      (await a.client.from('wishlist_links').select('token')).data?.length ?? 0,
      (await a.client.from('wishlist_reservations').insert({ collection_id: list, product_id: p3, user_id: a.id })).error?.code,
      (await a.client.from('notifications').insert({ user_id: a.id, type: 'wishlist_deleted' })).error?.code,
    ];
    report(direct.join() === '0,0,42501,42501', 'länkar läses inte direkt; reservationer och notiser skrivs inte direkt', direct.join());

    const notices = async (user: string) =>
      (await pg.query<{ type: string; payload: Record<string, unknown> }>(`select type, payload from public.notifications where user_id = $1 order by created_at`, [user])).rows;

    // Fall 12: byt storlek.
    if (sizes[1]) {
      await item(p1, { variant_id: sizes[1].id });
      const n = await notices(winner);
      report(
        n.length === 1 && n[0].type === 'wishlist_size_changed' && n[0].payload.size === sizes[1].size &&
          (await count(`select count(*) as n from public.wishlist_reservations where collection_id = $1 and product_id = $2`, [list, p1])) === 1,
        '12 ny storlek: reservationen ligger kvar och notis skrivs',
        JSON.stringify(n[0]?.payload),
      );
    }
    // Fall 11: sänk antalet 3 → 2 (b reserverade sist).
    await item(p2, { quantity: 2 });
    const n11 = (await notices(b.id)).filter((x) => x.type === 'wishlist_quantity_reduced');
    const left = await count(`select coalesce(sum(quantity), 0) as n from public.wishlist_reservations where collection_id = $1 and product_id = $2`, [list, p2]);
    report(n11.length === 1 && n11[0].payload.removed === 1 && left === 2, '11 sänkt antal: senaste reservationen bort, notis skrivs', JSON.stringify(n11[0]?.payload));
    // Fall 10: ta bort en reserverad rad.
    const winnerBefore = (await notices(winner)).length;
    await o.from('collection_items').delete().eq('collection_id', list).eq('product_id', p1);
    const n10 = await notices(winner);
    report(
      n10.length === winnerBefore + 1 && n10[n10.length - 1].type === 'wishlist_item_removed' && n10[n10.length - 1].payload.owner_name === 'Lisa Ägare' &&
        (await count(`select count(*) as n from public.wishlist_reservations where collection_id = $1 and product_id = $2`, [list, p1])) === 0,
      '10 borttagen rad: reservationen försvinner och notis skrivs',
    );

    // Fall 13: ta bort mottagare och sluta dela.
    const noticesBefore = await count(`select count(*) as n from public.notifications where user_id in ($1, $2)`, [a.id, b.id]);
    await call(b.client, 'wishlist_reserve', { p_collection: list, p_product: p3, p_quantity: 1 });
    await call(o, 'wishlist_remove_member', { p_collection: list, p_user: b.id });
    const bLeft = await count(
      `select (select count(*) from public.wishlist_members where user_id = $1) + (select count(*) from public.wishlist_reservations where user_id = $1) as n`,
      [b.id],
    );
    await call(o, 'wishlist_stop_sharing', { p_collection: list });
    const allLeft = await count(
      `select (select count(*) from public.wishlist_members where collection_id = $1) + (select count(*) from public.wishlist_reservations where collection_id = $1) as n`,
      [list],
    );
    const noticesAfter = await count(`select count(*) as n from public.notifications where user_id in ($1, $2)`, [a.id, b.id]);
    report(
      bLeft === 0 && allLeft === 0 && noticesAfter === noticesBefore && (await call(anon, 'shared_wishlist', { p_token: t2 })) === null,
      '13 ta bort mottagare och sluta dela: medlemskap och reservationer borta, ingen notis, länken slutar fungera',
    );

    // Fall 15: radera konto via delete-account, som mottagare och som ägare.
    const deleteAccount = (token: string) =>
      fetch(`${env.url}/functions/v1/delete-account`, { method: 'POST', headers: { Authorization: `Bearer ${token}`, apikey: env.anonKey } });
    const t3 = (await call(o, 'wishlist_share_link', { p_collection: list })) as string;
    for (const m of [a, b]) {
      await call(m.client, 'wishlist_join', { p_token: t3 });
      await call(m.client, 'wishlist_reserve', { p_collection: list, p_product: p3, p_quantity: 1 });
    }
    await call(b.client, 'wishlist_reserve', { p_collection: list, p_product: p2, p_quantity: 1 });
    const resA = await deleteAccount(a.token);
    const aLeft = await count(
      `select (select count(*) from public.wishlist_members where user_id = $1) + (select count(*) from public.wishlist_reservations where user_id = $1)
       + (select count(*) from public.notifications where user_id = $1) as n`,
      [a.id],
    );
    report(resA.status === 200 && aLeft === 0, '15 mottagaren raderar kontot: inga rader blir kvar', `${resA.status}, ${aLeft}`);
    const bBefore = (await notices(b.id)).length;
    const resOwner = await deleteAccount(owner.token);
    const n15 = (await notices(b.id)).slice(bBefore);
    report(
      resOwner.status === 200 && n15.length === 1 && n15[0].type === 'wishlist_deleted' && n15[0].payload.owner_name === 'Lisa Ägare' &&
        n15[0].payload.list_name === 'Födelsedag (kontroll)',
      '15 ägaren raderar kontot: en notis per person som reserverat, med ägarens namn',
      JSON.stringify(n15),
    );

    // Notiser: läsa och markera som läst, inget annat.
    const own = await b.client.from('notifications').select('id');
    const marked = await b.client.from('notifications').update({ read_at: new Date().toISOString() }).eq('user_id', b.id).select('id');
    const retype = await b.client.from('notifications').update({ type: 'wishlist_deleted' }).eq('user_id', b.id);
    const othersNotes = (await outsider.client.from('notifications').select('id')).data ?? [];
    report(
      (own.data?.length ?? 0) > 0 && marked.data?.length === own.data?.length && retype.error?.code === '42501' && othersNotes.length === 0,
      'notiser: bara egna, bara läst-markeringen kan ändras',
      retype.error?.code ?? 'accepterades',
    );
  } finally {
    for (const id of ids) await admin.auth.admin.deleteUser(id).catch(() => undefined);
  }

  // Seedens delade önskelista (kräver db:seed efter migrationen).
  const seeded = (
    await pg.query<{ items: number; members: number; reserved: number; sized: number; multi: number; links: number }>(
      `select
         (select count(*) from public.collection_items i where i.collection_id = c.id)::int as items,
         (select count(*) from public.wishlist_members m where m.collection_id = c.id)::int as members,
         (select count(*) from public.wishlist_reservations r where r.collection_id = c.id)::int as reserved,
         (select count(*) from public.collection_items i where i.collection_id = c.id and i.variant_id is not null)::int as sized,
         (select count(*) from public.collection_items i where i.collection_id = c.id and i.quantity = 3)::int as multi,
         (select count(*) from public.wishlist_links l where l.collection_id = c.id and l.revoked_at is null)::int as links
       from public.collections c where c.slug = $1`,
      [SEED_WISHLIST],
    )
  ).rows[0];
  if (!seeded) {
    console.log('⚠️  seedens delade önskelista: INTE KONTROLLERAT (kör db:seed efter migrationen)');
    return;
  }
  report(
    seeded.items === 4 && seeded.members === 2 && seeded.reserved === 2 && seeded.sized === 1 && seeded.multi === 1 && seeded.links === 1,
    'seedens delade önskelista: fyra rader, två mottagare, två reservationer, en storlek, antal 3, en aktiv länk',
    JSON.stringify(seeded),
  );
}
