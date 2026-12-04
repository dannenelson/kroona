// Små delade delar för portalens sidor.
import type { ReactNode } from 'react';
import { STATUS } from './format';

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
