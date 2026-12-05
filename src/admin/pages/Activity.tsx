import { useState } from 'react';
import { useLoad } from '../hooks';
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

const TYPES: [string, string][] = [
  ['', 'All items'],
  ['product', 'Products'],
  ['category', 'Categories'],
  ['page', 'Pages'],
  ['industry', 'Industries'],
  ['news', 'News'],
  ['media', 'Media'],
  ['inquiry', 'Inquiries'],
  ['navigation', 'Navigation'],
  ['translations', 'Translations'],
  ['settings', 'Settings'],
  ['user', 'Users'],
];
const TYPE_LABEL = Object.fromEntries(TYPES);

/** Audit log: every change made in the admin panel, newest first. */
export default function Activity() {
  const [page, setPage] = useState(1);
  const [type, setType] = useState('');
  const { data, error, loading, reload } = useLoad<{ items: ActivityRow[]; total: number; page: number; pages: number }>(
    `/admin/activity?page=${page}${type ? `&type=${type}` : ''}`,
  );

  return (
    <div className="a-page">
      <PageHeader title="Activity log" description="Who changed what, and when. Kept for every edit, publish, upload, sign-in and inquiry update." />
      <div className="a-toolbar">
        <select
          className="a-input a-select"
          aria-label="Filter by item type"
          value={type}
          onChange={(e) => {
            setType(e.target.value);
            setPage(1);
          }}
        >
          {TYPES.map(([value, label]) => (
            <option key={value} value={value}>
              {label}
            </option>
          ))}
        </select>
        {data && <span className="a-toolbar__count">{data.total} entries</span>}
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
          <Empty icon="activity" title="No activity recorded" text={type ? 'Nothing matches this filter yet.' : 'Changes made in the admin panel will be listed here.'} />
        </div>
      ) : (
        <>
          <div className="a-tablewrap" aria-busy={loading || undefined}>
            <table className="a-table a-table--stack">
              <thead>
                <tr>
                  <th>When</th>
                  <th>Who</th>
                  <th>Action</th>
                  <th>Item</th>
                </tr>
              </thead>
              <tbody>
                {data.items.map((a) => (
                  <tr key={a.id}>
                    <td className="a-num" data-label="When">
                      {formatDateTime(a.created_at)}
                    </td>
                    <td data-label="Who">{a.user ?? 'System'}</td>
                    <td data-label="Action">{a.action}</td>
                    <td data-label="Item">
                      <span className="a-muted">{TYPE_LABEL[a.entity_type] ?? a.entity_type}</span>
                      {a.entity_label && <> · {a.entity_label}</>}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {data.pages > 1 && (
            <div className="a-pager">
              <Button size="sm" icon="back" disabled={page <= 1} onClick={() => setPage((p) => p - 1)}>
                Newer
              </Button>
              <span>
                Page {data.page} of {data.pages}
              </span>
              <Button size="sm" disabled={page >= data.pages} onClick={() => setPage((p) => p + 1)}>
                Older
              </Button>
            </div>
          )}
        </>
      )}
    </div>
  );
}
