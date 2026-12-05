import { Link } from 'react-router';
import { useAuth } from '../auth';
import { useLoad } from '../hooks';
import { Icon } from '../icons';
import { Empty, LoadError, PageHeader, Skeleton, StatusBadge, timeAgo } from '../ui';

interface PageRow {
  id: number;
  key: string;
  status: string;
  has_changes: number;
  updated_at: string;
  name: string;
  path: string;
  sections: number;
}

export default function Pages() {
  const { can } = useAuth();
  const { data, error, loading, reload } = useLoad<{ items: PageRow[] }>('/admin/pages');
  const items = data?.items ?? [];

  return (
    <div className="a-page">
      <PageHeader
        title="Pages"
        description="The fixed pages of the website. Edit their text, images, buttons and section order; changes go live when you publish."
      />

      {error && !data ? (
        <LoadError message={error} onRetry={reload} />
      ) : loading && !data ? (
        <div className="a-panel"><div className="a-panel__body"><Skeleton rows={7} /></div></div>
      ) : items.length === 0 ? (
        <div className="a-panel">
          <Empty icon="pages" title="No pages found" text="The page structure is created when the server sets up the database." />
        </div>
      ) : (
        <div className="a-tablewrap">
          <table className="a-table a-table--stack">
            <thead>
              <tr>
                <th>Page</th>
                <th>Status</th>
                <th>Sections</th>
                <th>Updated</th>
                <th className="a-col-actions"><span className="a-sr">Actions</span></th>
              </tr>
            </thead>
            <tbody>
              {items.map((p) => (
                <tr key={p.id}>
                  <td>
                    <div className="a-cell-main">
                      <span className="a-thumb"><Icon name="pages" /></span>
                      <div>
                        <Link to={`/pages/${p.id}`}>{p.name}</Link>
                        <small>{p.path}</small>
                      </div>
                    </div>
                  </td>
                  <td><StatusBadge status={p.status} changes={p.has_changes} /></td>
                  <td data-label="Sections" className="a-num">{p.sections}</td>
                  <td data-label="Updated" className="a-muted">{timeAgo(p.updated_at)}</td>
                  <td className="a-col-actions">
                    <span className="a-row" style={{ justifyContent: 'flex-end', flexWrap: 'nowrap' }}>
                      <Link to={`/pages/${p.id}`} className="a-btn a-btn--ghost a-btn--sm">
                        <span>{can('content.write') ? 'Edit' : 'View'}</span>
                      </Link>
                      {p.status === 'published' && (
                        <a className="a-btn a-btn--ghost a-btn--sm a-btn--icon" href={p.path} target="_blank" rel="noopener noreferrer" aria-label={`Open ${p.name} on the website`} title="Open on the website">
                          <Icon name="external" size={16} />
                        </a>
                      )}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
