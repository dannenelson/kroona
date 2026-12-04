// Kategorimappning (/kategorier?kalla=<slug>&vy=saknas|regler|overhoppade).
import { useMemo, useState, type FormEvent } from 'react';
import { useSearchParams } from 'react-router';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api, type CategoryNode, type Mapping, type Unmapped } from '../api';
import { CategoryPicker, SKIP } from '../CategoryPicker';
import { fmtDate, fmtNumber } from '../format';
import { Empty, QueryState, TableCard } from '../ui';

type View = 'saknas' | 'regler' | 'overhoppade';
const VIEWS: { value: View; label: string }[] = [
  { value: 'saknas', label: 'Saknar mappning' },
  { value: 'regler', label: 'Alla regler' },
  { value: 'overhoppade', label: 'Överhoppade' },
];

export function CategoriesPage() {
  const [params, setParams] = useSearchParams();
  const sources = useQuery({ queryKey: ['sources'], queryFn: api.sources });
  const tree = useQuery({ queryKey: ['tree'], queryFn: api.categoryTree, staleTime: Infinity });
  const source = params.get('kalla') ?? sources.data?.find((s) => !s.hidden)?.slug ?? sources.data?.[0]?.slug ?? null;
  const view = (VIEWS.some((v) => v.value === params.get('vy')) ? params.get('vy') : 'saknas') as View;
  const update = (patch: Record<string, string>) => setParams((p) => {
    const next = new URLSearchParams(p);
    Object.entries(patch).forEach(([k, v]) => next.set(k, v));
    return next;
  });

  return (
    <div className="page">
      <header className="page-head">
        <h1 className="page-title">Kategorimappning</h1>
        <p className="lead">Butikens kategorier kopplas till Kroonas träd. Längsta prefix vinner. Ändringar gäller från nästa inläsning.</p>
      </header>
      <QueryState isPending={sources.isPending || tree.isPending} error={sources.error ?? tree.error} />
      {sources.data && tree.data && source && (
        <>
          <div className="pills" role="group" aria-label="Källa">
            {sources.data.map((s) => (
              <button key={s.slug} className={s.slug === source ? 'pill active' : 'pill'} aria-pressed={s.slug === source} onClick={() => update({ kalla: s.slug })}>
                {s.name}
                {s.unmapped > 0 && <span className="pill-count" aria-label={`${s.unmapped} saknar mappning`}>{s.unmapped}</span>}
              </button>
            ))}
          </div>
          <div className="tabs" role="tablist" aria-label="Vy">
            {VIEWS.map((v) => (
              <button key={v.value} role="tab" aria-selected={view === v.value} className={view === v.value ? 'tab active' : 'tab'} onClick={() => update({ vy: v.value })}>
                {v.label}
              </button>
            ))}
          </div>
          {view === 'saknas' ? <UnmappedView source={source} tree={tree.data} /> : <RulesView source={source} tree={tree.data} skippedOnly={view === 'overhoppade'} />}
        </>
      )}
    </div>
  );
}

function useSaveMapping(source: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ prefix, category }: { prefix: string; category: string }) => api.setMapping(source, prefix, category === SKIP ? null : category),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['mappings', source] });
      qc.invalidateQueries({ queryKey: ['unmapped', source] });
      qc.invalidateQueries({ queryKey: ['sources'] });
    },
  });
}

function UnmappedView({ source, tree }: { source: string; tree: CategoryNode[] }) {
  const unmapped = useQuery({ queryKey: ['unmapped', source], queryFn: () => api.unmapped(source) });
  return (
    <>
      <QueryState isPending={unmapped.isPending} error={unmapped.error} />
      {unmapped.data?.length === 0 && <Empty>Alla butikens kategorier i senaste körningen har en mappning.</Empty>}
      {!!unmapped.data?.length && (
        <TableCard label="Saknar mappning">
          <table>
            <thead>
              <tr><th>Butikens kategori</th><th className="num">Rader</th><th>Exempel</th><th>Prefix och Kroona-kategori</th></tr>
            </thead>
            <tbody>
              {unmapped.data.map((u) => <UnmappedRow key={u.path} source={source} row={u} tree={tree} />)}
            </tbody>
          </table>
        </TableCard>
      )}
    </>
  );
}

function UnmappedRow({ source, row, tree }: { source: string; row: Unmapped; tree: CategoryNode[] }) {
  const [prefix, setPrefix] = useState(row.path);
  const [category, setCategory] = useState('');
  const save = useSaveMapping(source);
  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (category) save.mutate({ prefix, category });
  };
  return (
    <tr>
      <td className="strong">{row.path}</td>
      <td className="num">{fmtNumber(row.rows)}</td>
      <td className="muted small">{row.examples.join(' · ')}</td>
      <td>
        {row.mapped ? (
          <span className="badge status-succeeded">Mappad, gäller från nästa inläsning</span>
        ) : (
          <form className="inline-form" onSubmit={submit}>
            <input aria-label={`Prefix för ${row.path}`} value={prefix} onChange={(e) => setPrefix(e.target.value)} />
            <CategoryPicker tree={tree} value={category} onChange={setCategory} label={`Kroona-kategori för ${row.path}`} />
            <button className="btn primary" disabled={!category || !prefix.trim() || save.isPending}>Spara</button>
            {save.error && <span className="danger" role="alert">{save.error.message}</span>}
          </form>
        )}
      </td>
    </tr>
  );
}

