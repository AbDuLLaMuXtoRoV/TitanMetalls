import { Link } from 'react-router';
import { del, errorMessage, post } from '../api';
import { useAuth } from '../auth';
import { useLoad } from '../hooks';
import { Icon } from '../icons';
import { Button, Empty, LangDots, LoadError, PageHeader, Skeleton, StatusBadge, timeAgo, useFeedback } from '../ui';

interface IndustryRow {
  id: number;
  slug: string;
  status: string;
  has_changes: number;
  updated_at: string;
  sort_order: number;
  name: string | null;
  langs: string | null;
  thumb: string | null;
}

export default function Industries() {
  const { can } = useAuth();
  const { toast, confirm } = useFeedback();
  const { data, error, loading, reload, setData } = useLoad<{ items: IndustryRow[] }>('/admin/industries');
  const items = data?.items ?? [];

  const move = async (index: number, dir: -1 | 1) => {
    const next = [...items];
    const [row] = next.splice(index, 1);
    next.splice(index + dir, 0, row);
    setData({ items: next });
    try {
      await post('/admin/industries/reorder', { ids: next.map((i) => i.id) });
      toast('success', 'Order saved. The website lists industries in the new order.');
    } catch (e) {
      toast('error', errorMessage(e));
      reload();
    }
  };

  const remove = async (row: IndustryRow) => {
    const ok = await confirm({
      title: `Delete “${row.name || row.slug}”?`,
      message: `${row.status === 'published' ? 'It is removed from the website immediately. ' : ''}The industry and its version history are deleted permanently. To hide it but keep it, archive it instead.`,
      confirmLabel: 'Delete industry',
      danger: true,
    });
    if (!ok) return;
    try {
      await del(`/admin/industries/${row.id}`);
      toast('success', 'Industry deleted.');
      reload();
    } catch (e) {
      toast('error', errorMessage(e));
    }
  };

  return (
    <div className="a-page">
      <PageHeader
        title="Industries"
        description="Sectors shown on the Industries page, the homepage and product pages."
        actions={
          can('content.write') && (
            <Link to="/industries/new" className="a-btn a-btn--primary a-btn--md">
              <Icon name="plus" />
              <span>New industry</span>
            </Link>
          )
        }
      />

      {error && !data ? (
        <LoadError message={error} onRetry={reload} />
      ) : loading && !data ? (
        <div className="a-panel"><div className="a-panel__body"><Skeleton rows={6} /></div></div>
      ) : items.length === 0 ? (
        <div className="a-panel">
          <Empty
            icon="industries"
            title="No industries yet"
            text="Add the sectors your customers work in."
            action={can('content.write') && <Link to="/industries/new" className="a-btn a-btn--primary a-btn--md"><span>New industry</span></Link>}
          />
        </div>
      ) : (
        <div className="a-tablewrap">
          <table className="a-table a-table--stack">
            <thead>
              <tr>
                {can('content.write') && <th className="a-col-order">Order</th>}
                <th>Industry</th>
                <th>Status</th>
                <th>Translations</th>
                <th>Updated</th>
                <th className="a-col-actions"><span className="a-sr">Actions</span></th>
              </tr>
            </thead>
            <tbody>
              {items.map((row, index) => (
                <tr key={row.id}>
                  {can('content.write') && (
                    <td className="a-col-order">
                      <span className="a-order">
                        <button type="button" aria-label="Move up" disabled={index === 0} onClick={() => void move(index, -1)}>
                          <Icon name="up" size={15} />
                        </button>
                        <button type="button" aria-label="Move down" disabled={index === items.length - 1} onClick={() => void move(index, 1)}>
                          <Icon name="down" size={15} />
                        </button>
                      </span>
                    </td>
                  )}
                  <td>
                    <div className="a-cell-main">
                      <span className="a-thumb">{row.thumb ? <img src={row.thumb} alt="" loading="lazy" /> : <Icon name="industries" />}</span>
                      <div>
                        <Link to={`/industries/${row.id}`}>{row.name || 'Untitled industry'}</Link>
                        <small>/industries#{row.slug}</small>
                      </div>
                    </div>
                  </td>
                  <td><StatusBadge status={row.status} changes={row.has_changes} /></td>
                  <td><LangDots langs={row.langs} /></td>
                  <td data-label="Updated" className="a-muted">{timeAgo(row.updated_at)}</td>
                  <td className="a-col-actions">
                    <span className="a-row" style={{ justifyContent: 'flex-end', flexWrap: 'nowrap' }}>
                      <Link to={`/industries/${row.id}`} className="a-btn a-btn--ghost a-btn--sm">
                        <span>{can('content.write') ? 'Edit' : 'View'}</span>
                      </Link>
                      {can('content.publish') && (
                        <Button size="sm" variant="ghost" icon="trash" aria-label={`Delete ${row.name}`} title="Delete" onClick={() => void remove(row)} />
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
