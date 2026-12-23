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

// --- Köp och provision (brief 106) ------------------------------------------
export type ConversionStatus = 'pending' | 'confirmed' | 'cancelled' | 'paid';
export type Channel = 'direct' | 'network';
export type Filters = { days: number; organization: string | null; channel: Channel | null };

export type Summary = {
  days: number;
  clicks: number;
  with_click: number;
  without_click: number;
  conversion_rate: number | null;
  value: { currency: string; minor: number }[];
  commission: { status: ConversionStatus; currency: string; count: number; minor: number }[];
  currencies: string[];
};

export type ConversionRow = {
  id: string;
  purchased_at: string;
  order_id: string;
  seller_name: string;
  seller_organization_id: string;
  channel: Channel;
  has_click: boolean;
  match_status: string | null;
  value_minor: number;
  returned_minor: number;
  commission_minor: number;
  currency: string;
  status: ConversionStatus;
};

export type Conversion = {
  id: string;
  order_id: string;
  click_id: string | null;
  seller_organization_id: string;
  seller_name: string;
  is_test: boolean;
  value_minor: number;
  shipping_minor: number;
  returned_minor: number;
  currency: string;
  commission_rate: number | null;
  commission_minor: number;
  status: ConversionStatus;
  return_period_ends_at: string | null;
  channel: Channel;
  match_status: string | null;
  purchased_at: string;
  created_at: string;
  logged_in: boolean;
  history: { from: ConversionStatus | null; to: ConversionStatus; reason: string; actor: string; at: string }[];
  returns: { return_id: string; amount_minor: number; at: string }[];
  click: {
    click_id: string; origin: string; channel: string; target_url: string; created_at: string; valid_until: string;
    product_name: string | null; product_slug: string | null; logged_in: boolean;
  } | null;
  network: {
    network: string; transaction_id: string; advertiser_id: string | null; click_ref: string | null; status: string | null;
    paid_to_publisher: boolean | null; transaction_date: string | null; validation_date: string | null;
    amended: boolean | null; format_error: string | null; last_synced_at: string; raw: unknown;
  } | null;
};

export type Rejection = {
  id: string;
  created_at: string;
  organization_id: string | null;
  organization_name: string | null;
  endpoint: 'conversion' | 'return';
  reason: string;
  payload: unknown;
};

export type ClickRow = {
  click_id: string;
  created_at: string;
  seller_name: string;
  product_name: string | null;
  product_slug: string | null;
  channel: string;
  origin: string;
  logged_in: boolean;
  converted: boolean;
};

export type SyncRun = {
  id: string;
  network: string;
  started_at: string;
  finished_at: string | null;
  fetched_count: number;
  new_count: number;
  changed_count: number;
  unchanged_count: number;
  unknown_advertiser_count: number;
  failed_count: number;
  error: string | null;
  errors: { transaction_id: string; error: string }[];
};

export type NetworkTransaction = {
  id: string;
  network: string;
  transaction_id: string;
  advertiser_id: string | null;
  seller_name: string | null;
  network_status: string | null;
  paid_to_publisher: boolean | null;
  sale_amount_minor: number | null;
  commission_minor: number | null;
  currency: string | null;
  click_ref: string | null;
  transaction_date: string | null;
  last_synced_at: string;
  format_error: string | null;
  conversion_id: string | null;
  conversion_order_id: string | null;
  conversion_status: ConversionStatus | null;
  problem: 'format' | 'unknown_advertiser' | 'invalid_amount' | 'paid_conflict' | null;
  raw: unknown;
};