function RulesView({ source, tree, skippedOnly }: { source: string; tree: CategoryNode[]; skippedOnly: boolean }) {
  const mappings = useQuery({ queryKey: ['mappings', source], queryFn: () => api.mappings(source) });
  const [search, setSearch] = useState('');
  const [adding, setAdding] = useState(false);
  const rows = useMemo(() => {
    const q = search.trim().toLowerCase();
    return (mappings.data ?? [])
      .filter((m) => !skippedOnly || !m.category)
      .filter((m) => !q || m.prefix.toLowerCase().includes(q) || m.category?.path.toLowerCase().includes(q));
  }, [mappings.data, search, skippedOnly]);

  return (
    <>
      <div className="toolbar">
        <input type="search" className="search" aria-label="Sök bland reglerna" placeholder="Sök prefix eller kategori" value={search} onChange={(e) => setSearch(e.target.value)} />
        <button className="btn primary" onClick={() => setAdding(true)} disabled={adding}>Ny regel</button>
      </div>
      <QueryState isPending={mappings.isPending} error={mappings.error} />
      {mappings.data && (
        <TableCard label={skippedOnly ? 'Överhoppade' : 'Alla regler'}>
          <table>
            <thead>
              <tr><th>Prefix</th><th>Kroona-kategori</th><th className="num">Produkter</th><th>Ändrad</th><th><span className="sr-only">Åtgärder</span></th></tr>
            </thead>
            <tbody>
              {adding && <EditRow source={source} tree={tree} onDone={() => setAdding(false)} />}
              {rows.map((m) => <RuleRow key={m.id} source={source} tree={tree} mapping={m} />)}
              {rows.length === 0 && !adding && (
                <tr><td colSpan={5}><Empty>{search ? 'Inga regler matchar sökningen.' : skippedOnly ? 'Inga kategorier hoppas över.' : 'Källan har inga regler än.'}</Empty></td></tr>
              )}
            </tbody>
          </table>
        </TableCard>
      )}
    </>
  );
}

function RuleRow({ source, tree, mapping: m }: { source: string; tree: CategoryNode[]; mapping: Mapping }) {
  const [editing, setEditing] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const qc = useQueryClient();
  const remove = useMutation({
    mutationFn: () => api.deleteMapping(m.id),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['mappings', source] });
      qc.invalidateQueries({ queryKey: ['unmapped', source] });
      qc.invalidateQueries({ queryKey: ['sources'] });
    },
  });
  if (editing) return <EditRow source={source} tree={tree} mapping={m} onDone={() => setEditing(false)} />;
  return (
    <tr>
      <td className="strong">{m.prefix}</td>
      <td>{m.category ? m.category.path : <span className="badge">Hoppa över</span>}</td>
      <td className="num">{fmtNumber(m.products)}</td>
      <td className="muted small">{fmtDate(m.updated_at)}{m.updated_by ? ` · ${m.updated_by}` : ''}</td>
      <td className="actions-cell"><div className="actions end">
        {confirming ? (
          <>
            <span className="small">Ta bort regeln?</span>
            <button className="btn danger-btn small" onClick={() => remove.mutate()} disabled={remove.isPending}>Ta bort</button>
            <button className="btn small" onClick={() => setConfirming(false)}>Avbryt</button>
          </>
        ) : (
          <>
            <button className="btn small" onClick={() => setEditing(true)}>Ändra</button>
            <button className="btn small" onClick={() => setConfirming(true)}>Ta bort</button>
          </>
        )}
        {remove.error && <span className="danger" role="alert">{remove.error.message}</span>}
      </div></td>
    </tr>
  );
}

function EditRow({ source, tree, mapping, onDone }: { source: string; tree: CategoryNode[]; mapping?: Mapping; onDone: () => void }) {
  const [prefix, setPrefix] = useState(mapping?.prefix ?? '');
  const [category, setCategory] = useState(mapping ? (mapping.category?.slug ?? SKIP) : '');
  const save = useSaveMapping(source);
  const qc = useQueryClient();
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!category || !prefix.trim()) return;
    await save.mutateAsync({ prefix: prefix.trim(), category });
    // Ändrat prefix: den gamla regeln tas bort (prefixet är regelns nyckel).
    if (mapping && mapping.prefix !== prefix.trim()) {
      await api.deleteMapping(mapping.id);
      qc.invalidateQueries({ queryKey: ['mappings', source] });
    }
    onDone();
  };
  return (
    <tr className="editing">
      <td colSpan={5}>
        <form className="inline-form" onSubmit={submit}>
          <input aria-label="Prefix" placeholder="Butikens kategori, t.ex. Textil>Plädar" value={prefix} onChange={(e) => setPrefix(e.target.value)} autoFocus />
          <CategoryPicker tree={tree} value={category} onChange={setCategory} label="Kroona-kategori" />
          <button className="btn primary" disabled={!category || !prefix.trim() || save.isPending}>Spara</button>
          <button type="button" className="btn" onClick={onDone}>Avbryt</button>
          {save.error && <span className="danger" role="alert">{save.error.message}</span>}
        </form>
      </td>
    </tr>
  );
}
