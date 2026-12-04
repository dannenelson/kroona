// Ett köp (/kop/:id). Brief 106 (E4).
import { useState, type ReactNode } from 'react';
import { Link, useParams } from 'react-router';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api, type Conversion } from '../api';
import {
  CHANNELS, CONVERSION_STATUS, MATCH_STATUS, NETWORK_STATUS, ORIGINS,
  fmtFullDateTime, fmtMoney, fmtRate,
} from '../format';
import { Icon } from '../Icon';
import { ConversionBadge, Empty, QueryState, RawJson, TableCard } from '../ui';

/** Vem som gjorde en ändring, utan användar-id. */
function actor(a: string): string {
  if (a === 'api') return 'Butikens API';
  if (a === 'cron') return 'Automatiskt (varje timme)';
  if (a === 'admin:service') return 'Kroona-admin (skript)';
  if (a.startsWith('admin:')) return 'Kroona-admin';
  if (a === 'awin') return 'Awin';
  if (a === 'sql') return 'SQL';
  return a;
}

export function PurchasePage() {
  const { id = '' } = useParams();
  const qc = useQueryClient();
  const query = useQuery({ queryKey: ['conversion', id], queryFn: () => api.conversion(id) });
  const [confirming, setConfirming] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const refresh = () => ['conversion', 'conversions', 'summary'].forEach((k) => qc.invalidateQueries({ queryKey: [k] }));
  const markPaid = useMutation({
    mutationFn: () => api.markPaid([id]),
    onSuccess: (n) => {
      setConfirming(false);
      setMessage(n === 1 ? 'Köpet är markerat som betalt.' : 'Köpet ändrades inte (det är inte Confirmed längre).');
      refresh();
    },
  });
  const endPeriod = useMutation({
    mutationFn: () => api.endReturnPeriod(id),
    onSuccess: () => {
      setMessage('Returperiodens slut är satt till nu. Kör förfallna nu på Köp och provision, eller vänta på nästa timme.');
      refresh();
    },
  });

  const c = query.data;
  if (query.isPending || query.error) return <div className="page"><QueryState isPending={query.isPending} error={query.error} /></div>;
  if (!c) return <div className="page"><p className="muted">Köpet finns inte. <Link to="/kop">Till Köp och provision</Link></p></div>;

  const direct = c.channel === 'direct';
  const canPay = direct && c.status === 'confirmed';
  const canEnd = direct && c.is_test && c.status === 'pending';
  const error = markPaid.error ?? endPeriod.error;

  return (
    <div className="page">
      <nav className="crumbs" aria-label="Brödsmulor">
        <Link to="/kop"><Icon name="chevron-left" /> Köp och provision</Link>
      </nav>
      <header className="page-head row">
        <div>
          <h1 className="page-title">{c.order_id}</h1>
          <p className="lead">
            <ConversionBadge status={c.status} /> {c.seller_name}{c.is_test && ' (test)'} · {CHANNELS[c.channel]} · {fmtFullDateTime(c.purchased_at)}
          </p>
        </div>
        <div className="actions">
          {canEnd && (
            <span className="test-action">
              <button className="btn" disabled={endPeriod.isPending} onClick={() => { setMessage(null); endPeriod.mutate(); }}>Avsluta returperioden nu</button>
              <span className="muted small">Bara för test</span>
            </span>
          )}
          {canPay && (
            <button className="btn primary" disabled={markPaid.isPending} onClick={() => { setMessage(null); setConfirming(true); }}>
              <Icon name="check" /> Markera som betald
            </button>
          )}
        </div>
      </header>

      {confirming && (
        <div className="confirm-row" role="alertdialog" aria-label="Bekräfta">
          <span>Markera {c.order_id} som betald? Det går inte att ångra i portalen.</span>
          <div className="actions">
            <button className="btn primary small" disabled={markPaid.isPending} onClick={() => markPaid.mutate()}>{markPaid.isPending ? 'Markerar …' : 'Ja, markera'}</button>
            <button className="btn small" onClick={() => setConfirming(false)}>Avbryt</button>
          </div>
        </div>
      )}
      {message && <p className="result" role="status"><Icon name="check" /> {message}</p>}
      {error && <p className="danger" role="alert">{error.message}</p>}

      <Block title="Belopp">
        <dl className="facts">
          <Fact label="Värde exkl. moms">{fmtMoney(c.value_minor, c.currency)}</Fact>
          {direct && <Fact label="Frakt exkl. moms">{fmtMoney(c.shipping_minor, c.currency)}</Fact>}
          <Fact label="Returnerat">{fmtMoney(c.returned_minor, c.currency)}</Fact>
          {direct && <Fact label="Provisionssats">{fmtRate(c.commission_rate)}</Fact>}
          <Fact label="Provision">{fmtMoney(c.commission_minor, c.currency)}</Fact>
          {direct && <Fact label="Returperiodens slut">{fmtFullDateTime(c.return_period_ends_at)}</Fact>}
        </dl>
        {!direct && <p className="note">Belopp och provision kommer från Awin.</p>}
      </Block>

      <Block title="Klicket">
        {c.click ? (
          <dl className="facts">
            <Fact label="Tid">{fmtFullDateTime(c.click.created_at)}</Fact>
            <Fact label="Var i appen">{ORIGINS[c.click.origin] ?? c.click.origin}</Fact>
            <Fact label="Produkt">
              {c.click.product_name ?? <span className="muted">Borttagen produkt</span>}
              {c.click.product_slug && <div className="muted small mono">{c.click.product_slug}</div>}
            </Fact>
            <Fact label="Användare">{c.click.logged_in ? 'Inloggad' : 'Gäst'}</Fact>
            <Fact label="Mål-adress" wide><a href={c.click.target_url} target="_blank" rel="noreferrer" className="break">{c.click.target_url}</a></Fact>
            {c.match_status && c.match_status !== 'matched' && <Fact label="Matchning" wide>{MATCH_STATUS[c.match_status] ?? c.match_status}</Fact>}
          </dl>
        ) : (
          <div className="facts-empty">
            <div className="cell-title">Utan Kroona-klick</div>
            <p className="muted small">{c.match_status ? MATCH_STATUS[c.match_status] ?? c.match_status : 'Klicket finns inte längre.'}</p>
          </div>
        )}
      </Block>

      <Block title="Historik">
        {c.history.length === 0 ? <Empty>Ingen historik.</Empty> : (
          <TableCard label="Historik">
            <table>
              <thead><tr><th>Tid</th><th>Från</th><th>Till</th><th>Orsak</th><th>Vem</th></tr></thead>
              <tbody>
                {c.history.map((h, i) => (
                  <tr key={`${h.at}-${i}`}>
                    <td className="nowrap">{fmtFullDateTime(h.at)}</td>
                    <td>{h.from ? CONVERSION_STATUS[h.from] : <span className="muted">–</span>}</td>
                    <td>{CONVERSION_STATUS[h.to]}</td>
                    <td>{h.reason}</td>
                    <td>{actor(h.actor)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </TableCard>
        )}
      </Block>

      {direct && (
        <Block title="Returer">
          {c.returns.length === 0 ? <Empty>Inga returer.</Empty> : (
            <TableCard label="Returer">
              <table>
                <thead><tr><th>Tid</th><th>Retur</th><th className="num">Belopp exkl. moms</th></tr></thead>
                <tbody>
                  {c.returns.map((r) => (
                    <tr key={r.return_id}>
                      <td className="nowrap">{fmtFullDateTime(r.at)}</td>
                      <td className="mono small">{r.return_id}</td>
                      <td className="num">{fmtMoney(r.amount_minor, c.currency)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </TableCard>
          )}
        </Block>
      )}

      {c.network && <AwinBlock n={c.network} />}
    </div>
  );
}

function AwinBlock({ n }: { n: NonNullable<Conversion['network']> }) {
  return (
    <Block title="Awin">
      <dl className="facts">
        <Fact label="Status hos Awin">{n.status ? NETWORK_STATUS[n.status] ?? n.status : '–'}</Fact>
        <Fact label="Utbetald">{n.paid_to_publisher == null ? '–' : n.paid_to_publisher ? 'Ja' : 'Nej'}</Fact>
        <Fact label="Transaktionsdatum">{fmtFullDateTime(n.transaction_date)}</Fact>
        <Fact label="Valideringsdatum">{fmtFullDateTime(n.validation_date)}</Fact>
        <Fact label="Transaktion"><span className="mono small">{n.transaction_id}</span></Fact>
        <Fact label="Clickref"><span className="mono small">{n.click_ref ?? '–'}</span></Fact>
        <Fact label="Senast hämtad">{fmtFullDateTime(n.last_synced_at)}</Fact>
        {n.format_error && <Fact label="Formatfel"><span className="danger">{n.format_error}</span></Fact>}
      </dl>
      <RawJson id="awin-raw" label="Visa transaktionen" value={n.raw} />
    </Block>
  );
}

function Block({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="run-section">
      <h2 className="section-title">{title}</h2>
      {children}
    </section>
  );
}

function Fact({ label, children, wide }: { label: string; children: ReactNode; wide?: boolean }) {
  return (
    <div className={wide ? 'fact wide' : 'fact'}>
      <dt>{label}</dt>
      <dd>{children}</dd>
    </div>
  );
}
