import { Link } from 'react-router';
import { del, errorMessage, post } from '../api';
import { useAuth } from '../auth';
import { useLoad } from '../hooks';
import { Icon } from '../icons';
import { Button, Empty, LangDots, LoadError, PageHeader, Skeleton, StatusBadge, timeAgo, useFeedback } from '../ui';

interface CategoryRow {
  id: number;
  slug: string;
  status: string;
  has_changes: number;
  updated_at: string;
  sort_order: number;
  name: string | null;
  products: number;
  langs: string | null;
  thumb: string | null;
}

export default function Categories() {
  const { can } = useAuth();
  const { toast, confirm } = useFeedback();
  const { data, error, loading, reload, setData } = useLoad<{ items: CategoryRow[] }>('/admin/categories');
  const items = data?.items ?? [];

  const move = async (index: number, dir: -1 | 1) => {
    const next = [...items];
    const [row] = next.splice(index, 1);
    next.splice(index + dir, 0, row);
    setData({ items: next });
    try {
      await post('/admin/categories/reorder', { ids: next.map((c) => c.id) });
      toast('success', 'Order saved. The catalogue filters on the website use the new order.');
    } catch (e) {
      toast('error', errorMessage(e));
      reload();
    }
  };

  const remove = async (c: CategoryRow) => {
    if (c.products > 0) {
      await confirm({
        title: `“${c.name || c.slug}” still contains products`,
        message: `This category contains ${c.products} product${c.products === 1 ? '' : 's'}. Move them to another category in the product editor first, then delete the category.`,
        confirmLabel: 'OK',
      });
      return;
    }
    const ok = await confirm({
      title: `Delete “${c.name || c.slug}”?`,
      message: `${c.status === 'published' ? 'It disappears from the website catalogue immediately. ' : ''}The category and its version history are deleted permanently.`,
      confirmLabel: 'Delete category',
      danger: true,
    });
    if (!ok) return;
    try {
      await del(`/admin/categories/${c.id}`);
      toast('success', 'Category deleted.');
      reload();
    } catch (e) {
      toast('error', errorMessage(e));
      reload();
    }
  };

  return (
    <div className="a-page">
      <PageHeader
        title="Categories"
        description="Groups of the product catalogue. A product only appears on the website while its category is published."
        actions={
          can('content.write') && (
            <Link to="/categories/new" className="a-btn a-btn--primary a-btn--md">
              <Icon name="plus" />
              <span>New category</span>
            </Link>
          )
        }
      />

      {error && !data ? (
        <LoadError message={error} onRetry={reload} />
      ) : loading && !data ? (
        <div className="a-panel"><div className="a-panel__body"><Skeleton rows={5} /></div></div>
      ) : items.length === 0 ? (
        <div className="a-panel">
          <Empty
            icon="categories"
            title="No categories yet"
            text="Create a category before adding products."
            action={can('content.write') && <Link to="/categories/new" className="a-btn a-btn--primary a-btn--md"><span>New category</span></Link>}
          />
        </div>
      ) : (
        <div className="a-tablewrap">
          <table className="a-table a-table--stack">
            <thead>
              <tr>
                {can('content.write') && <th className="a-col-order">Order</th>}
                <th>Category</th>
                <th>Products</th>
                <th>Status</th>
                <th>Translations</th>
                <th>Updated</th>
                <th className="a-col-actions"><span className="a-sr">Actions</span></th>
              </tr>
            </thead>
            <tbody>
              {items.map((c, index) => (
                <tr key={c.id}>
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
                      <span className="a-thumb">{c.thumb ? <img src={c.thumb} alt="" loading="lazy" /> : <Icon name="categories" />}</span>
                      <div>
                        <Link to={`/categories/${c.id}`}>{c.name || 'Untitled category'}</Link>
                        <small>?group={c.slug}</small>
                      </div>
                    </div>
                  </td>
                  <td data-label="Products" className="a-num">{c.products}</td>
                  <td><StatusBadge status={c.status} changes={c.has_changes} /></td>
                  <td><LangDots langs={c.langs} /></td>
                  <td data-label="Updated" className="a-muted">{timeAgo(c.updated_at)}</td>
                  <td className="a-col-actions">
                    <span className="a-row" style={{ justifyContent: 'flex-end', flexWrap: 'nowrap' }}>
                      <Link to={`/categories/${c.id}`} className="a-btn a-btn--ghost a-btn--sm">
                        <span>{can('content.write') ? 'Edit' : 'View'}</span>
                      </Link>
                      {can('content.publish') && (
                        <Button
                          size="sm"
                          variant="ghost"
                          icon="trash"
                          aria-label={`Delete ${c.name}`}
                          title={c.products > 0 ? `Contains ${c.products} product${c.products === 1 ? '' : 's'} — move them first` : 'Delete'}
                          onClick={() => void remove(c)}
                        />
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