export type FilterOrganization = { id: string; slug: string; name: string; channel: string; is_test: boolean };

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

  summary: (f: Filters) =>
    rpc<Summary>('admin_conversion_summary', { p_days: f.days, p_organization: f.organization, p_channel: f.channel }),
  conversions: (f: Filters, status: ConversionStatus | null, limit: number, offset: number) =>
    rpc<{ total: number; rows: ConversionRow[] }>('admin_conversions_list', {
      p_days: f.days, p_organization: f.organization, p_channel: f.channel, p_status: status, p_click: null, p_limit: limit, p_offset: offset,
    }),
  conversion: (id: string) => rpc<Conversion | null>('admin_conversion', { p_id: id }),
  rejections: (organization: string | null) => rpc<Rejection[]>('admin_rejections', { p_limit: 200, p_organization: organization }),
  clicks: (f: Filters) =>
    rpc<ClickRow[]>('admin_clicks', { p_days: f.days, p_organization: f.organization, p_channel: f.channel, p_limit: 200 }),
  syncRuns: (limit = 20) => rpc<SyncRun[]>('admin_network_sync_runs', { p_limit: limit }),
  networkTransactions: (problemsOnly: boolean) =>
    rpc<NetworkTransaction[]>('admin_network_transactions', { p_limit: 200, p_problems_only: problemsOnly }),
  filterOrganizations: () => rpc<FilterOrganization[]>('admin_conversion_organizations'),
  markPaid: (ids: string[]) => rpc<number>('admin_conversions_mark_paid', { p_ids: ids }),
  confirmDue: () => rpc<number>('admin_conversions_confirm_due'),
  endReturnPeriod: (id: string) => rpc<string>('admin_conversion_end_return_period', { p_id: id }),
  syncNow: () => rpc<number>('admin_network_sync_now'),

  // Rapporter (brief 145).
  reports: (status: 'open' | 'handled') => rpc<ReportGroup[]>('admin_reports', { p_status: status }),
  report: (type: ReportTargetType, id: string) => rpc<ReportDetail>('admin_report', { p_type: type, p_target: id }),
  dismissReports: (type: ReportTargetType, id: string) => rpc<null>('admin_dismiss_reports', { p_type: type, p_target: id }),
  /** Namn och bio döljs i databasen; bilderna via moderate-image, som också flyttar filen (brief 145b). */
  hideProfilePart: (user: string, part: ProfilePart) =>
    part === 'avatar' || part === 'cover'
      ? moderateImage('hide', user, part)
      : rpc<string | null>('admin_hide_profile_part', { p_user: user, p_part: part }),
  showProfilePart: (user: string, part: ProfilePart) =>
    part === 'avatar' || part === 'cover'
      ? moderateImage('show', user, part)
      : rpc<string>('admin_show_profile_part', { p_user: user, p_part: part }),
  /** Signerad adress till en dold bild i bucketen moderation (giltig i 10 minuter). */
  hiddenImageUrl: async (path: string) => {
    const { data, error } = await supabase.storage.from('moderation').createSignedUrl(path, 600);
    if (error) throw new Error(error.message);
    return data.signedUrl;
  },
  hideCollection: (id: string) => rpc<null>('admin_hide_collection', { p_collection: id }),
  showCollection: (id: string) => rpc<null>('admin_show_collection', { p_collection: id }),

  // Pausa ett konto (brief 149). Från en rapport blir rapportens öppna rapporter åtgärdade.
  pauseAccount: (user: string, note: string, report?: { type: ReportTargetType; id: string }) =>
    rpc<'ok' | 'already'>('admin_pause_account', {
      p_user: user,
      p_note: note.trim() || null,
      p_report_type: report?.type ?? null,
      p_report_target: report?.id ?? null,
    }),
  resumeAccount: (user: string) => rpc<'ok' | 'not_paused'>('admin_resume_account', { p_user: user }),
  pausedAccounts: () => rpc<PausedAccount[]>('admin_paused_accounts'),
};

// --- Rapporter (brief 145) ----------------------------------------------------

export type ReportTargetType = 'profile' | 'collection';
export type ReportReason = 'inappropriate' | 'spam' | 'impersonation' | 'other';
export type ReportStatus = 'open' | 'dismissed' | 'actioned';
export type ProfilePart = 'name' | 'bio' | 'avatar' | 'cover';

export type ReportGroup = {
  target_type: ReportTargetType;
  target_id: string;
  target: {
    exists: boolean;
    name?: string;
    handle?: string | null;
    owner_name?: string | null;
    owner_handle?: string | null;
    kind?: 'collection' | 'wishlist';
    hidden?: boolean;
    /** Brief 149: profilen, eller samlingens ägare, är pausad. */
    paused?: boolean;
    owner_paused?: boolean;
  };
  count: number;
  reasons: ReportReason[];
  latest: string;
  status: ReportStatus;
};

export type ReportedProfile = {
  id: string;
  name: string;
  handle: string | null;
  bio: string | null;
  avatar_url: string | null;
  cover_url: string | null;
  social: Record<string, string> | null;
  is_public: boolean;
  hidden: Record<ProfilePart, string | null>;
  /** Sökvägen i bucketen moderation till en dold bild (brief 145b). */
  hidden_paths?: { avatar: string | null; cover: string | null };
  /** Brief 149: en admin kan inte pausas; den aktiva pausen, annars null. */
  is_admin?: boolean;
  pause?: PauseSummary | null;
};

export type ReportedCollection = {
  id: string;
  name: string;
  description: string | null;
  cover_url: string | null;
  kind: 'collection' | 'wishlist';
  visibility: 'private' | 'public';
  owner_name: string | null;
  owner_handle: string | null;
  /** Brief 149: ägaren, för Pausa kontot. */
  owner_id?: string | null;
  owner_is_admin?: boolean;
  owner_pause?: PauseSummary | null;
  hidden_at: string | null;
  products: { name: string; brand: string; thumb_url: string | null }[];
};

/** Den aktiva pausen (brief 149). */
export type PauseSummary = {
  since: string;
  note: string | null;
  by_name: string | null;
  by_handle: string | null;
};

/** Ett pausat konto i fliken Pausade (brief 149). */
export type PausedAccount = PauseSummary & {
  user_id: string;
  name: string | null;
  handle: string | null;
};

export type ReportDetail = {
  target_type: ReportTargetType;
  target_id: string;
  content: ReportedProfile | ReportedCollection | null;
  reports: {
    id: string;
    reason: ReportReason;
    details: string | null;
    created_at: string;
    status: ReportStatus;
    handled_at: string | null;
    reporter_handle: string | null;
  }[];
};

/** Dölj eller Visa igen för en bild: Edge Function moderate-image flyttar filen (brief 145b). */
async function moderateImage(action: 'hide' | 'show', user: string, part: 'avatar' | 'cover') {
  const { data, error } = await supabase.functions.invoke('moderate-image', { body: { action, user, part } });
  if (error) {
    let message = error.message;
    const ctx = (error as { context?: Response }).context;
    if (ctx && typeof ctx.json === 'function') {
      const body = await ctx.json().catch(() => null);
      if (body?.error) message = body.error;
    }
    throw new Error(message);
  }
  return data as { ok: boolean; path: string | null };
}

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
