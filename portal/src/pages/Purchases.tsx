// Köp och provision (/kop?dagar=7|30|90&org=<id>&kanal=direct|network&vy=kop|avvisade|klick|awin&status=…&sida=n).
// Brief 106 (E4). Filtren ligger i adressen. Statusar visas som text (ingen färg).
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api, type Channel, type ConversionRow, type ConversionStatus, type Filters, type SyncRun } from '../api';
import {
  CHANNELS, CONVERSION_STATUS, ENDPOINTS, NETWORK_STATUS, ORIGINS, PROBLEMS, REJECTION_REASONS,
  fmtDateTime, fmtDuration, fmtMoney, fmtNumber, fmtPercent,
} from '../format';
import { Icon } from '../Icon';
import { ConversionBadge, Counter, Empty, QueryState, RawJson, TableCard } from '../ui';

type View = 'kop' | 'avvisade' | 'klick' | 'awin';
const VIEWS: { value: View; label: string }[] = [
  { value: 'kop', label: 'Köp' },
  { value: 'avvisade', label: 'Avvisade' },
  { value: 'klick', label: 'Klick' },
  { value: 'awin', label: 'Awin' },
];
const PERIODS = [7, 30, 90];
const STATUSES: ConversionStatus[] = ['pending', 'confirmed', 'cancelled', 'paid'];
const PAGE = 50;

/** Filtren och vyn ur adressen, och en funktion som ändrar dem. */
function useParamsState() {
  const [params, setParams] = useSearchParams();
  const days = PERIODS.includes(Number(params.get('dagar'))) ? Number(params.get('dagar')) : 30;
  const channel = (['direct', 'network'].includes(params.get('kanal') ?? '') ? params.get('kanal') : null) as Channel | null;
  const filters: Filters = { days, organization: params.get('org'), channel };
  const view = (VIEWS.some((v) => v.value === params.get('vy')) ? params.get('vy') : 'kop') as View;
  const status = (STATUSES.includes(params.get('status') as ConversionStatus) ? params.get('status') : null) as ConversionStatus | null;
  const page = Math.max(0, Number(params.get('sida') ?? 1) - 1) || 0;
  const update = (patch: Record<string, string | null>) =>
    setParams((p) => {
      const next = new URLSearchParams(p);
      Object.entries(patch).forEach(([k, v]) => (v == null ? next.delete(k) : next.set(k, v)));
      return next;
    });
  const linkTo = (patch: Record<string, string | null>) => {
    const next = new URLSearchParams(params);
    Object.entries(patch).forEach(([k, v]) => (v == null ? next.delete(k) : next.set(k, v)));
    return `/kop?${next.toString()}`;
  };
  return { filters, view, status, page, update, linkTo };
}

