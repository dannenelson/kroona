// Små delade delar för portalens sidor.
import { useState, type ReactNode } from 'react';
import { CONVERSION_STATUS, STATUS, fmtNumber } from './format';

export function StatusBadge({ status, phase }: { status: string; phase?: string }) {
  const label = status === 'running' && phase && phase !== 'done' ? `${STATUS.running}` : STATUS[status] ?? status;
  return <span className={`badge status-${status}`}>{label}</span>;
}

export function Empty({ children }: { children: ReactNode }) {
  return <p className="empty">{children}</p>;
}

export function TableCard({ children, label }: { children: ReactNode; label: string }) {
  return (
    <div className="table-card" role="region" aria-label={label} tabIndex={0}>
      {children}
    </div>
  );
}

export function QueryState({ isPending, error }: { isPending: boolean; error: Error | null }) {
  if (isPending) return <p className="muted">Laddar …</p>;
  if (error) return <p className="danger" role="alert">{error.message}</p>;
  return null;
}

/** Räknarkort (En inläsning, Köp och provision). value kan vara färdig text. */
export function Counter({ label, value, sub, danger }: { label: string; value: number | string; sub?: string; danger?: boolean }) {
  return (
    <div className="counter">
      <div className={danger ? 'counter-value danger' : 'counter-value'}>{typeof value === 'number' ? fmtNumber(value) : value}</div>
      <div className="counter-label">{label}</div>
      {sub && <div className="counter-sub">{sub}</div>}
    </div>
  );
}

/** Köpets status som text i ett neutralt märke (färg avgörs i designtråden). */
export function ConversionBadge({ status }: { status: string }) {
  return <span className="badge">{CONVERSION_STATUS[status] ?? status}</span>;
}

/** "Visa"-knapp som fäller ut rå JSON. */
export function RawJson({ value, label = 'Visa', id }: { value: unknown; label?: string; id: string }) {
  const [open, setOpen] = useState(false);
  return (
    <div className="raw">
      <button className="btn small" aria-expanded={open} aria-controls={id} onClick={() => setOpen((o) => !o)}>
        {open ? 'Dölj' : label}
      </button>
      {open && <pre id={id} className="code">{JSON.stringify(value, null, 2)}</pre>}
    </div>
  );
}
