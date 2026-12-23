// Rapporter (/rapporter?vy=hanterade|pausade, /rapporter/:type/:id). Brief 145.
// Rapporter från appen grupperade per mål. Kroona-admin avfärdar eller döljer
// en del av profilen (bio, profilbild, omslagsbild, visningsnamn) eller hela
// samlingen. Brief 149: Kroona-admin kan också pausa kontot (profilens, eller
// samlingens ägare) och häva pausen; fliken Pausade listar de pausade kontona.
// En pausad profil och dess samlingar döljs för andra och personen kan inte
// publicera. Ingen permanent avstängning (foretagsportal-ia.md).
import { useState, type ReactNode } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  api,
  type ProfilePart,
  type ReportDetail,
  type ReportedCollection,
  type ReportedProfile,
  type ReportGroup,
  type ReportReason,
  type ReportStatus,
  type ReportTargetType,
  type PauseSummary,
  type PausedAccount,
} from '../api';
import { fmtDateTime, fmtFullDateTime } from '../format';
import { Icon } from '../Icon';
import { Empty, QueryState, TableCard } from '../ui';

const REASONS: Record<ReportReason, string> = {
  inappropriate: 'Olämpligt innehåll',
  spam: 'Spam eller bedrägeri',
  impersonation: 'Utger sig för att vara någon annan',
  other: 'Annat',
};
const STATUS: Record<ReportStatus, string> = { open: 'Öppen', dismissed: 'Avfärdad', actioned: 'Åtgärdad' };
const TYPES: Record<ReportTargetType, string> = { profile: 'Profil', collection: 'Samling' };
const PARTS: { part: ProfilePart; title: string; label: string }[] = [
  { part: 'bio', title: 'Bio', label: 'bion' },
  { part: 'avatar', title: 'Profilbild', label: 'profilbilden' },
  { part: 'cover', title: 'Omslagsbild', label: 'omslagsbilden' },
  { part: 'name', title: 'Visningsnamn', label: 'visningsnamnet' },
];

function targetName(g: ReportGroup): ReactNode {
  const t = g.target;
  if (!t.exists) return <span className="muted">Finns inte längre</span>;
  if (g.target_type === 'profile') {
    return (
      <>
        <div className="cell-title">{t.name || 'Utan namn'}{t.paused && <span className="muted"> · pausad</span>}</div>
        {t.handle && <div className="muted small">@{t.handle}</div>}
      </>
    );
  }
  return (
    <>
      <div className="cell-title">{t.name}{t.hidden && <span className="muted"> · dold</span>}</div>
      <div className="muted small">
        {t.kind === 'wishlist' ? 'Önskelista' : 'Samling'} av {t.owner_name || 'okänd'}{t.owner_handle && ` (@${t.owner_handle})`}
        {t.owner_paused && ' · pausad'}
      </div>
    </>
  );
}