export function PurchasesPage() {
  const { filters, view, status, page, update, linkTo } = useParamsState();
  const orgs = useQuery({ queryKey: ['filterOrganizations'], queryFn: api.filterOrganizations, staleTime: 60_000 });
  const runs = useQuery({ queryKey: ['syncRuns'], queryFn: () => api.syncRuns(20) });
  const latest = runs.data?.[0];
  // Filterbyte: tillbaka till sida 1.
  const setFilter = (patch: Record<string, string | null>) => update({ ...patch, sida: null });

  return (
    <div className="page">
      <header className="page-head">
        <h1 className="page-title">Köp och provision</h1>
        <p className="lead">Klick, köp och provision från direktbutiker och Awin. Markera betalda köp och följ hämtningarna från Awin.</p>
      </header>

      {latest?.error && (
        <div className="alert" role="alert">
          <strong>Senaste hämtningen från Awin misslyckades ({fmtDateTime(latest.started_at)}):</strong> {latest.error}.{' '}
          <Link to={linkTo({ vy: 'awin' })}>Till fliken Awin</Link>
        </div>
      )}

      <div className="filters">
        <FilterGroup label="Period">
          {PERIODS.map((d) => (
            <Pill key={d} active={filters.days === d} onClick={() => setFilter({ dagar: d === 30 ? null : String(d) })}>{d} dagar</Pill>
          ))}
        </FilterGroup>
        <FilterGroup label="Butik">
          <Pill active={!filters.organization} onClick={() => setFilter({ org: null })}>Alla</Pill>
          {orgs.data?.map((o) => (
            <Pill key={o.id} active={filters.organization === o.id} onClick={() => setFilter({ org: o.id })}>
              {o.name}{o.is_test && <span className="muted"> · test</span>}
            </Pill>
          ))}
        </FilterGroup>
        <FilterGroup label="Kanal">
          <Pill active={!filters.channel} onClick={() => setFilter({ kanal: null })}>Alla</Pill>
          <Pill active={filters.channel === 'direct'} onClick={() => setFilter({ kanal: 'direct' })}>Direkt</Pill>
          <Pill active={filters.channel === 'network'} onClick={() => setFilter({ kanal: 'network' })}>Nätverk</Pill>
        </FilterGroup>
      </div>

      <SummaryCards filters={filters} />

      <div className="tabs" role="tablist" aria-label="Vy">
        {VIEWS.map((v) => (
          <button key={v.value} role="tab" aria-selected={view === v.value} className={view === v.value ? 'tab active' : 'tab'}
            onClick={() => update({ vy: v.value === 'kop' ? null : v.value, sida: null, status: v.value === 'kop' ? status : null })}>
            {v.label}
          </button>
        ))}
      </div>

      {view === 'kop' && <PurchasesView filters={filters} status={status} page={page} update={update} />}
      {view === 'avvisade' && <RejectionsView organization={filters.organization} />}
      {view === 'klick' && <ClicksView filters={filters} />}
      {view === 'awin' && <AwinView runs={runs.data} runsPending={runs.isPending} runsError={runs.error} />}
    </div>
  );
}

function FilterGroup({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="filter-group" role="group" aria-label={label}>
      <span className="filter-label">{label}</span>
      <div className="pills">{children}</div>
    </div>
  );
}

function Pill({ active, onClick, children }: { active: boolean; onClick: () => void; children: ReactNode }) {
  return <button className={active ? 'pill active' : 'pill'} aria-pressed={active} onClick={onClick}>{children}</button>;
}

// ---------------------------------------------------------------------------
// Sammanställningen
// ---------------------------------------------------------------------------
function SummaryCards({ filters }: { filters: Filters }) {
  const summary = useQuery({ queryKey: ['summary', filters], queryFn: () => api.summary(filters) });
  const s = summary.data;
  if (!s) return <QueryState isPending={summary.isPending} error={summary.error} />;
  const sek = (minor?: number) => fmtMoney(minor ?? 0);
  const value = s.value.find((v) => v.currency === 'SEK');
  const comm = (st: ConversionStatus) => s.commission.find((c) => c.status === st && c.currency === 'SEK');
  const others = s.currencies.filter((c) => c !== 'SEK');
  const count = (n?: number) => `${fmtNumber(n ?? 0)} köp`;
  return (
    <section aria-label="Sammanställning" className="summary">
      <div className="counters">
        <Counter label="Klick" value={s.clicks} />
        <Counter label="Köp" value={s.with_click + s.without_click} sub={`${fmtNumber(s.with_click)} med Kroona-klick`} />
        <Counter label="Köp utan Kroona-klick" value={s.without_click} />
        <Counter label="Konvertering" value={fmtPercent(s.conversion_rate)} />
        <Counter label="Ordervärde exkl. moms" value={sek(value?.minor)} />
      </div>
      <div className="counters">
        {STATUSES.map((st) => (
          <Counter key={st} label={`Provision ${CONVERSION_STATUS[st]}`} value={sek(comm(st)?.minor)} sub={count(comm(st)?.count)} />
        ))}
      </div>
      <p className="note">
        Senaste {s.days} dagarna. Köp räknas på köpdatum och tas med även om de är Cancelled. Konvertering = köp med Kroona-klick / klick.
        Ordervärde = värde minus returer, utan Cancelled.
      </p>
      {others.length > 0 && <p className="note">Även köp i {others.join(', ')}, visas inte i summan.</p>}
    </section>
  );
}

// ---------------------------------------------------------------------------
// Köp
// ---------------------------------------------------------------------------
const selectable = (r: ConversionRow) => r.status === 'confirmed' && r.channel === 'direct';

