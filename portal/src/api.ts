// Admin-funktionerna i databasen (brief 102). Inga direkta tabelläsningar.
import { supabase } from './supabase';

export type LastRun = {
  id: string;
  started_at: string;
  finished_at: string | null;
  updated_at: string;
  status: 'running' | 'succeeded' | 'failed';
  phase: string;
  cursor: number;
  errors: number;
};

export type Source = {
  id: string;
  slug: string;
  name: string;
  hidden: boolean;
  type: string;
  format: string;
  is_active: boolean;
  reads_from: 'network' | 'storage';
  products: number;
  unmapped: number;
  last_run: LastRun | null;
};

export type Run = {
  id: string;
  source: string;
  source_name: string;
  format: string;
  hidden: boolean;
  started_at: string;
  finished_at: string | null;
  updated_at: string;
  status: 'running' | 'succeeded' | 'failed';
  phase: string;
  cursor: number;
  rows_total: number;
  new_products: number;
  new_offers: number;
  updated_offers: number;
  seen_offers: number;
  expired_offers: number;
  changed_values: number;
  skipped: number;
  errors: number;
  would_queue: number;
  images_downloaded: number;
  has_events?: boolean;
  events?: { new_product: number; changed: number; expired: number; offer_changed: number; offer_changed_offers: number };
};

export type NewProduct = {
  product_id: string;
  slug: string;
  name: string;
  brand: string;
  category: string | null;
  status: string;
  price_minor: number | null;
  thumb_url: string | null;
};
export type ChangedValue = {
  product_id: string;
  slug: string;
  name: string;
  field: string;
  old_value: unknown;
  new_value: unknown;
  source: string | null;
};
export type OfferChange = {
  product_id: string;
  slug: string;
  name: string;
  seller_item_id: string;
  field: string;
  old_value: unknown;
  new_value: unknown;
};
export type ExpiredOffer = { product_id: string; slug: string; name: string; seller_item_id: string; saved_by: number };

export type ErrorGroup = {
  reason: string;
  field: string;
  count: number;
  rows: { seller_item_id: string | null; field: string; value: string | null; name: string | null }[];
};

export type Unmapped = { path: string; rows: number; examples: string[]; mapped: boolean };

export type Mapping = {
  id: string;
  prefix: string;
  category: { slug: string; name: string; path: string } | null;
  products: number;
  updated_at: string;
  updated_by: string | null;
};

export type CategoryNode = { slug: string; name: string; path: string; is_leaf: boolean; depth: number };

async function rpc<T>(fn: string, args?: Record<string, unknown>): Promise<T> {
  const { data, error } = await supabase.rpc(fn, args);
  if (error) throw new Error(error.message);
  return data as T;
}

export const api = {
  whoami: () => rpc<{ is_admin: boolean }>('admin_whoami'),
  sources: () => rpc<Source[]>('admin_sources'),
  runs: (source: string | null, limit = 50) => rpc<Run[]>('admin_runs', { p_source: source, p_limit: limit }),
  run: (id: string) => rpc<Run | null>('admin_run', { p_run: id }),
  newProducts: (id: string) => rpc<NewProduct[]>('admin_run_events', { p_run: id, p_kind: 'new_product' }),
  changed: (id: string) => rpc<ChangedValue[]>('admin_run_events', { p_run: id, p_kind: 'changed' }),
  offerChanges: (id: string) => rpc<OfferChange[]>('admin_run_events', { p_run: id, p_kind: 'offer_changed' }),
  expired: (id: string) => rpc<ExpiredOffer[]>('admin_run_events', { p_run: id, p_kind: 'expired' }),
  errors: (id: string) => rpc<ErrorGroup[]>('admin_run_errors', { p_run: id }),
  unmapped: (source: string) => rpc<Unmapped[]>('admin_unmapped', { p_source: source }),
  mappings: (source: string) => rpc<Mapping[]>('admin_mappings', { p_source: source }),
  categoryTree: () => rpc<CategoryNode[]>('admin_category_tree'),
  setMapping: (source: string, prefix: string, category: string | null) =>
    rpc<string>('admin_mapping_set', { p_source: source, p_prefix: prefix, p_category: category }),
  deleteMapping: (id: string) => rpc<null>('admin_mapping_delete', { p_id: id }),
};

/** Ett steg i inläsningen (samma stegloop som scripts/feed-import.ts). */
export async function importStep(source: string, runId?: string) {
  const { data, error } = await supabase.functions.invoke('import-feed', { body: { source, run_id: runId } });
  if (error) {
    let message = error.message;
    const ctx = (error as { context?: Response }).context;
    if (ctx && typeof ctx.json === 'function') {
      const body = await ctx.json().catch(() => null);
      if (body?.error) message = body.error;
    }
    throw new Error(message);
  }
  return data as { run_id: string; phase: string; cursor: number; done: boolean };
}
