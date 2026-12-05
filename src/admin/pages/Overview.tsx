import { Link } from 'react-router';
import { useAuth } from '../auth';
import { useLoad } from '../hooks';
import { Icon, type IconName } from '../icons';
import { useLiveEvent } from '../live';
import { cx, Empty, LoadError, Panel, Skeleton, timeAgo } from '../ui';

interface OverviewData {
  counts: {
    products: number;
    productsPublished: number;
    productsDraft: number;
    pages: number;
    newsPublished: number;
    inquiriesUnread: number;
    pendingChanges: number;
  };
  activity: { id: number; action: string; entity_type: string; entity_id: number | null; entity_label: string; created_at: string; user: string | null }[];
  inquiries: { id: number; full_name: string; company: string; product_label: string; status: string; read_at: string | null; created_at: string }[];
  contentVersion: number;
}

const STATUS_LABELS: Record<string, string> = {
  new: 'New',
  in_progress: 'In progress',
  contacted: 'Contacted',
  completed: 'Completed',
  archived: 'Archived',
};

const TYPE_LABELS: Record<string, string> = {
  product: 'product',
  category: 'category',
  industry: 'industry',
  news: 'article',
  page: 'page',
  media: 'image',
  inquiry: 'inquiry',
  user: 'user',
  navigation: 'navigation',
  settings: 'settings',
  translations: 'translations',
};

function greeting(): string {
  const h = new Date().getHours();
  if (h < 12) return 'Good morning';
  if (h < 18) return 'Good afternoon';
  return 'Good evening';
}

