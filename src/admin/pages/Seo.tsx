import { useState } from 'react';
import { Link } from 'react-router';
import { LANGS, type Lang } from '../../../shared/types';
import { useAuth } from '../auth';
import { useLoad } from '../hooks';
import { Icon } from '../icons';
import { cx, LoadError, PageHeader, Panel, Skeleton, StatusBadge } from '../ui';

type SeoLang = { title: string; description: string; fallbackTitle: string; fallbackDescription: string };
interface SeoRow {
  kind: 'page' | 'product' | 'news';
  id: number;
  label: string;
  path: string;
  status: string;
  noindex: boolean;
  langs: Record<Lang, SeoLang>;
}
interface SeoData {
  indexing: boolean;
  defaults: Record<Lang, { title: string; description: string }>;
  rows: SeoRow[];
}

const TITLE_MAX = 60;
const DESC_MAX = 160;
const KIND_LABEL = { page: 'Pages', product: 'Products', news: 'News' } as const;
const EDIT_PATH = { page: '/pages', product: '/products', news: '/news' } as const;

type State = 'ok' | 'auto' | 'missing' | 'long';

/**
 * Pages without their own text fall back to the site defaults (Settings), products and news to their
 * name and short description. "Auto" is acceptable; "Missing" means nothing at all would be sent.
 */
function stateOf(row: SeoRow, lang: Lang): { state: State; note: string } {
  const l = row.langs[lang];
  if (l.title.length > TITLE_MAX || l.description.length > DESC_MAX) {
    return { state: 'long', note: `${l.title.length > TITLE_MAX ? `Title ${l.title.length}/${TITLE_MAX}` : ''}${l.title.length > TITLE_MAX && l.description.length > DESC_MAX ? ' · ' : ''}${l.description.length > DESC_MAX ? `Description ${l.description.length}/${DESC_MAX}` : ''}` };
  }
  if (l.title && l.description) return { state: 'ok', note: 'Own title and description' };
  if (row.kind !== 'page' && (l.fallbackTitle || l.title) && (l.fallbackDescription || l.description)) {
    return { state: 'auto', note: 'Uses the name and short description' };
  }
  if (row.kind === 'page' && (l.title || l.description)) return { state: 'auto', note: 'Partly filled; the rest uses the site defaults' };
  if (row.kind === 'page') return { state: 'auto', note: 'Uses the site defaults' };
  return { state: 'missing', note: 'No title or description in this language' };
}

const CHIP: Record<State, string> = { ok: 'Custom', auto: 'Auto', missing: 'Missing', long: 'Too long' };

