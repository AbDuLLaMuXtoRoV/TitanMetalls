import { Fragment, type ReactNode } from 'react';
import { Link } from 'react-router';
import { ROLE_LABELS } from '../../../shared/types';
import { useAuth } from '../auth';
import { useLoad } from '../hooks';
import { msg, useT } from '../i18n';
import { Icon, type IconName } from '../icons';
import { useLiveEvent } from '../live';
import { cx, Empty, LoadError, Panel, Skeleton, timeAgo } from '../ui';

interface OverviewData {
  counts: {
    products: number;
    productsVisible: number;
    pages: number;
    inquiriesUnread: number;
    inquiriesTotal: number;
    pendingChanges: number;
  };
  activity: ActivityItem[];
  inquiries: { id: number; full_name: string; company: string; product_label: string; status: string; read_at: string | null; created_at: string }[];
  contentVersion: number;
}

type ActivityItem = { id: number; action: string; entity_type: string; entity_id: number | null; entity_label: string; created_at: string; user: string | null };
type TFn = ReturnType<typeof useT>['t'];

const STATUS_LABELS: Record<string, string> = {
  new: msg('New'),
  in_progress: msg('In progress'),
  contacted: msg('Contacted'),
  completed: msg('Completed'),
  archived: msg('Archived'),
};

const TYPE_LABELS: Record<string, string> = {
  product: msg('product'),
  page: msg('page'),
  photos: msg('photographs'),
  settings: msg('settings'),
  catalogue: msg('catalogue'),
  media: msg('image'),
  inquiry: msg('inquiry'),
  user: msg('user'),
};

/** One sentence per action the server logs; {who} is the person, {item} what was changed. */
const ACTION_SENTENCES: Record<string, string> = {
  'signed in': msg('{who} signed in {item}'),
  created: msg('{who} created {item}'),
  updated: msg('{who} updated {item}'),
  published: msg('{who} published {item}'),
  restored: msg('{who} restored {item}'),
  reordered: msg('{who} reordered {item}'),
  deleted: msg('{who} deleted {item}'),
  uploaded: msg('{who} uploaded {item}'),
  replaced: msg('{who} replaced {item}'),
  'marked new': msg('{who} marked new {item}'),
  'marked in progress': msg('{who} marked in progress {item}'),
  'marked contacted': msg('{who} marked contacted {item}'),
  'marked completed': msg('{who} marked completed {item}'),
  'marked archived': msg('{who} marked archived {item}'),
  'changed password': msg('{who} changed password {item}'),
};

/** Item names the server writes in English for things that are not user content. */
const SERVER_ITEM_LABELS = [msg('the catalogue'), msg('Site photographs'), msg('Company settings'), msg('Alt text')];
/** Item types whose names are admin interface texts (page names come from the server's page list). */
const LABEL_TYPES = ['page', 'photos', 'settings', 'catalogue'];

/** The item name of a log entry, translated where it is an interface text rather than content. */
function itemName(a: ActivityItem, t: TFn): string {
  const label = a.entity_label;
  const version = label.match(/^(.*) \(version (\d+)\)$/);
  const base = version ? version[1] : label;
  let name = base;
  if (LABEL_TYPES.includes(a.entity_type) || SERVER_ITEM_LABELS.includes(base)) name = t(base);
  else if (a.entity_type === 'user') {
    const role = base.match(/^(.*) \((.+)\)$/);
    if (role && (Object.values(ROLE_LABELS) as string[]).includes(role[2])) name = t('{name} ({role})', { name: role[1], role: t(role[2]) });
  }
  return version ? t('{item} (version {n})', { item: name, n: version[2] }) : name;
}

/** Fills a sentence template, keeping {who} as a React node (the name is shown bold). */
function sentence(text: string, who: ReactNode): ReactNode {
  const parts = text.split('\u0000');
  return parts.map((part, i) => (
    <Fragment key={i}>
      {i > 0 && who}
      {part}
    </Fragment>
  ));
}

function greeting(): string {
  const h = new Date().getHours();
  if (h < 12) return msg('Good morning, {name}.');
  if (h < 18) return msg('Good afternoon, {name}.');
  return msg('Good evening, {name}.');
}

