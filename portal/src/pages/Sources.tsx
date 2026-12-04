// Källor och inläsningar (/).
import { useState } from 'react';
import { Link } from 'react-router';
import { useQuery } from '@tanstack/react-query';
import { api, type Source } from '../api';
import { FORMATS, PHASES, TYPES, fmtDateTime, fmtDuration, fmtNumber, isStale } from '../format';
import { useImportRunner } from '../importRunner';
import { Empty, QueryState, StatusBadge, TableCard } from '../ui';

export function SourcesPage() {
  const runner = useImportRunner();
  const busy = Object.values(runner.states).some((s) => s.running);
  const sources = useQuery({ queryKey: ['sources'], queryFn: api.sources, refetchInterval: busy ? 3000 : false });
  const [filter, setFilter] = useState<string | null>(null);
  const runs = useQuery({ queryKey: ['runs', filter], queryFn: () => api.runs(filter, 50), refetchInterval: busy ? 3000 : false });

  return (
    <div className="page">
      <header className="page-head">
        <h1 className="page-title">Källor och inläsningar</h1>
        <p className="lead">Butikernas produktfiler. Läs in en fil, följ körningen och se vad den ändrade.</p>
      </header>

      <section aria-labelledby="sources-h">
        <h2 id="sources-h" className="section-title">Källor</h2>
        <QueryState isPending={sources.isPending} error={sources.error} />
        {sources.data && (
          <TableCard label="Källor">
            <table>
              <thead>
                <tr>
                  <th>Källa</th>
                  <th>Typ och format</th>
                  <th>Senaste körning</th>
                  <th className="num">Produkter</th>
                  <th className="num">Fel</th>
                  <th><span className="sr-only">Åtgärder</span></th>
                </tr>
              </thead>
              <tbody>
                {sources.data.map((s) => <SourceRow key={s.id} source={s} />)}
              </tbody>
            </table>
          </TableCard>
        )}
      </section>

      <section aria-labelledby="runs-h">
        <div className="section-head">
          <h2 id="runs-h" className="section-title">Senaste körningar</h2>
          <div className="pills" role="group" aria-label="Filtrera på källa">
            <button className={filter === null ? 'pill active' : 'pill'} aria-pressed={filter === null} onClick={() => setFilter(null)}>Alla</button>
            {sources.data?.map((s) => (
              <button key={s.slug} className={filter === s.slug ? 'pill active' : 'pill'} aria-pressed={filter === s.slug} onClick={() => setFilter(s.slug)}>
                {s.name}
              </button>
            ))}
          </div>
        </div>
        <QueryState isPending={runs.isPending} error={runs.error} />
        {runs.data && runs.data.length === 0 && <Empty>Inga körningar än.</Empty>}
        {runs.data && runs.data.length > 0 && (
          <TableCard label="Senaste körningar">
            <table>
              <thead>
                <tr>
                  <th>Tid</th>
                  <th>Källa</th>
                  <th>Status</th>
                  <th className="num">Rader</th>
                  <th className="num">Nya</th>
                  <th className="num">Ändrade erbjudanden</th>
                  <th className="num">Utgångna</th>
                  <th className="num">Överhoppade</th>
                  <th className="num">Fel</th>
                  <th className="num">Tid det tog</th>
                </tr>
              </thead>
              <tbody>
                {runs.data.map((r) => (
                  <tr key={r.id}>
                    <td className="nowrap"><Link to={`/korning/${r.id}`}>{fmtDateTime(r.started_at)}</Link></td>
                    <td>{r.source_name}</td>
                    <td>
                      <StatusBadge status={r.status} phase={r.phase} />
                      {r.phase !== 'done' && <span className="muted small"> {PHASES[r.phase] ?? r.phase}</span>}
                    </td>
                    <td className="num">{fmtNumber(r.rows_total)}</td>
                    <td className="num">{fmtNumber(r.new_products)}</td>
                    <td className="num">{fmtNumber(r.updated_offers)}</td>
                    <td className="num">{fmtNumber(r.expired_offers)}</td>
                    <td className="num">{fmtNumber(r.skipped)}</td>
                    <td className={r.errors > 0 ? 'num danger' : 'num'}>{fmtNumber(r.errors)}</td>
                    <td className="num">{fmtDuration(r.started_at, r.finished_at)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </TableCard>
        )}
        <p className="note">Överhoppade = rader utanför urvalet eller i kategorier som mappas till Hoppa över.</p>
      </section>
    </div>
  );
}

function SourceRow({ source: s }: { source: Source }) {
  const { states, run } = useImportRunner();
  const st = states[s.slug];
  const last = s.last_run;
  const serverBusy = !!last && last.status === 'running' && last.phase !== 'done' && !isStale(last.updated_at);
  const running = st?.running || (serverBusy && !st?.done);
  const interrupted = !!last && last.phase !== 'done' && !running;

  return (
    <tr>
      <td>
        <div className="cell-title">{s.name} {s.hidden && <span className="badge">Dold</span>}</div>
        <div className="muted small mono">{s.slug}</div>
      </td>
      <td>
        {TYPES[s.type] ?? s.type} · {FORMATS[s.format] ?? s.format}
        <div className="muted small">{s.reads_from === 'network' ? 'Hämtas från nätverket' : 'Fil i Storage'}</div>
      </td>
      <td>
        {running ? (
          <div className="progress" aria-live="polite">
            <span className="spinner" aria-hidden="true" />
            {st?.running ? `${PHASES[st.phase] ?? 'Startar'}${st.cursor ? `, rad ${fmtNumber(st.cursor)}` : ''}` : `Pågår (${PHASES[last!.phase] ?? last!.phase})`}
          </div>
        ) : last ? (
          <>
            <div>{fmtDateTime(last.started_at)} <StatusBadge status={last.status} /></div>
            <div className="muted small">
              {interrupted ? `Avbruten i fas ${PHASES[last.phase] ?? last.phase}` : fmtDuration(last.started_at, last.finished_at)}
            </div>
          </>
        ) : (
          <span className="muted">Aldrig inläst</span>
        )}
        {st?.error && (
          <div className="row-error" role="alert">
            <span className="danger">{st.error}</span>
            <button className="btn small" onClick={() => run(s.slug, st.runId)}>Försök igen</button>
          </div>
        )}
      </td>
      <td className="num">{fmtNumber(s.products)}</td>
      <td className={last && last.errors > 0 ? 'num danger' : 'num'}>{last ? fmtNumber(last.errors) : '–'}</td>
      <td className="actions-cell"><div className="actions end">
        <button className={s.hidden ? 'btn' : 'btn primary'} disabled={running} onClick={() => run(s.slug)}>
          Läs in nu
        </button>
        {last ? <Link className="btn" to={`/korning/${st?.runId ?? last.id}`}>Visa körning</Link> : <span className="btn disabled" aria-disabled="true">Visa körning</span>}
      </div></td>
    </tr>
  );
}
