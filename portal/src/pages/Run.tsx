// En inläsning (/korning/:id).
import { useState, type ReactNode } from 'react';
import { Link, useParams } from 'react-router';
import { useQuery } from '@tanstack/react-query';
import { api, type ErrorGroup } from '../api';
import { FORMATS, PHASES, fmtDateTime, fmtDuration, fmtNumber, fmtPrice, isStale } from '../format';

const OFFER_FIELDS: Record<string, string> = {
  price_minor: 'Pris', original_price_minor: 'Ordinarie pris', stock: 'Lager', shipping: 'Frakt', url: 'Länk', status: 'Status',
};
const OFFER_VALUES: Record<string, string> = {
  in_stock: 'I lager', low: 'Få kvar', out: 'Slut i lager', active: 'Aktivt', expired: 'Utgånget', error: 'Fel',
};

/** Erbjudandets värde: priser i kr (design.md §4), lager och status i klartext. */
function showOffer(v: unknown, field: string): string {
  if (v == null) return '–';
  if (field === 'price_minor' || field === 'original_price_minor') return fmtPrice(Number(v));
  const s = String(v);
  return OFFER_VALUES[s] ?? s;
}
import { useImportRunner } from '../importRunner';
import { Icon } from '../Icon';
import { Empty, QueryState, StatusBadge, TableCard } from '../ui';

const FIELD_LABELS: Record<string, string> = {
  name: 'Namn', description: 'Beskrivning', material: 'Material', country_of_origin: 'Tillverkningsland',
  category_id: 'Kategori', style_id: 'Stil', gender: 'Kön', sustainability_score: 'Hållbarhetsindex', images: 'Bilder',
};

/** En mening om hur felet rättas i butikens fil. */
function howToFix(g: ErrorGroup): string {
  switch (g.reason) {
    case 'okänd kategori':
      return 'Butikens kategori saknar mappning till Kroonas träd. Mappa den här, så kommer raderna med i nästa inläsning.';
    case 'pris saknas':
      return 'Priset är tomt i butikens fil (search_price). Butiken behöver fylla i det.';
    case 'ogiltigt pris':
      return 'Priset är inte ett tal större än noll (search_price). Butiken behöver rätta värdet.';
    default:
      return `Fältet ${g.field} är tomt i butikens fil. Butiken behöver fylla i det.`;
  }
}

function show(v: unknown, field: string): string {
  if (v == null) return '–';
  if (field === 'images') return `${v} bilder`;
  return typeof v === 'string' ? v : String(v);
}