export default function Overview() {
  const { user, can } = useAuth();
  const { t } = useT();
  const { data, error, loading, reload } = useLoad<OverviewData>('/admin/overview');

  useLiveEvent('inquiry', reload);
  useLiveEvent('inquiry-updated', reload);
  useLiveEvent('content', reload);

  const firstName = user?.name.split(/\s+/)[0] || t('Administrator');
  const c = data?.counts;

  const quick: { to: string; label: string; icon: IconName; show: boolean }[] = [
    { to: '/pages/home', label: t('Edit the homepage'), icon: 'pages', show: can('content.write') },
    { to: '/products', label: t('Edit a product'), icon: 'products', show: can('content.write') },
    { to: '/photos', label: t('Change a site photograph'), icon: 'media', show: can('content.write') },
    { to: '/media', label: t('Upload images'), icon: 'upload', show: can('media.write') },
    { to: '/inquiries', label: t('View inquiries'), icon: 'inquiries', show: can('inquiries.read') },
    { to: '/settings', label: t('Company settings'), icon: 'settings', show: can('settings.write') },
  ];

  let status = t('Loading the latest figures…');
  if (c) {
    if (c.inquiriesUnread && c.pendingChanges)
      status = t('{unread} unread {unread|inquiry|inquiries} · {pending} {pending|item has|items have} unpublished changes.', {
        unread: c.inquiriesUnread,
        pending: c.pendingChanges,
      });
    else if (c.inquiriesUnread) status = t('{n} unread {n|inquiry|inquiries}.', { n: c.inquiriesUnread });
    else if (c.pendingChanges) status = t('{n} {n|item has|items have} unpublished changes.', { n: c.pendingChanges });
    else status = t('Everything is published and there are no unread inquiries.');
  }

  const activityText = (a: ActivityItem): ReactNode => {
    const who = <b>{a.user ?? t('System')}</b>;
    const plainLabel = a.entity_label && ['photos', 'settings', 'catalogue'].includes(a.entity_type);
    const typeWord = t(TYPE_LABELS[a.entity_type] ?? a.entity_type);
    const item = plainLabel ? itemName(a, t) : a.entity_label ? t('{type} “{name}”', { type: typeWord, name: itemName(a, t) }) : typeWord;
    const template = ACTION_SENTENCES[a.action];
    const text = template ? t(template, { who: '\u0000', item }) : t('{who} {action} {item}', { who: '\u0000', action: a.action, item });
    return sentence(text, who);
  };

  return (
    <div className="a-page">
      <div className="a-greeting">
        <h1>{t(greeting(), { name: firstName })}</h1>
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
                <span>{t('Products on the website')}</span>
                <b>
                  {c.productsVisible}
                  <small className="a-muted"> / {c.products}</small>
                </b>
                <small>{t('categories in the catalogue')}</small>
              </Link>
              <Link to="/pages" className="a-stat">
                <span>{t('Pages')}</span>
                <b>{c.pages}</b>
                <small>{t('with editable texts')}</small>
              </Link>
              <div className={cx('a-stat', c.pendingChanges > 0 && 'is-attention')}>
                <span>{t('Unpublished changes')}</span>
                <b>{c.pendingChanges}</b>
                <small>{t('saved, not yet live')}</small>
              </div>
              {can('inquiries.read') && (
                <Link to="/inquiries" className={cx('a-stat', c.inquiriesUnread > 0 && 'is-attention')}>
                  <span>{t('Unread inquiries')}</span>
                  <b>
                    {c.inquiriesUnread}
                    <small className="a-muted"> / {c.inquiriesTotal}</small>
                  </b>
                  <small>{t('from the request form')}</small>
                </Link>
              )}
            </div>

            <div className="a-overview">
              <div className="a-overview__col">
                {can('inquiries.read') && (
                  <Panel
                    title={t('Recent inquiries')}
                    actions={
                      <Link to="/inquiries" className="a-btn a-btn--ghost a-btn--sm">
                        <span>{t('All inquiries')}</span>
                      </Link>
                    }
                  >
                    {data.inquiries.length === 0 ? (
                      <Empty icon="inquiries" title={t('No inquiries yet')} text={t('Requests sent from the website’s request form appear here as they arrive.')} />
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
                            <span className={`a-badge a-badge--${q.status}`}>{STATUS_LABELS[q.status] ? t(STATUS_LABELS[q.status]) : q.status}</span>
                            <time dateTime={q.created_at}>{timeAgo(q.created_at)}</time>
                          </li>
                        ))}
                      </ul>
                    )}
                  </Panel>
                )}

                <Panel
                  title={t('Recent activity')}
                  actions={
                    <Link to="/activity" className="a-btn a-btn--ghost a-btn--sm">
                      <span>{t('Activity log')}</span>
                    </Link>
                  }
                >
                  {data.activity.length === 0 ? (
                    <Empty icon="activity" title={t('No changes yet')} text={t('Edits, publishes and uploads by the team are listed here.')} />
                  ) : (
                    <ul className="a-feed">
                      {data.activity.map((a) => (
                        <li key={a.id}>
                          <div className="a-feed__text">{activityText(a)}</div>
                          <time dateTime={a.created_at}>{timeAgo(a.created_at)}</time>
                        </li>
                      ))}
                    </ul>
                  )}
                </Panel>
              </div>

              <div className="a-overview__col">
                <Panel title={t('Quick actions')}>
                  <div className="a-quick">
                    {quick
                      .filter((q) => q.show)
                      .map((q) => (
                        <Link key={q.to} to={q.to}>
                          <Icon name={q.icon} />
                          {q.label}
                        </Link>
                      ))}
                    <a href="/" target="_blank" rel="noopener noreferrer">
                      <Icon name="external" />
                      {t('Open the website')}
                    </a>
                  </div>
                </Panel>
                <Panel title={t('How publishing works')}>
                  <p className="a-muted">
                    {t(
                      'Saving keeps your work as a draft — the website does not change. Use Preview to check desktop, tablet and mobile, then Publish: the website updates for every visitor within seconds. Every publish is kept in History and can be restored.',
                    )}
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
