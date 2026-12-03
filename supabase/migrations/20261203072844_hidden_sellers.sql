-- Brief 95 (rättelse): en produkt som bara säljs av dolda organisationer
-- (t.ex. Testbutikens egna varumärke) syns inte alls, inte heller utan pris.
-- Regeln för erbjudanden (aktiva eller utgångna, från aktiv säljare) gäller
-- i underfrågan, så produkten syns när minst ett sådant erbjudande finns.
-- Sammanslagna produkter syns som förut (de pekar vidare).
drop policy "Aktiva och sammanslagna produkter är publika" on public.products;
create policy "Synliga och sammanslagna produkter är publika" on public.products
  for select to anon, authenticated
  using (
    status = 'merged'
    or (status = 'active' and exists (select 1 from public.offers o where o.product_id = products.id))
  );