export function ReportsPage() {
  const [params, setParams] = useSearchParams();
  const navigate = useNavigate();
  const vy = params.get('vy');
  const view: 'open' | 'handled' | 'paused' = vy === 'hanterade' ? 'handled' : vy === 'pausade' ? 'paused' : 'open';
  const query = useQuery({
    queryKey: ['reports', view],
    queryFn: () => api.reports(view === 'handled' ? 'handled' : 'open'),
    enabled: view !== 'paused',
  });
  const link = (g: ReportGroup) => `/rapporter/${g.target_type}/${g.target_id}`;

  return (
    <div className="page">
      <header className="page-head">
        <h1 className="page-title">Rapporter</h1>
        <p className="lead">Profiler och samlingar som användare har rapporterat i appen, nyast först. Avfärda, dölj det som bryter mot riktlinjerna, eller pausa kontot.</p>
      </header>

      <div className="tabs" role="tablist" aria-label="Vy">
        <button role="tab" aria-selected={view === 'open'} className={view === 'open' ? 'tab active' : 'tab'} onClick={() => setParams({})}>
          Öppna
        </button>
        <button role="tab" aria-selected={view === 'handled'} className={view === 'handled' ? 'tab active' : 'tab'} onClick={() => setParams({ vy: 'hanterade' })}>
          Hanterade
        </button>
        <button role="tab" aria-selected={view === 'paused'} className={view === 'paused' ? 'tab active' : 'tab'} onClick={() => setParams({ vy: 'pausade' })}>
          Pausade
        </button>
      </div>

      {view === 'paused' ? <PausedAccounts /> : <>
      <QueryState isPending={query.isPending} error={query.error} />
      {query.data?.length === 0 && <Empty>{view === 'open' ? 'Inga öppna rapporter.' : 'Inga hanterade rapporter än.'}</Empty>}
      {!!query.data?.length && (
        <TableCard label="Rapporter">
          <table>
            <thead>
              <tr><th>Typ</th><th>Mål</th><th className="num">Rapporter</th><th>Orsaker</th><th>Senast</th>{view === 'handled' && <th>Status</th>}</tr>
            </thead>
            <tbody>
              {query.data.map((g) => (
                <tr key={`${g.target_type}-${g.target_id}`} className="clickable" onClick={() => navigate(link(g))}>
                  <td>{TYPES[g.target_type]}</td>
                  <td><Link to={link(g)} onClick={(e) => e.stopPropagation()}>{targetName(g)}</Link></td>
                  <td className="num">{g.count}</td>
                  <td>{g.reasons.map((r) => REASONS[r]).join(', ')}</td>
                  <td className="nowrap">{fmtDateTime(g.latest)}</td>
                  {view === 'handled' && <td>{STATUS[g.status]}</td>}
                </tr>
              ))}
            </tbody>
          </table>
        </TableCard>
      )}
      </>}
    </div>
  );
}

