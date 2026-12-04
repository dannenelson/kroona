// Klicket (brief 103, steg E1): "Köp hos …" går via Edge Function `go`, som
// sparar klicket server-side och svarar med butikens länk (med cid eller
// clickref). Appen öppnar aldrig erbjudandets länk direkt, då försvinner
// spårningen.
import { getAccessToken } from '../session';

const SUPABASE_URL = process.env.EXPO_PUBLIC_SUPABASE_URL;
const SUPABASE_ANON_KEY = process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY;

/** Var i appen klicket kom ifrån (public.click_origin). */
export type ClickOrigin = 'product_detail' | 'dialog';

/** Loggar klicket och returnerar adressen att öppna. Kastar vid fel. */
export async function clickOffer(offerId: string, origin: ClickOrigin): Promise<string> {
  if (!SUPABASE_URL || !SUPABASE_ANON_KEY) throw new Error('Saknar Supabase-adress eller nyckel');
  // Gästen eller den inloggade. Utan session loggas klicket ändå, utan användare.
  const accessToken = await getAccessToken().catch(() => null);
  const res = await fetch(`${SUPABASE_URL}/functions/v1/go`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${accessToken ?? SUPABASE_ANON_KEY}`,
      apikey: SUPABASE_ANON_KEY,
      'content-type': 'application/json',
    },
    body: JSON.stringify({ offer_id: offerId, origin }),
  });
  if (!res.ok) throw new Error(`go: ${res.status}`);
  const data = (await res.json()) as { url?: unknown };
  if (typeof data.url !== 'string' || !data.url) throw new Error('go: svar utan url');
  return data.url;
}
