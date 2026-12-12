import { useState } from 'react';
import { ROLE_LABELS } from '../../../shared/types';
import { useLoad } from '../hooks';
import { msg, useT } from '../i18n';
import { Button, Empty, formatDateTime, LoadError, PageHeader, Skeleton } from '../ui';

interface ActivityRow {
  id: number;
  action: string;
  entity_type: string;
  entity_id: number | null;
  entity_label: string;
  created_at: string;
  user: string | null;
}

type TFn = ReturnType<typeof useT>['t'];

const TYPES: [string, string][] = [
  ['', msg('All items')],
  ['page', msg('Pages')],
  ['product', msg('Products')],
  ['catalogue', msg('Catalogue order')],
  ['photos', msg('Site photographs')],
  ['settings', msg('Company settings')],
  ['media', msg('Media')],
  ['inquiry', msg('Inquiries')],
  ['user', msg('Users')],
];
const TYPE_LABEL = Object.fromEntries(TYPES);

/** The actions the server logs, as shown in the Action column. */
const ACTION_LABELS: Record<string, string> = {
  'signed in': msg('signed in'),
  created: msg('created'),
  updated: msg('updated'),
  published: msg('published'),
  restored: msg('restored'),
  reordered: msg('reordered'),
  deleted: msg('deleted'),
  uploaded: msg('uploaded'),
  replaced: msg('replaced'),
  'marked new': msg('marked new'),
  'marked in progress': msg('marked in progress'),
  'marked contacted': msg('marked contacted'),
  'marked completed': msg('marked completed'),
  'marked archived': msg('marked archived'),
  'changed password': msg('changed password'),
};

/** Item names the server writes in English for things that are not user content. */
const SERVER_ITEM_LABELS = [msg('the catalogue'), msg('Site photographs'), msg('Company settings'), msg('Alt text')];
/** Item types whose names are admin interface texts (page names come from the server's page list). */
const LABEL_TYPES = ['page', 'photos', 'settings', 'catalogue'];

/** The item name of a log entry, translated where it is an interface text rather than content. */
function itemName(a: ActivityRow, t: TFn): string {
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

/** Audit log: every change made in the admin panel, newest first. */
export default function Activity() {
  const { t } = useT();
  const [page, setPage] = useState(1);
  const [type, setType] = useState('');
  const { data, error, loading, reload } = useLoad<{ items: ActivityRow[]; total: number; page: number; pages: number }>(
    `/admin/activity?page=${page}${type ? `&type=${type}` : ''}`,
  );

  return (
    <div className="a-page">
      <PageHeader title={t('Activity log')} description={t('Who changed what, and when. Kept for every edit, publish, upload, sign-in and inquiry update.')} />
      <div className="a-toolbar">
        <select
          className="a-input a-select"
          aria-label={t('Filter by item type')}
          value={type}
          onChange={(e) => {
            setType(e.target.value);
            setPage(1);
          }}
        >
          {TYPES.map(([value, label]) => (
            <option key={value} value={value}>
              {t(label)}
            </option>
          ))}
        </select>
        {data && <span className="a-toolbar__count">{t('{n} {n|entry|entries}', { n: data.total })}</span>}
      </div>

      {error && !data ? (
        <LoadError message={error} onRetry={reload} />
      ) : !data ? (
        <div className="a-panel">
          <div className="a-panel__body">
            <Skeleton rows={10} />
          </div>
        </div>
      ) : data.items.length === 0 ? (
        <div className="a-panel">
          <Empty icon="activity" title={t('No activity recorded')} text={type ? t('Nothing matches this filter yet.') : t('Changes made in the admin panel will be listed here.')} />
        </div>
      ) : (
        <>
          <div className="a-tablewrap" aria-busy={loading || undefined}>
            <table className="a-table a-table--stack">
              <thead>
                <tr>
                  <th>{t('When')}</th>
                  <th>{t('Who')}</th>
                  <th>{t('Action')}</th>
                  <th>{t('Item')}</th>
                </tr>
              </thead>
              <tbody>
                {data.items.map((a) => (
                  <tr key={a.id}>
                    <td className="a-num" data-label={t('When')}>
                      {formatDateTime(a.created_at)}
                    </td>
                    <td data-label={t('Who')}>{a.user ?? t('System')}</td>
                    <td data-label={t('Action')}>{ACTION_LABELS[a.action] ? t(ACTION_LABELS[a.action]) : a.action}</td>
                    <td data-label={t('Item')}>
                      <span className="a-muted">{TYPE_LABEL[a.entity_type] ? t(TYPE_LABEL[a.entity_type]) : a.entity_type}</span>
                      {a.entity_label && <> · {itemName(a, t)}</>}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {data.pages > 1 && (
            <div className="a-pager">
              <Button size="sm" icon="back" disabled={page <= 1} onClick={() => setPage((p) => p - 1)}>
                {t('Newer')}
              </Button>
              <span>{t('Page {page} of {pages}', { page: data.page, pages: data.pages })}</span>
              <Button size="sm" disabled={page >= data.pages} onClick={() => setPage((p) => p + 1)}>
                {t('Older')}
              </Button>
            </div>
          )}
        </>
      )}
    </div>
  );
}