/** Fliken Pausade (brief 149): de pausade kontona, med Häv pausen. */
function PausedAccounts() {
  const qc = useQueryClient();
  const query = useQuery({ queryKey: ['pausedAccounts'], queryFn: api.pausedAccounts });
  const [confirming, setConfirming] = useState<PausedAccount | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const resume = useMutation({
    mutationFn: (a: PausedAccount) => api.resumeAccount(a.user_id),
    onSuccess: () => {
      setConfirming(null);
      setMessage('Pausen är hävd. Personen har fått en notis.');
      qc.invalidateQueries({ queryKey: ['pausedAccounts'] });
      qc.invalidateQueries({ queryKey: ['report'] });
      qc.invalidateQueries({ queryKey: ['reports'] });
    },
  });

  return (
    <>
      {confirming && (
        <div className="confirm-row" role="alertdialog" aria-label="Bekräfta">
          <span>{`Häv pausen för ${confirming.name || 'kontot'}? ${RESUME_CONFIRM}`}</span>
          <div className="actions">
            <button className="btn primary small" disabled={resume.isPending} onClick={() => resume.mutate(confirming)}>
              {resume.isPending ? 'Sparar …' : 'Ja'}
            </button>
            <button className="btn small" onClick={() => setConfirming(null)}>Avbryt</button>
          </div>
        </div>
      )}
      {message && <p className="result" role="status"><Icon name="check" /> {message}</p>}
      {resume.error && <p className="danger" role="alert">{resume.error.message}</p>}
      <QueryState isPending={query.isPending} error={query.error} />
      {query.data?.length === 0 && <Empty>Inga pausade konton.</Empty>}
      {!!query.data?.length && (
        <TableCard label="Pausade konton">
          <table>
            <thead>
              <tr><th>Namn</th><th>Pausat sedan</th><th>Av</th><th>Anteckning</th><th /></tr>
            </thead>
            <tbody>
              {query.data.map((a) => (
                <tr key={a.user_id}>
                  <td>
                    <Link to={`/rapporter/profile/${a.user_id}`}>
                      <div className="cell-title">{a.name || 'Utan namn'}</div>
                      {a.handle && <div className="muted small">@{a.handle}</div>}
                    </Link>
                  </td>
                  <td className="nowrap">{fmtFullDateTime(a.since)}</td>
                  <td>{pausedBy(a)}</td>
                  <td>{a.note ? <span className="pre">{a.note}</span> : <span className="muted">–</span>}</td>
                  <td className="num">
                    <button className="btn small" disabled={resume.isPending} onClick={() => { setMessage(null); setConfirming(a); }}>
                      Häv pausen
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </TableCard>
      )}
    </>
  );
}

/** Vem som pausade: namnet och @användarnamnet, eller "okänd" (borttaget konto). */
function pausedBy(p: PauseSummary): ReactNode {
  if (!p.by_name && !p.by_handle) return <span className="muted">Okänd</span>;
  return `${p.by_name || 'Utan namn'}${p.by_handle ? ` (@${p.by_handle})` : ''}`;
}

const PAUSE_CONFIRM =
  'Pausa kontot? Profilen och samlingarna döljs för andra och personen kan inte publicera. Personen får en notis. Dölj olämpliga bilder för sig.';
const RESUME_CONFIRM = 'Profilen och samlingarna syns igen och personen kan publicera. Personen får en notis.';
const NOTE_MAX = 500;

type Action =
  | { kind: 'dismiss' }
  | { kind: 'hidePart'; part: ProfilePart; label: string }
  | { kind: 'showPart'; part: ProfilePart; label: string }
  | { kind: 'hideCollection' }
  | { kind: 'showCollection' }
  | { kind: 'pause'; user: string }
  | { kind: 'resume'; user: string };

export function ReportPage() {
  const { type = 'profile', id = '' } = useParams();
  const targetType: ReportTargetType = type === 'collection' ? 'collection' : 'profile';
  const qc = useQueryClient();
  const query = useQuery({ queryKey: ['report', targetType, id], queryFn: () => api.report(targetType, id) });
  const [confirming, setConfirming] = useState<Action | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [note, setNote] = useState('');
  const run = useMutation({
    mutationFn: async (a: Action) => {
      if (a.kind === 'pause') return { ...a, result: await api.pauseAccount(a.user, note, { type: targetType, id }) };
      if (a.kind === 'resume') return { ...a, result: await api.resumeAccount(a.user) };
      if (a.kind === 'dismiss') await api.dismissReports(targetType, id);
      else if (a.kind === 'hidePart') await api.hideProfilePart(id, a.part);
      else if (a.kind === 'showPart') await api.showProfilePart(id, a.part);
      else if (a.kind === 'hideCollection') await api.hideCollection(id);
      else await api.showCollection(id);
      return { ...a, result: null };
    },
    onSuccess: (a) => {
      setConfirming(null);
      setNote('');
      setMessage(
        a.kind === 'pause'
          ? a.result === 'already'
            ? 'Kontot var redan pausat. De öppna rapporterna är åtgärdade.'
            : 'Kontot är pausat. Personen har fått en notis.'
          : a.kind === 'resume'
            ? a.result === 'not_paused'
              ? 'Kontot var inte pausat.'
              : 'Pausen är hävd. Personen har fått en notis.'
            : a.kind === 'dismiss'
          ? 'Rapporterna är avfärdade.'
          : a.kind === 'hidePart'
            ? `${a.label.charAt(0).toUpperCase()}${a.label.slice(1)} är dold. Ägaren har fått en notis.`
            : a.kind === 'showPart'
              ? `${a.label.charAt(0).toUpperCase()}${a.label.slice(1)} syns igen.`
              : a.kind === 'hideCollection'
              ? 'Samlingen är dold. Ägaren har fått en notis.'
              : 'Samlingen syns igen.',
      );
      qc.invalidateQueries({ queryKey: ['report'] });
      qc.invalidateQueries({ queryKey: ['reports'] });
      qc.invalidateQueries({ queryKey: ['pausedAccounts'] });
    },
  });

  const d = query.data;
  if (query.isPending || query.error) return <div className="page"><QueryState isPending={query.isPending} error={query.error} /></div>;
  if (!d) return <div className="page"><p className="muted">Rapporten finns inte. <Link to="/rapporter">Till Rapporter</Link></p></div>;

  const open = d.reports.some((r) => r.status === 'open');
  const profile = d.target_type === 'profile' ? (d.content as ReportedProfile | null) : null;
  const collection = d.target_type === 'collection' ? (d.content as ReportedCollection | null) : null;
  const title = profile ? profile.name || 'Utan namn' : collection ? collection.name : 'Finns inte längre';
  // Kontot som kan pausas (brief 149): profilen, eller samlingens ägare. Inte en admin.
  const account = profile
    ? { id: profile.id, isAdmin: !!profile.is_admin, pause: profile.pause ?? null }
    : collection?.owner_id
      ? { id: collection.owner_id, isAdmin: !!collection.owner_is_admin, pause: collection.owner_pause ?? null }
      : null;
  const ask = (a: Action) => {
    setMessage(null);
    setNote('');
    setConfirming(a);
  };

  const confirmText = (a: Action) =>
    a.kind === 'dismiss'
      ? 'Avfärda målets öppna rapporter? Innehållet ändras inte.'
      : a.kind === 'hidePart'
        ? `Dölj ${a.label}? Andra ser den inte längre, ägaren ser den med raden "Dold av Kroona" och får en notis.`
        : a.kind === 'showPart'
          ? `Visa ${a.label} igen för alla som får se profilen? Ägaren får ingen notis.`
          : a.kind === 'hideCollection'
          ? 'Dölj hela samlingen? Den syns bara för ägaren tills du visar den igen. Ägaren får en notis.'
          : a.kind === 'showCollection'
            ? 'Visa samlingen igen för alla som får se den?'
            : a.kind === 'pause'
              ? PAUSE_CONFIRM
              : `Häv pausen? ${RESUME_CONFIRM}`;

  return (
    <div className="page">
      <nav className="crumbs" aria-label="Brödsmulor">
        <Link to="/rapporter"><Icon name="chevron-left" /> Rapporter</Link>
      </nav>
      <header className="page-head row">
        <div>
          <h1 className="page-title">{title}</h1>
          <p className="lead">
            {TYPES[d.target_type]}
            {profile?.handle && ` · @${profile.handle}`}
            {collection && ` · ${collection.kind === 'wishlist' ? 'önskelista' : 'samling'} av ${collection.owner_name || 'okänd'}${collection.owner_handle ? ` (@${collection.owner_handle})` : ''}`}
            {` · ${d.reports.length} ${d.reports.length === 1 ? 'rapport' : 'rapporter'}`}
          </p>
        </div>
        <div className="actions">
          {open && (
            <button className="btn" disabled={run.isPending} onClick={() => { setMessage(null); setConfirming({ kind: 'dismiss' }); }}>
              Avfärda
            </button>
          )}
          {collection && !collection.hidden_at && (
            <button className="btn primary" disabled={run.isPending} onClick={() => { setMessage(null); setConfirming({ kind: 'hideCollection' }); }}>
              Dölj samlingen
            </button>
          )}
          {collection?.hidden_at && (
            <button className="btn" disabled={run.isPending} onClick={() => { setMessage(null); setConfirming({ kind: 'showCollection' }); }}>
              Visa igen
            </button>
          )}
          {account && !account.isAdmin && !account.pause && (
            <button className="btn" disabled={run.isPending} onClick={() => ask({ kind: 'pause', user: account.id })}>
              Pausa kontot
            </button>
          )}
          {account?.pause && (
            <button className="btn" disabled={run.isPending} onClick={() => ask({ kind: 'resume', user: account.id })}>
              Häv pausen
            </button>
          )}
        </div>
      </header>

      {account?.pause && (
        <p className="note" role="status">
          {`${collection ? 'Ägarens konto' : 'Kontot'} är pausat sedan ${fmtFullDateTime(account.pause.since)} av `}
          {pausedBy(account.pause)}
          {account.pause.note && <>. Anteckning: <span className="pre">{account.pause.note}</span></>}
        </p>
      )}

      {confirming && (
        <div className={confirming.kind === 'pause' ? 'confirm-row stacked' : 'confirm-row'} role="alertdialog" aria-label="Bekräfta">
          <span>{confirmText(confirming)}</span>
          {confirming.kind === 'pause' && (
            <label className="field">
              Anteckning (valfri, syns bara i portalen)
              <textarea value={note} maxLength={NOTE_MAX} onChange={(e) => setNote(e.target.value)} placeholder="Varför kontot pausas" />
            </label>
          )}
          <div className="actions">
            <button className="btn primary small" disabled={run.isPending} onClick={() => run.mutate(confirming)}>
              {run.isPending ? 'Sparar …' : 'Ja'}
            </button>
            <button className="btn small" onClick={() => setConfirming(null)}>Avbryt</button>
          </div>
        </div>
      )}
      {message && <p className="result" role="status"><Icon name="check" /> {message}</p>}
      {run.error && <p className="danger" role="alert">{run.error.message}</p>}

      {profile && (
        <ProfileContent
          profile={profile}
          busy={run.isPending}
          onHide={(part, label) => { setMessage(null); setConfirming({ kind: 'hidePart', part, label }); }}
          onShow={(part, label) => { setMessage(null); setConfirming({ kind: 'showPart', part, label }); }}
        />
      )}
      {collection && <CollectionContent collection={collection} />}
      {!d.content && <Empty>Innehållet finns inte längre (kontot eller samlingen är borttagen).</Empty>}

      <ReportList reports={d.reports} />
    </div>
  );
}

function ProfileContent({
  profile,
  busy,
  onHide,
  onShow,
}: {
  profile: ReportedProfile;
  busy: boolean;
  onHide: (part: ProfilePart, label: string) => void;
  onShow: (part: ProfilePart, label: string) => void;
}) {
  // En dold bild ligger i den privata bucketen (brief 145b): visas via en signerad adress.
  const avatar = useImageUrl(profile.avatar_url, profile.hidden?.avatar ? profile.hidden_paths?.avatar : null);
  const cover = useImageUrl(profile.cover_url, profile.hidden?.cover ? profile.hidden_paths?.cover : null);
  const value: Record<ProfilePart, ReactNode> = {
    name: profile.name || <span className="muted">Utan namn</span>,
    bio: profile.bio ? <span className="pre">{profile.bio}</span> : <span className="muted">Ingen bio</span>,
    avatar: avatar ? <img className="report-avatar" src={avatar} alt="Profilbild" /> : <span className="muted">Ingen profilbild</span>,
    cover: cover ? <img className="report-cover" src={cover} alt="Omslagsbild" /> : <span className="muted">Ingen omslagsbild</span>,
  };
  const exists: Record<ProfilePart, boolean> = {
    name: !!profile.name,
    bio: !!profile.bio,
    avatar: !!profile.avatar_url,
    cover: !!profile.cover_url,
  };
  const social = Object.entries(profile.social ?? {});
  return (
    <Block title="Innehållet">
      <TableCard label="Profilens delar">
        <table>
          <thead><tr><th>Del</th><th>Innehåll</th><th>Läge</th><th /></tr></thead>
          <tbody>
            {PARTS.map(({ part, title, label }) => {
              const hiddenAt = profile.hidden?.[part];
              return (
                <tr key={part}>
                  <td className="nowrap">{title}</td>
                  <td>{value[part]}</td>
                  <td className="nowrap">{hiddenAt ? `Dold ${fmtFullDateTime(hiddenAt)}` : 'Synlig'}</td>
                  <td className="num">
                    {!hiddenAt && exists[part] && (
                      <button className="btn small" disabled={busy} onClick={() => onHide(part, label)}>Dölj</button>
                    )}
                    {hiddenAt && (
                      <button className="btn small" disabled={busy} onClick={() => onShow(part, label)}>Visa igen</button>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </TableCard>
      <dl className="facts top-gap">
        <Fact label="Profilen">{profile.is_public ? 'Publik' : 'Privat'}</Fact>
        <Fact label="Kanaler" wide>
          {social.length ? social.map(([service, user]) => `${service}: @${user}`).join(' · ') : <span className="muted">Inga</span>}
        </Fact>
      </dl>
      <p className="note">Dolt innehåll visas för ägaren med raden "Dold av Kroona". Ändrar ägaren delen blir den synlig igen och går att rapportera på nytt.</p>
    </Block>
  );
}

/** Bildens adress: den signerade adressen till en dold bild, annars den vanliga. */
function useImageUrl(url: string | null, hiddenPath: string | null | undefined): string | null {
  const signed = useQuery({
    queryKey: ['hiddenImage', hiddenPath],
    queryFn: () => api.hiddenImageUrl(hiddenPath!),
    enabled: !!hiddenPath,
    staleTime: 5 * 60_000,
  });
  return hiddenPath ? (signed.data ?? null) : url;
}

function CollectionContent({ collection }: { collection: ReportedCollection }) {
  return (
    <Block title="Innehållet">
      <dl className="facts">
        <Fact label="Namn">{collection.name}</Fact>
        <Fact label="Synlighet">{collection.visibility === 'public' ? 'Publik' : 'Privat'}</Fact>
        <Fact label="Läge">{collection.hidden_at ? `Dold ${fmtFullDateTime(collection.hidden_at)}` : 'Synlig'}</Fact>
        <Fact label="Beskrivning" wide>{collection.description || <span className="muted">Ingen beskrivning</span>}</Fact>
        {collection.cover_url && <Fact label="Omslag" wide><img className="report-cover" src={collection.cover_url} alt="Omslag" /></Fact>}
      </dl>
      {collection.products.length === 0 ? <Empty>Inga produkter.</Empty> : (
        <ul className="product-grid top-gap">
          {collection.products.map((p, i) => (
            <li key={`${p.name}-${i}`} className="product">
              <div className="product-img">{p.thumb_url ? <img src={p.thumb_url} alt="" loading="lazy" /> : null}</div>
              <div className="product-brand">{p.brand}</div>
              <div className="product-name">{p.name}</div>
            </li>
          ))}
        </ul>
      )}
    </Block>
  );
}

function ReportList({ reports }: { reports: ReportDetail['reports'] }) {
  return (
    <Block title="Rapporterna">
      {reports.length === 0 ? <Empty>Inga rapporter.</Empty> : (
        <TableCard label="Rapporterna">
          <table>
            <thead><tr><th>Tid</th><th>Orsak</th><th>Text</th><th>Från</th><th>Status</th></tr></thead>
            <tbody>
              {reports.map((r) => (
                <tr key={r.id}>
                  <td className="nowrap">{fmtFullDateTime(r.created_at)}</td>
                  <td>{REASONS[r.reason]}</td>
                  <td>{r.details ? <span className="pre">{r.details}</span> : <span className="muted">–</span>}</td>
                  <td>{r.reporter_handle ? `@${r.reporter_handle}` : <span className="muted">Borttaget konto</span>}</td>
                  <td className="nowrap">{STATUS[r.status]}{r.handled_at && <div className="muted small">{fmtDateTime(r.handled_at)}</div>}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </TableCard>
      )}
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