export default function Seo() {
  const { can } = useAuth();
  const { data, error, loading, reload } = useLoad<SeoData>('/admin/seo');
  const [kind, setKind] = useState<'all' | SeoRow['kind']>('all');
  const [problemsOnly, setProblemsOnly] = useState(false);

  if (error && !data) {
    return (
      <div className="a-page">
        <LoadError message={error} onRetry={reload} />
      </div>
    );
  }
  if (loading && !data) {
    return (
      <div className="a-page">
        <Skeleton rows={10} />
      </div>
    );
  }
  if (!data) return null;

  const live = data.rows.filter((r) => r.status !== 'archived');
  const problems = live.filter((r) => LANGS.some((l) => ['missing', 'long'].includes(stateOf(r, l).state)));
  const rows = live.filter((r) => (kind === 'all' || r.kind === kind) && (!problemsOnly || problems.includes(r)));

  return (
    <div className="a-page a-page--wide">
      <PageHeader
        title="SEO"
        description="How each page, product and article appears in search results, in English, Russian and Uzbek. Titles are best under 60 characters, descriptions under 160."
      />

      <div className="a-grid a-grid--2" style={{ marginBottom: '1rem', alignItems: 'start' }}>
        <Panel
          title="Search engine indexing"
          actions={
            can('settings.write') && (
              <Link to="/settings" className="a-btn a-btn--ghost a-btn--sm">
                <span>Change in settings</span>
              </Link>
            )
          }
        >
          <div className="a-stack">
            <p className="a-row">
              <span className={cx('a-badge', data.indexing ? 'a-badge--published' : 'a-badge--changes')}>{data.indexing ? 'Indexing on' : 'Indexing off'}</span>
              <span className="a-muted">
                {data.indexing ? 'Published pages may appear in Google and Yandex.' : 'Every page tells search engines not to index it, and robots.txt blocks crawling.'}
              </span>
            </p>
            <p className="a-notice">
              <Icon name="lock" size={15} />
              Drafts, previews, archived items and the admin panel are never indexed: they are not public, and preview pages are marked “noindex”. robots.txt follows the indexing setting.
            </p>
          </div>
        </Panel>
        <Panel title="Site defaults" description="Used by pages without their own title or description.">
          <dl className="a-kv">
            {LANGS.map((l) => (
              <div key={l} style={{ display: 'contents' }}>
                <dt>{l.toUpperCase()}</dt>
                <dd>
                  <b>{data.defaults[l]?.title || <span className="a-error-text">No default title</span>}</b>
                  <br />
                  <span className="a-muted">{data.defaults[l]?.description || 'No default description'}</span>
                </dd>
              </div>
            ))}
          </dl>
        </Panel>
      </div>

      <div className="a-toolbar">
        <div className="a-seg" role="group" aria-label="Content type">
          {(['all', 'page', 'product', 'news'] as const).map((k) => (
            <button key={k} type="button" aria-pressed={kind === k} onClick={() => setKind(k)}>
              {k === 'all' ? 'All' : KIND_LABEL[k]}
            </button>
          ))}
        </div>
        <label className="a-check">
          <input type="checkbox" checked={problemsOnly} onChange={(e) => setProblemsOnly(e.target.checked)} />
          <span>Only items needing attention ({problems.length})</span>
        </label>
        <span className="a-toolbar__count">{rows.length} items</span>
      </div>

      {rows.length === 0 ? (
        <div className="a-panel">
          <div className="a-empty">
            <Icon name="check" size={28} />
            <h3>{problemsOnly ? 'Nothing needs attention' : 'Nothing to show'}</h3>
          </div>
        </div>
      ) : (
        <div className="a-tablewrap">
          <table className="a-table a-table--stack">
            <thead>
              <tr>
                <th>Item</th>
                <th>Status</th>
                {LANGS.map((l) => (
                  <th key={l}>{l.toUpperCase()}</th>
                ))}
                <th className="a-col-actions"><span className="a-sr">Actions</span></th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={`${r.kind}-${r.id}`}>
                  <td>
                    <div className="a-cell-main">
                      <div>
                        <Link to={`${EDIT_PATH[r.kind]}/${r.id}`}>{r.label}</Link>
                        <small>
                          {KIND_LABEL[r.kind].replace(/s$/, '')} · {r.path}
                          {r.noindex && ' · noindex'}
                        </small>
                      </div>
                    </div>
                  </td>
                  <td>
                    <StatusBadge status={r.status} />
                  </td>
                  {LANGS.map((l) => {
                    const { state, note } = stateOf(r, l);
                    return (
                      <td key={l} data-label={l.toUpperCase()}>
                        <span
                          className={cx('a-badge', state === 'ok' ? 'a-badge--published' : state === 'auto' ? 'a-badge--draft' : state === 'long' ? 'a-badge--changes' : 'a-badge--new')}
                          title={note}
                        >
                          {CHIP[state]}
                        </span>
                      </td>
                    );
                  })}
                  <td className="a-col-actions">
                    <Link to={`${EDIT_PATH[r.kind]}/${r.id}`} className="a-btn a-btn--ghost a-btn--sm">
                      <span>{can('content.write') ? 'Edit' : 'View'}</span>
                    </Link>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <p className="a-muted" style={{ marginTop: '0.75rem', fontSize: '0.8125rem' }}>
        Custom — own title and description · Auto — generated from the name and short description, or the site defaults · Too long — likely to be cut off in search results · Missing — nothing to show.
      </p>
    </div>
  );
}
