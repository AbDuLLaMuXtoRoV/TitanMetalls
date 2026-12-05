import { useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router';
import { del, errorMessage, post } from '../api';
import { useAuth } from '../auth';
import { useLoad } from '../hooks';
import { Icon } from '../icons';
import { Button, Empty, LangDots, LoadError, PageHeader, Skeleton, StatusBadge, timeAgo, useFeedback } from '../ui';

export interface ProductRow {
  id: number;
  slug: string;
  status: string;
  has_changes: number;
  updated_at: string;
  sort_order: number;
  featured: number;
  category_id: number;
  name: string | null;
  category: string | null;
  langs: string | null;
  thumb: string | null;
}

export default function Products() {
  const { can } = useAuth();
  const { toast, confirm } = useFeedback();
  const navigate = useNavigate();
  const { data, error, loading, reload, setData } = useLoad<{ items: ProductRow[] }>('/admin/products');
  const [q, setQ] = useState('');
  const [status, setStatus] = useState('');
  const [category, setCategory] = useState('');
  const [working, setWorking] = useState<number | null>(null);

  const items = data?.items ?? [];
  const categories = useMemo(() => {
    const map = new Map<number, string>();
    items.forEach((p) => map.set(p.category_id, p.category ?? '—'));
    return [...map.entries()];
  }, [items]);

  const filtered = items.filter((p) => {
    if (status === 'changes' ? !(p.status === 'published' && p.has_changes) : status && p.status !== status) return false;
    if (category && String(p.category_id) !== category) return false;
    if (q && !`${p.name} ${p.slug} ${p.category}`.toLowerCase().includes(q.toLowerCase())) return false;
    return true;
  });
  const filtering = !!(q || status || category);

  const move = async (index: number, dir: -1 | 1) => {
    const next = [...items];
    const [row] = next.splice(index, 1);
    next.splice(index + dir, 0, row);
    setData({ items: next });
    try {
      await post('/admin/products/reorder', { ids: next.map((p) => p.id) });
      toast('success', 'Order saved. The catalogue on the website uses the new order.');
    } catch (e) {
      toast('error', errorMessage(e));
      reload();
    }
  };

  const duplicate = async (p: ProductRow) => {
    setWorking(p.id);
    try {
      const { id } = await post<{ id: number }>(`/admin/products/${p.id}/duplicate`);
      toast('success', `“${p.name}” duplicated as a draft.`);
      navigate(`/products/${id}`);
    } catch (e) {
      toast('error', errorMessage(e));
    } finally {
      setWorking(null);
    }
  };

  const remove = async (p: ProductRow) => {
    const ok = await confirm({
      title: `Delete “${p.name || p.slug}”?`,
      message: `${p.status === 'published' ? 'It is removed from the website immediately. ' : ''}The product and its version history are deleted permanently. To hide it but keep it, archive it instead.`,
      confirmLabel: 'Delete product',
      danger: true,
    });
    if (!ok) return;
    setWorking(p.id);
    try {
      await del(`/admin/products/${p.id}`);
      toast('success', 'Product deleted.');
      reload();
    } catch (e) {
      toast('error', errorMessage(e));
    } finally {
      setWorking(null);
    }
  };

  return (
    <div className="a-page a-page--wide">
      <PageHeader
        title="Products"
        description="The catalogue on the website. Drafts and archived products are never shown to visitors."
        actions={
          can('content.write') && (
            <Link to="/products/new" className="a-btn a-btn--primary a-btn--md">
              <Icon name="plus" />
              <span>New product</span>
            </Link>
          )
        }
      />

      <div className="a-toolbar">
        <input className="a-input" type="search" placeholder="Search products" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search products" />
        <select className="a-input a-select" value={status} onChange={(e) => setStatus(e.target.value)} aria-label="Filter by status">
          <option value="">All statuses</option>
          <option value="published">Published</option>
          <option value="changes">Unpublished changes</option>
          <option value="draft">Draft</option>
          <option value="archived">Archived</option>
        </select>
        <select className="a-input a-select" value={category} onChange={(e) => setCategory(e.target.value)} aria-label="Filter by category">
          <option value="">All categories</option>
          {categories.map(([id, name]) => (
            <option key={id} value={id}>
              {name}
            </option>
          ))}
        </select>
        <span className="a-toolbar__count">
          {filtered.length} of {items.length}
        </span>
      </div>

      {error && !data ? (
        <LoadError message={error} onRetry={reload} />
      ) : loading && !data ? (
        <div className="a-panel"><div className="a-panel__body"><Skeleton rows={8} /></div></div>
      ) : items.length === 0 ? (
        <div className="a-panel">
          <Empty
            title="No products yet"
            text="Add the first product to the catalogue. It stays a draft until you publish it."
            action={can('content.write') && <Link to="/products/new" className="a-btn a-btn--primary a-btn--md"><span>New product</span></Link>}
          />
        </div>
      ) : filtered.length === 0 ? (
        <div className="a-panel">
          <Empty icon="seo" title="No products match these filters" action={<Button onClick={() => { setQ(''); setStatus(''); setCategory(''); }}>Clear filters</Button>} />
        </div>
      ) : (
        <div className="a-tablewrap">
          <table className="a-table a-table--stack">
            <thead>
              <tr>
                {can('content.write') && <th className="a-col-order">Order</th>}
                <th>Product</th>
                <th>Category</th>
                <th>Status</th>
                <th>Translations</th>
                <th>Updated</th>
                <th className="a-col-actions"><span className="a-sr">Actions</span></th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((p) => {
                const index = items.indexOf(p);
                return (
                  <tr key={p.id}>
                    {can('content.write') && (
                      <td className="a-col-order">
                        <span className="a-order">
                          <button type="button" aria-label="Move up" disabled={filtering || index === 0} onClick={() => void move(index, -1)} title={filtering ? 'Clear filters to reorder' : 'Move up'}>
                            <Icon name="up" size={15} />
                          </button>
                          <button type="button" aria-label="Move down" disabled={filtering || index === items.length - 1} onClick={() => void move(index, 1)} title={filtering ? 'Clear filters to reorder' : 'Move down'}>
                            <Icon name="down" size={15} />
                          </button>
                        </span>
                      </td>
                    )}
                    <td>
                      <div className="a-cell-main">
                        <span className="a-thumb">{p.thumb ? <img src={p.thumb} alt="" loading="lazy" /> : <Icon name="media" />}</span>
                        <div>
                          <Link to={`/products/${p.id}`}>{p.name || 'Untitled product'}</Link>
                          <small>
                            /{p.slug}
                            {p.featured ? ' · on homepage' : ''}
                          </small>
                        </div>
                      </div>
                    </td>
                    <td data-label="Category">{p.category ?? '—'}</td>
                    <td><StatusBadge status={p.status} changes={p.has_changes} /></td>
                    <td><LangDots langs={p.langs} /></td>
                    <td data-label="Updated" className="a-muted">{timeAgo(p.updated_at)}</td>
                    <td className="a-col-actions">
                      <span className="a-row" style={{ justifyContent: 'flex-end', flexWrap: 'nowrap' }}>
                        <Link to={`/products/${p.id}`} className="a-btn a-btn--ghost a-btn--sm">
                          <span>{can('content.write') ? 'Edit' : 'View'}</span>
                        </Link>
                        {can('content.write') && (
                          <Button size="sm" variant="ghost" icon="copy" aria-label={`Duplicate ${p.name}`} title="Duplicate" loading={working === p.id} onClick={() => void duplicate(p)} />
                        )}
                        {can('content.publish') && (
                          <Button size="sm" variant="ghost" icon="trash" aria-label={`Delete ${p.name}`} title="Delete" onClick={() => void remove(p)} />
                        )}
                      </span>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