function PurchasesView({ filters, status, page, update }: {
  filters: Filters; status: ConversionStatus | null; page: number; update: (p: Record<string, string | null>) => void;
}) {
  const qc = useQueryClient();
  const navigate = useNavigate();
  const list = useQuery({ queryKey: ['conversions', filters, status, page], queryFn: () => api.conversions(filters, status, PAGE, page * PAGE) });
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [confirming, setConfirming] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const refresh = () => {
    qc.invalidateQueries({ queryKey: ['conversions'] });
    qc.invalidateQueries({ queryKey: ['summary'] });
    qc.invalidateQueries({ queryKey: ['conversion'] });
  };
  const markPaid = useMutation({
    mutationFn: (ids: string[]) => api.markPaid(ids),
    onSuccess: (n) => {
      setMessage(n === 0 ? 'Inget köp ändrades (de var inte Confirmed längre).' : `${fmtNumber(n)} köp ${n === 1 ? 'markerat som betalt' : 'markerade som betalda'}.`);
      setSelected(new Set());
      setConfirming(false);
      refresh();
    },
  });
  const confirmDue = useMutation({
    mutationFn: api.confirmDue,
    onSuccess: (n) => {
      setMessage(n === 0 ? 'Inga köp hade förfallit.' : `${fmtNumber(n)} köp flyttades till Confirmed.`);
      refresh();
    },
  });
  // Nytt urval: rensa markeringen.
  useEffect(() => setSelected(new Set()), [filters.days, filters.organization, filters.channel, status, page]);

  const rows = list.data?.rows ?? [];
  const choosable = rows.filter(selectable);
  const allChosen = choosable.length > 0 && choosable.every((r) => selected.has(r.id));
  const toggle = (id: string) => setSelected((s) => {
    const n = new Set(s);
    if (n.has(id)) n.delete(id); else n.add(id);
    return n;
  });
  const total = list.data?.total ?? 0;
  const error = markPaid.error ?? confirmDue.error;

  return (
    <section aria-label="Köp" className="tab-panel">
      <div className="section-head">
        <div className="pills" role="group" aria-label="Status">
          <Pill active={!status} onClick={() => update({ status: null, sida: null })}>Alla</Pill>
          {STATUSES.map((s) => <Pill key={s} active={status === s} onClick={() => update({ status: s, sida: null })}>{CONVERSION_STATUS[s]}</Pill>)}
        </div>
        <div className="actions">
          <button className="btn" disabled={confirmDue.isPending} onClick={() => { setMessage(null); confirmDue.mutate(); }}>
            {confirmDue.isPending ? 'Kör …' : 'Kör förfallna nu'}
          </button>
          <button className="btn primary" disabled={selected.size === 0 || markPaid.isPending} onClick={() => { setMessage(null); setConfirming(true); }}>
            <Icon name="check" /> Markera som betald{selected.size > 0 ? ` (${selected.size})` : ''}
          </button>
        </div>
      </div>
      <p className="note top">Kör förfallna nu flyttar direktköp vars returperiod gått ut till Confirmed. Görs annars automatiskt varje timme. Bara Confirmed direktköp kan markeras som betalda.</p>

      {confirming && (
        <div className="confirm-row" role="alertdialog" aria-label="Bekräfta">
          <span>Markera {selected.size} köp som {selected.size === 1 ? 'betalt' : 'betalda'}?</span>
          <div className="actions">
            <button className="btn primary small" disabled={markPaid.isPending} onClick={() => markPaid.mutate([...selected])}>
              {markPaid.isPending ? 'Markerar …' : 'Ja, markera'}
            </button>
            <button className="btn small" onClick={() => setConfirming(false)}>Avbryt</button>
          </div>
        </div>
      )}
      {message && <p className="result" role="status"><Icon name="check" /> {message}</p>}
      {error && <p className="danger" role="alert">{error.message}</p>}

      <QueryState isPending={list.isPending} error={list.error} />
      {list.data && total === 0 && <Empty>Inga köp i perioden{status ? ` med status ${CONVERSION_STATUS[status]}` : ''}.</Empty>}
      {rows.length > 0 && (
        <>
          <TableCard label="Köp">
            <table>
              <thead>
                <tr>
                  <th className="check">
                    <input type="checkbox" aria-label="Markera alla Confirmed direktköp på sidan" checked={allChosen} disabled={choosable.length === 0}
                      onChange={() => setSelected(allChosen ? new Set() : new Set(choosable.map((r) => r.id)))} />
                  </th>
                  <th>Datum</th>
                  <th>Butik</th>
                  <th>Order</th>
                  <th>Kanal</th>
                  <th>Klick</th>
                  <th className="num">Värde exkl. moms</th>
                  <th className="num">Provision</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={r.id} className="clickable" onClick={() => navigate(`/kop/${r.id}`)}>
                    <td className="check" onClick={(e) => e.stopPropagation()}>
                      {selectable(r) && (
                        <input type="checkbox" aria-label={`Markera ${r.order_id}`} checked={selected.has(r.id)} onChange={() => toggle(r.id)} />
                      )}
                    </td>
                    <td className="nowrap">{fmtDateTime(r.purchased_at)}</td>
                    <td>{r.seller_name}</td>
                    <td className="mono small"><Link to={`/kop/${r.id}`} onClick={(e) => e.stopPropagation()}>{r.order_id}</Link></td>
                    <td>{CHANNELS[r.channel]}</td>
                    <td className={r.has_click ? 'nowrap' : 'nowrap muted'}>{r.has_click ? 'Kroona-klick' : 'utan Kroona-klick'}</td>
                    <td className="num">
                      {fmtMoney(r.value_minor, r.currency)}
                      {r.returned_minor > 0 && <div className="muted small">retur −{fmtMoney(r.returned_minor, r.currency)}</div>}
                    </td>
                    <td className="num">{fmtMoney(r.commission_minor, r.currency)}</td>
                    <td><ConversionBadge status={r.status} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </TableCard>
          <div className="pager">
            <span className="muted small">Visar {fmtNumber(page * PAGE + 1)}–{fmtNumber(page * PAGE + rows.length)} av {fmtNumber(total)}</span>
            {total > PAGE && (
              <div className="actions">
                <button className="btn small" disabled={page === 0} onClick={() => update({ sida: page === 1 ? null : String(page) })}>Föregående</button>
                <button className="btn small" disabled={(page + 1) * PAGE >= total} onClick={() => update({ sida: String(page + 2) })}>Nästa</button>
              </div>
            )}
          </div>
        </>
      )}
    </section>
  );
}