export function RunPage() {
  const { id = '' } = useParams();
  const { states, run: start } = useImportRunner();
  const run = useQuery({ queryKey: ['run', id], queryFn: () => api.run(id), refetchInterval: (q) => (q.state.data && q.state.data.phase !== 'done' ? 3000 : false) });
  const r = run.data;
  const st = r ? states[r.source] : undefined;
  const runningHere = !!st?.running && (st.runId === id || !st.runId);
  const serverBusy = !!r && r.status === 'running' && r.phase !== 'done' && !isStale(r.updated_at);
  const done = r?.phase === 'done';
  const enabled = !!r;
  const newProducts = useQuery({ queryKey: ['run', id, 'new'], queryFn: () => api.newProducts(id), enabled });
  const changed = useQuery({ queryKey: ['run', id, 'changed'], queryFn: () => api.changed(id), enabled });
  const expired = useQuery({ queryKey: ['run', id, 'expired'], queryFn: () => api.expired(id), enabled });
  const offerChanges = useQuery({ queryKey: ['run', id, 'offers'], queryFn: () => api.offerChanges(id), enabled });
  const errors = useQuery({ queryKey: ['run', id, 'errors'], queryFn: () => api.errors(id), enabled });

  if (run.isPending || run.error) return <div className="page"><QueryState isPending={run.isPending} error={run.error} /></div>;
  if (!r) return <div className="page"><p className="muted">Körningen finns inte. <Link to="/">Till Källor och inläsningar</Link></p></div>;

  const noEvents = !r.has_events && done;
  const capped = (n: number, shown: number) => (n > shown ? <p className="note">Visar {fmtNumber(shown)} av {fmtNumber(n)}.</p> : null);

  return (
    <div className="page">
      <nav className="crumbs" aria-label="Brödsmulor">
        <Link to="/"><Icon name="chevron-left" /> Källor och inläsningar</Link>
      </nav>
      <header className="page-head row">
        <div>
          <h1 className="page-title">{r.source_name}, {fmtDateTime(r.started_at)}</h1>
          <p className="lead">
            <StatusBadge status={r.status} /> {FORMATS[r.format] ?? r.format}
            {!done && <> · Fas: {PHASES[r.phase] ?? r.phase}{r.cursor ? `, rad ${fmtNumber(r.cursor)}` : ''}</>}
            {done && <> · Tog {fmtDuration(r.started_at, r.finished_at)}</>}
          </p>
          {st?.error && st.runId === id && <p className="danger" role="alert">{st.error}</p>}
          {!done && !runningHere && serverBusy && (
            <p className="note">Körningen ändrades nyss. Drivs den från en annan flik, vänta tills den är klar där.</p>
          )}
        </div>
        <div className="actions">
          {runningHere && (
            <span className="progress" aria-live="polite"><span className="spinner" aria-hidden="true" /> {PHASES[st?.phase ?? r.phase] ?? 'Pågår'}</span>
          )}
          {/* En körning som inte drivs från den här fliken kan alltid fortsättas
              (fliken kan ha stängts). 15 minuter-regeln spärrar bara en ny körning. */}
          {!done && !runningHere && (
            <button className="btn primary" onClick={() => start(r.source, r.id)}>Fortsätt körningen</button>
          )}
          <button className={done ? 'btn primary' : 'btn'} disabled={!!st?.running || serverBusy} onClick={() => start(r.source)}>Läs in igen</button>
        </div>
      </header>
      {st?.done && st.runId && st.runId !== id && (
        <p className="note">Den nya körningen är klar: <Link to={`/korning/${st.runId}`}>visa den</Link>.</p>
      )}

      <div className="counters">
        <Counter label="Rader i filen" value={r.rows_total} />
        <Counter label="Nya produkter" value={r.new_products} />
        <Counter label="Ändrade erbjudanden" value={r.updated_offers} />
        <Counter label="Sedda igen" value={r.seen_offers} />
        <Counter label="Utgångna" value={r.expired_offers} />
        <Counter label="Ändrade produktvärden" value={r.changed_values} />
        <Counter label="Överhoppade" value={r.skipped} />
        <Counter label="Fel" value={r.errors} danger={r.errors > 0} />
        <Counter label="Till matchningskön" value={r.would_queue} />
      </div>
      {noEvents && <p className="note">Den här körningen sparade inga händelser (äldre än portalen, eller utan ändringar).</p>}

      <Section title="Nya produkter" count={r.new_products}>
        <QueryState isPending={newProducts.isPending} error={newProducts.error} />
        {newProducts.data?.length === 0 && <Empty>Inga nya produkter i den här körningen.</Empty>}
        {!!newProducts.data?.length && (
          <>
            <ul className="product-grid">
              {newProducts.data.map((p) => (
                <li key={p.product_id} className="product">
                  <div className="product-img">{p.thumb_url ? <img src={p.thumb_url} alt="" loading="lazy" /> : null}</div>
                  <div className="product-brand">{p.brand}</div>
                  <div className="product-name">{p.name}</div>
                  <div className="product-price">{fmtPrice(p.price_minor)}</div>
                  <div className="muted small">{p.category ?? 'Utan kategori'}</div>
                </li>
              ))}
            </ul>
            {capped(r.new_products, newProducts.data.length)}
          </>
        )}
      </Section>

      <Section title="Ändrade produktvärden" count={r.changed_values}>
        <QueryState isPending={changed.isPending} error={changed.error} />
        {changed.data?.length === 0 && <Empty>Inga ändrade produktvärden i den här körningen.</Empty>}
        {!!changed.data?.length && (
          <>
            <TableCard label="Ändrade produktvärden">
              <table>
                <thead><tr><th>Produkt</th><th>Fält</th><th>Förut</th><th>Nu</th><th>Källa</th></tr></thead>
                <tbody>
                  {changed.data.map((c, i) => (
                    <tr key={`${c.product_id}-${c.field}-${i}`}>
                      <td>{c.name}</td>
                      <td>{FIELD_LABELS[c.field] ?? c.field}</td>
                      <td className="value">{show(c.old_value, c.field)}</td>
                      <td className="value">{show(c.new_value, c.field)}</td>
                      <td className="mono small">{c.source ?? 'Kroona'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </TableCard>
            {capped(r.changed_values, changed.data.length)}
          </>
        )}
      </Section>

      <Section title="Ändrade erbjudanden" count={r.updated_offers}>
        <QueryState isPending={offerChanges.isPending} error={offerChanges.error} />
        {offerChanges.data?.length === 0 && (
          <Empty>{r.updated_offers > 0 ? 'Den här körningen sparade inte vilka erbjudanden som ändrades (äldre än uppföljningen).' : 'Inga ändrade erbjudanden i den här körningen.'}</Empty>
        )}
        {!!offerChanges.data?.length && (
          <>
            <TableCard label="Ändrade erbjudanden">
              <table>
                <thead><tr><th>Produkt</th><th>Säljarens id</th><th>Fält</th><th className="num">Förut</th><th className="num">Nu</th></tr></thead>
                <tbody>
                  {offerChanges.data.map((c, i) => (
                    <tr key={`${c.seller_item_id}-${c.field}-${i}`}>
                      <td>{c.name}</td>
                      <td className="mono small">{c.seller_item_id}</td>
                      <td>{OFFER_FIELDS[c.field] ?? c.field}</td>
                      <td className="num value">{showOffer(c.old_value, c.field)}</td>
                      <td className="num value">{showOffer(c.new_value, c.field)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </TableCard>
            {capped(r.events?.offer_changed ?? 0, offerChanges.data.length)}
          </>
        )}
      </Section>

      <Section title="Utgångna" count={r.expired_offers}>
        <QueryState isPending={expired.isPending} error={expired.error} />
        {expired.data?.length === 0 && <Empty>Inga utgångna erbjudanden i den här körningen.</Empty>}
        {!!expired.data?.length && (
          <>
            <TableCard label="Utgångna">
              <table>
                <thead><tr><th>Produkt</th><th>Säljarens id</th><th className="num">Sparad av (användare)</th></tr></thead>
                <tbody>
                  {expired.data.map((e) => (
                    <tr key={`${e.product_id}-${e.seller_item_id}`}>
                      <td>{e.name}</td>
                      <td className="mono small">{e.seller_item_id}</td>
                      <td className="num">{fmtNumber(e.saved_by)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </TableCard>
            {capped(r.expired_offers, expired.data.length)}
          </>
        )}
      </Section>

      <Section title="Fel" count={r.errors}>
        <QueryState isPending={errors.isPending} error={errors.error} />
        {errors.data?.length === 0 && <Empty>Inga fel i den här körningen.</Empty>}
        {errors.data?.map((g) => <ErrorGroupCard key={g.reason} group={g} source={r.source} />)}
      </Section>
    </div>
  );
}

function Counter({ label, value, danger }: { label: string; value: number; danger?: boolean }) {
  return (
    <div className="counter">
      <div className={danger ? 'counter-value danger' : 'counter-value'}>{fmtNumber(value)}</div>
      <div className="counter-label">{label}</div>
    </div>
  );
}

function Section({ title, count, children }: { title: string; count: number; children: ReactNode }) {
  return (
    <section className="run-section">
      <h2 className="section-title">{title} <span className="muted">{fmtNumber(count)}</span></h2>
      {children}
    </section>
  );
}

function ErrorGroupCard({ group: g, source }: { group: ErrorGroup; source: string }) {
  const [open, setOpen] = useState(false);
  const id = `err-${g.reason.replace(/\W+/g, '-')}`;
  return (
    <div className="error-group">
      <div className="error-head">
        <div>
          <div className="cell-title">{g.reason[0].toUpperCase() + g.reason.slice(1)} <span className="danger">{fmtNumber(g.count)} {g.count === 1 ? 'rad' : 'rader'}</span></div>
          <p className="muted small">{howToFix(g)}</p>
        </div>
        <div className="actions">
          {g.reason === 'okänd kategori' && (
            <Link className="btn primary" to={`/kategorier?kalla=${encodeURIComponent(source)}`}>Mappa kategorin</Link>
          )}
          <button className="btn" aria-expanded={open} aria-controls={id} onClick={() => setOpen((o) => !o)}>
            {open ? 'Dölj raderna' : 'Visa raderna'}
          </button>
        </div>
      </div>
      {open && (
        <div id={id}>
          <TableCard label={`Rader: ${g.reason}`}>
            <table>
              <thead><tr><th>Säljarens id</th><th>Namn</th><th>Fält</th><th>Värde</th></tr></thead>
              <tbody>
                {g.rows.map((row, i) => (
                  <tr key={`${row.seller_item_id}-${i}`}>
                    <td className="mono small">{row.seller_item_id ?? '–'}</td>
                    <td>{row.name ?? '–'}</td>
                    <td className="mono small">{row.field}</td>
                    <td className="value">{row.value || <span className="muted">tomt</span>}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </TableCard>
          {g.count > g.rows.length && <p className="note">Visar de första {g.rows.length} av {fmtNumber(g.count)}.</p>}
        </div>
      )}
    </div>
  );
}
