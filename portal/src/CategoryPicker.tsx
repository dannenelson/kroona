// Sökbar väljare för Kroonas kategoriträd (combobox + listbox). Bara blad kan
// väljas; föräldrar visas som rubriker. "Hoppa över" ligger först.
import { useId, useMemo, useRef, useState, type KeyboardEvent } from 'react';
import type { CategoryNode } from './api';

export const SKIP = '__skip__';

type Option = { value: string; label: string; path: string; depth: number; selectable: boolean };

export function CategoryPicker({
  tree,
  value,
  onChange,
  label,
}: {
  tree: CategoryNode[];
  /** Bladets slug, SKIP eller tomt. */
  value: string;
  onChange: (v: string) => void;
  label: string;
}) {
  const [query, setQuery] = useState('');
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const listId = useId();
  const inputRef = useRef<HTMLInputElement>(null);

  const options = useMemo<Option[]>(() => {
    const q = query.trim().toLowerCase();
    const all: Option[] = [
      { value: SKIP, label: 'Hoppa över', path: 'Hoppa över', depth: 0, selectable: true },
      ...tree.map((c) => ({ value: c.slug, label: c.name, path: c.path, depth: c.depth, selectable: c.is_leaf })),
    ];
    if (!q) return all;
    const hits = all.filter((o) => o.selectable && o.path.toLowerCase().includes(q));
    return hits.map((o) => ({ ...o, depth: 0, label: o.path }));
  }, [tree, query]);
  const selectable = options.filter((o) => o.selectable);

  const current = value === SKIP ? 'Hoppa över' : tree.find((c) => c.slug === value)?.path ?? '';

  const choose = (o: Option) => {
    onChange(o.value);
    setQuery('');
    setOpen(false);
  };

  const onKey = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setOpen(true);
      setActive((a) => Math.min(a + 1, selectable.length - 1));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActive((a) => Math.max(a - 1, 0));
    } else if (e.key === 'Enter' && open && selectable[active]) {
      e.preventDefault();
      choose(selectable[active]);
    } else if (e.key === 'Escape') {
      setOpen(false);
      setQuery('');
    }
  };

  const activeOption = open ? selectable[active] : undefined;
  return (
    <div className="picker">
      <input
        ref={inputRef}
        role="combobox"
        aria-label={label}
        aria-expanded={open}
        aria-controls={listId}
        aria-autocomplete="list"
        aria-activedescendant={activeOption ? `${listId}-${activeOption.value}` : undefined}
        placeholder={current || 'Välj kategori'}
        value={open ? query : current}
        onChange={(e) => {
          setQuery(e.target.value);
          setOpen(true);
          setActive(0);
        }}
        onFocus={() => setOpen(true)}
        onBlur={() => setTimeout(() => setOpen(false), 120)}
        onKeyDown={onKey}
      />
      {open && (
        <ul id={listId} role="listbox" className="picker-list" aria-label={label}>
          {options.length === 0 && <li className="picker-empty">Ingen kategori matchar</li>}
          {options.map((o) =>
            o.selectable ? (
              <li
                key={o.value}
                id={`${listId}-${o.value}`}
                role="option"
                aria-selected={o.value === value}
                className={`picker-option${activeOption?.value === o.value ? ' active' : ''}${o.value === SKIP ? ' skip' : ''}`}
                style={{ paddingInlineStart: `calc(var(--space-md) + ${o.depth} * var(--space-lg))` }}
                onMouseDown={(e) => {
                  e.preventDefault();
                  choose(o);
                }}
              >
                {o.label}
              </li>
            ) : (
              <li
                key={o.value}
                role="presentation"
                className="picker-group"
                style={{ paddingInlineStart: `calc(var(--space-md) + ${o.depth} * var(--space-lg))` }}
              >
                {o.label}
              </li>
            ),
          )}
        </ul>
      )}
    </div>
  );
}