// ---------------------------------------------------------------------------
// Avvisade
// ---------------------------------------------------------------------------
function RejectionsView({ organization }: { organization: string | null }) {
  const list = useQuery({ queryKey: ['rejections', organization], queryFn: () => api.rejections(organization) });
  return (
    <section aria-label="Avvisade" className="tab-panel">
      <p className="note top">Rapporter från direktbutikernas API som Kroona inte tog emot. De senaste 200, oberoende av period och kanal.</p>
      <QueryState isPending={list.isPending} error={list.error} />
      {list.data?.length === 0 && <Empty>Inga avvisade rapporter.</Empty>}
      {!!list.data?.length && (
        <TableCard label="Avvisade rapporter">
          <table>
            <thead><tr><th>Tid</th><th>Butik</th><th>Rapport</th><th>Orsak</th><th><span className="sr-only">Kroppen</span></th></tr></thead>
            <tbody>
              {list.data.map((r) => (
                <tr key={r.id}>
                  <td className="nowrap">{fmtDateTime(r.created_at)}</td>
                  <td>{r.organization_name ?? <span className="muted">Okänd (nyckeln stämde inte)</span>}</td>
                  <td>{ENDPOINTS[r.endpoint] ?? r.endpoint}</td>
                  <td>
                    {REJECTION_REASONS[r.reason] ?? r.reason}
                    <div className="muted small mono">{r.reason}</div>
                  </td>
                  <td className="actions-cell"><RawJson id={`rej-${r.id}`} value={r.payload} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        </TableCard>
      )}
    </section>
  );
}

// ---------------------------------------------------------------------------
// Klick
// ---------------------------------------------------------------------------
function ClicksView({ filters }: { filters: Filters }) {
  const list = useQuery({ queryKey: ['clicks', filters], queryFn: () => api.clicks(filters) });
  return (
    <section aria-label="Klick" className="tab-panel">
      <p className="note top">Högst 200 klick, nyaste först. Köp = klicket är Kroona-klick på ett köp.</p>
      <QueryState isPending={list.isPending} error={list.error} />
      {list.data?.length === 0 && <Empty>Inga klick i perioden.</Empty>}
      {!!list.data?.length && (
        <TableCard label="Klick">
          <table>
            <thead><tr><th>Tid</th><th>Butik</th><th>Produkt</th><th>Kanal</th><th>Var i appen</th><th>Användare</th><th>Köp</th></tr></thead>
            <tbody>
              {list.data.map((k) => (
                <tr key={k.click_id}>
                  <td className="nowrap">{fmtDateTime(k.created_at)}</td>
                  <td>{k.seller_name}</td>
                  <td>
                    {k.product_name ?? <span className="muted">Borttagen produkt</span>}
                    {k.product_slug && <div className="muted small mono">{k.product_slug}</div>}
                  </td>
                  <td>{CHANNELS[k.channel] ?? k.channel}</td>
                  <td>{ORIGINS[k.origin] ?? k.origin}</td>
                  <td>{k.logged_in ? 'Inloggad' : 'Gäst'}</td>
                  <td>{k.converted ? 'Ja' : <span className="muted">Nej</span>}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </TableCard>
      )}
    </section>
  );
}

// ---------------------------------------------------------------------------
// Awin
// ---------------------------------------------------------------------------
type SyncState = { state: 'idle' } | { state: 'running' } | { state: 'done'; runId: string } | { state: 'slow' } | { state: 'error'; message: string };

function AwinView({ runs, runsPending, runsError }: { runs: SyncRun[] | undefined; runsPending: boolean; runsError: Error | null }) {
  const qc = useQueryClient();
  const problems = useQuery({ queryKey: ['networkTransactions', true], queryFn: () => api.networkTransactions(true) });
  const any = useQuery({ queryKey: ['networkTransactions', false], queryFn: () => api.networkTransactions(false) });
  const [sync, setSync] = useState<SyncState>({ state: 'idle' });
  const mounted = useRef(true);
  useEffect(() => {
    mounted.current = true;
    return () => { mounted.current = false; };
  }, []);

  // admin_network_sync_now() svarar bara med pg_net:s request-id. Körningarna
  // läses om var 3:e sekund tills en ny, avslutad körning syns (högst 30 s).
  const syncNow = async () => {
    const before = runs?.[0]?.id ?? null;
    setSync({ state: 'running' });
    try {
      await api.syncNow();
      for (let i = 0; i < 10 && mounted.current; i++) {
        await new Promise((r) => setTimeout(r, 3000));
        const fresh = await api.syncRuns(20);
        qc.setQueryData(['syncRuns'], fresh);
        const newest = fresh[0];
        if (newest && newest.id !== before && newest.finished_at) {
          setSync({ state: 'done', runId: newest.id });
          ['summary', 'conversions', 'networkTransactions', 'conversion'].forEach((k) => qc.invalidateQueries({ queryKey: [k] }));
          return;
        }
      }
      if (mounted.current) setSync({ state: 'slow' });
    } catch (e) {
      if (mounted.current) setSync({ state: 'error', message: e instanceof Error ? e.message : String(e) });
    }
  };

  return (
    <section aria-label="Awin" className="tab-panel">
      <div className="section-head">
        <h2 className="section-title">Hämtningar</h2>
        <div className="actions">
          {sync.state === 'running' && <span className="progress" aria-live="polite"><span className="spinner" aria-hidden="true" /> Hämtar från Awin …</span>}
          <button className="btn primary" disabled={sync.state === 'running'} onClick={syncNow}><Icon name="refresh-1" /> Hämta nu</button>
        </div>
      </div>
      <p className="note top">Kroona hämtar transaktionerna från Awin automatiskt var sjätte timme.</p>
      {sync.state === 'done' && <p className="result" role="status"><Icon name="check" /> Hämtningen är klar. Den står överst och är markerad.</p>}
      {sync.state === 'slow' && <p className="note" role="status">Hämtningen har startat men är inte klar än. Ladda om sidan om en stund.</p>}
      {sync.state === 'error' && <p className="danger" role="alert">{sync.message}</p>}

      <QueryState isPending={runsPending} error={runsError} />
      {runs?.length === 0 && <Empty>Inga hämtningar från Awin än.</Empty>}
      {!!runs?.length && (
        <TableCard label="Hämtningar från Awin">
          <table>
            <thead>
              <tr>
                <th>Start</th><th className="num">Längd</th><th className="num">Hämtade</th><th className="num">Nya</th><th className="num">Ändrade</th>
                <th className="num">Oförändrade</th><th className="num">Okänd annonsör</th><th className="num">Fel</th><th>Felet</th>
              </tr>
            </thead>
            <tbody>
              {runs.map((r) => (
                <tr key={r.id} className={sync.state === 'done' && sync.runId === r.id ? 'highlight' : undefined}>
                  <td className="nowrap">{fmtDateTime(r.started_at)}</td>
                  <td className="num">{r.finished_at ? fmtDuration(r.started_at, r.finished_at) : 'Pågår'}</td>
                  <td className="num">{fmtNumber(r.fetched_count)}</td>
                  <td className="num">{fmtNumber(r.new_count)}</td>
                  <td className="num">{fmtNumber(r.changed_count)}</td>
                  <td className="num">{fmtNumber(r.unchanged_count)}</td>
                  <td className="num">{fmtNumber(r.unknown_advertiser_count)}</td>
                  <td className={r.failed_count > 0 ? 'num danger' : 'num'}>{fmtNumber(r.failed_count)}</td>
                  <td className="value">
                    {r.error ? <span className="danger">{r.error}</span> : r.errors.length ? (
                      <span className="small">{r.errors.slice(0, 3).map((e) => `${e.transaction_id}: ${e.error}`).join(' · ')}</span>
                    ) : <span className="muted">–</span>}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </TableCard>
      )}

      <h2 className="section-title spaced">Transaktioner med problem</h2>
      <QueryState isPending={problems.isPending || any.isPending} error={problems.error ?? any.error} />
      {any.data?.length === 0 && <Empty>Inga transaktioner från Awin än.</Empty>}
      {!!any.data?.length && problems.data?.length === 0 && <Empty>Inga transaktioner med problem.</Empty>}
      {!!problems.data?.length && (
        <TableCard label="Transaktioner med problem">
          <table>
            <thead>
              <tr>
                <th>Transaktion</th><th>Annonsör</th><th>Problem</th><th>Status hos Awin</th><th className="num">Belopp</th>
                <th className="num">Provision</th><th>Köpet</th><th><span className="sr-only">Transaktionen</span></th>
              </tr>
            </thead>
            <tbody>
              {problems.data.map((t) => (
                <tr key={t.id}>
                  <td className="mono small">
                    {t.transaction_id}
                    <div className="muted">{fmtDateTime(t.transaction_date ?? t.last_synced_at)}</div>
                  </td>
                  <td>{t.seller_name ?? <span className="muted">Okänd</span>}<div className="muted small mono">{t.advertiser_id ?? '–'}</div></td>
                  <td>
                    {t.problem ? PROBLEMS[t.problem] : '–'}
                    {t.format_error && <div className="muted small">{t.format_error}</div>}
                  </td>
                  <td>{t.network_status ? NETWORK_STATUS[t.network_status] ?? t.network_status : '–'}{t.paid_to_publisher && <div className="muted small">utbetald</div>}</td>
                  <td className="num">{fmtMoney(t.sale_amount_minor, t.currency ?? 'SEK')}</td>
                  <td className="num">{fmtMoney(t.commission_minor, t.currency ?? 'SEK')}</td>
                  <td>
                    {t.conversion_id ? (
                      <><Link to={`/kop/${t.conversion_id}`} className="mono small">{t.conversion_order_id}</Link>
                        {t.conversion_status && <div><ConversionBadge status={t.conversion_status} /></div>}</>
                    ) : <span className="muted">Inget köp</span>}
                  </td>
                  <td className="actions-cell"><RawJson id={`tx-${t.id}`} value={t.raw} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        </TableCard>
      )}
    </section>
  );
}