export default function Overview() {
  const { user, can } = useAuth();
  const { data, error, loading, reload } = useLoad<OverviewData>('/admin/overview');
  const pages = useLoad<{ items: { id: number; key: string }[] }>('/admin/pages');

  useLiveEvent('inquiry', reload);
  useLiveEvent('inquiry-updated', reload);
  useLiveEvent('content', reload);

  const firstName = user?.name.split(/\s+/)[0] || 'Administrator';
  const home = pages.data?.items.find((p) => p.key === 'home');
  const c = data?.counts;

  const quick: { to: string; label: string; icon: IconName; show: boolean }[] = [
    { to: '/products/new', label: 'New product', icon: 'plus', show: can('content.write') },
    { to: home ? `/pages/${home.id}` : '/pages', label: 'Edit homepage', icon: 'pages', show: can('content.write') },
    { to: '/media', label: 'Upload media', icon: 'upload', show: can('media.write') },
    { to: '/inquiries', label: 'View inquiries', icon: 'inquiries', show: can('inquiries.read') },
    { to: '/news/new', label: 'Write an article', icon: 'news', show: can('content.write') },
    { to: '/settings', label: 'General settings', icon: 'settings', show: can('settings.write') },
  ];

  let status = 'Loading the latest figures…';
  if (c) {
    const parts: string[] = [];
    if (c.inquiriesUnread) parts.push(`${c.inquiriesUnread} unread ${c.inquiriesUnread === 1 ? 'inquiry' : 'inquiries'}`);
    if (c.pendingChanges) parts.push(`${c.pendingChanges} ${c.pendingChanges === 1 ? 'item has' : 'items have'} unpublished changes`);
    status = parts.length ? `${parts.join(' · ')}.` : 'Everything is published and there are no unread inquiries.';
  }

  return (
    <div className="a-page">
      <div className="a-greeting">
        <h1>
          {greeting()}, {firstName}.
        </h1>
        <p>{status}</p>
      </div>

      {error && !data ? (
        <LoadError message={error} onRetry={reload} />
      ) : loading && !data ? (
        <div className="a-panel">
          <div className="a-panel__body">
            <Skeleton rows={6} />
          </div>
        </div>
      ) : (
        c && (
          <>
            <div className="a-stats">
              <Link to="/products" className="a-stat">
                <span>Products live</span>
                <b>
                  {c.productsPublished}
                  <small className="a-muted"> / {c.products}</small>
                </b>
                <small>in the catalogue</small>
              </Link>
              <Link to="/products" className="a-stat">
                <span>Product drafts</span>
                <b>{c.productsDraft}</b>
                <small>not on the website</small>
              </Link>
              <div className={cx('a-stat', c.pendingChanges > 0 && 'is-attention')}>
                <span>Unpublished changes</span>
                <b>{c.pendingChanges}</b>
                <small>saved, not yet live</small>
              </div>
              <Link to="/news" className="a-stat">
                <span>News published</span>
                <b>{c.newsPublished}</b>
                <small>articles</small>
              </Link>
              {can('inquiries.read') ? (
                <Link to="/inquiries" className={cx('a-stat', c.inquiriesUnread > 0 && 'is-attention')}>
                  <span>Unread inquiries</span>
                  <b>{c.inquiriesUnread}</b>
                  <small>from the contact form</small>
                </Link>
              ) : (
                <Link to="/pages" className="a-stat">
                  <span>Pages</span>
                  <b>{c.pages}</b>
                  <small>with editable sections</small>
                </Link>
              )}
            </div>

            <div className="a-overview">
              <div className="a-overview__col">
                {can('inquiries.read') && (
                  <Panel
                    title="Recent inquiries"
                    actions={
                      <Link to="/inquiries" className="a-btn a-btn--ghost a-btn--sm">
                        <span>All inquiries</span>
                      </Link>
                    }
                  >
                    {data.inquiries.length === 0 ? (
                      <Empty icon="inquiries" title="No inquiries yet" text="Requests sent from the contact form appear here as they arrive." />
                    ) : (
                      <ul className="a-feed">
                        {data.inquiries.map((q) => (
                          <li key={q.id}>
                            <div className="a-feed__text">
                              <Link to={`/inquiries/${q.id}`} className={cx('a-link')} style={{ fontWeight: q.read_at ? 550 : 800 }}>
                                {q.full_name}
                              </Link>{' '}
                              <span className="a-muted">
                                {q.company} · {q.product_label}
                              </span>
                            </div>
                            <span className={`a-badge a-badge--${q.status}`}>{STATUS_LABELS[q.status] ?? q.status}</span>
                            <time dateTime={q.created_at}>{timeAgo(q.created_at)}</time>
                          </li>
                        ))}
                      </ul>
                    )}
                  </Panel>
                )}

                <Panel
                  title="Recent activity"
                  actions={
                    <Link to="/activity" className="a-btn a-btn--ghost a-btn--sm">
                      <span>Activity log</span>
                    </Link>
                  }
                >
                  {data.activity.length === 0 ? (
                    <Empty icon="activity" title="No changes yet" text="Edits, publishes and uploads by the team are listed here." />
                  ) : (
                    <ul className="a-feed">
                      {data.activity.map((a) => (
                        <li key={a.id}>
                          <div className="a-feed__text">
                            <b>{a.user ?? 'System'}</b> {a.action} {TYPE_LABELS[a.entity_type] ?? a.entity_type}
                            {a.entity_label && <> “{a.entity_label}”</>}
                          </div>
                          <time dateTime={a.created_at}>{timeAgo(a.created_at)}</time>
                        </li>
                      ))}
                    </ul>
                  )}
                </Panel>
              </div>

              <div className="a-overview__col">
                <Panel title="Quick actions">
                  <div className="a-quick">
                    {quick
                      .filter((q) => q.show)
                      .map((q) => (
                        <Link key={q.label} to={q.to}>
                          <Icon name={q.icon} />
                          {q.label}
                        </Link>
                      ))}
                    <a href="/" target="_blank" rel="noopener noreferrer">
                      <Icon name="external" />
                      Open the website
                    </a>
                  </div>
                </Panel>
                <Panel title="How publishing works">
                  <p className="a-muted">
                    Saving keeps your work as a draft — the website does not change. Use Preview to check desktop, tablet and mobile, then
                    Publish: the website updates for every visitor within seconds. Every publish is kept in History and can be restored.
                  </p>
                </Panel>
              </div>
            </div>
          </>
        )
      )}
    </div>
  );
}
