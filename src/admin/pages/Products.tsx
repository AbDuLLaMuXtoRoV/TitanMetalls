import { useState } from 'react';
import { Link } from 'react-router';
import { del, errorMessage, post } from '../api';
import { useAuth } from '../auth';
import { useLoad } from '../hooks';
import { useT } from '../i18n';
import { Icon } from '../icons';
import { Button, Empty, LangDots, LoadError, PageHeader, Skeleton, StatusBadge, timeAgo, useFeedback } from '../ui';

interface ProductRow {
  slug: string;
  name: string;
  group: string;
  groupLabel: string;
  status: string;
  has_changes: number;
  updated_at: string;
  hidden: boolean;
  builtIn: boolean;
  thumb: string | null;
  langs: string;
}

/** The catalogue: the product categories shown on the website, in their order. */
export default function Products() {
  const { t } = useT();
  const { can } = useAuth();
  const { toast, confirm } = useFeedback();
  const { data, error, loading, reload, setData } = useLoad<{ items: ProductRow[]; options: unknown }>('/admin/products');
  const [q, setQ] = useState('');
  const [working, setWorking] = useState<string | null>(null);

  const items = data?.items ?? [];
  const filtered = items.filter((p) => !q || `${p.name} ${p.slug} ${p.groupLabel} ${t(p.groupLabel)}`.toLowerCase().includes(q.toLowerCase()));
  const canOrder = can('content.publish');

  const move = async (index: number, dir: -1 | 1) => {
    if (!data) return;
    const next = [...items];
    const [row] = next.splice(index, 1);
    next.splice(index + dir, 0, row);
    setData({ ...data, items: next });
    try {
      await post('/admin/products/reorder', { slugs: next.map((p) => p.slug) });
      toast('success', t('Order saved. The catalogue on the website uses the new order.'));
    } catch (e) {
      toast('error', errorMessage(e));
      reload();
    }
  };

  const remove = async (p: ProductRow) => {
    const ok = await confirm({
      title: t('Delete “{name}”?', { name: p.name || p.slug }),
      message:
        p.status === 'published'
          ? t('It is removed from the website immediately. The product and its history are deleted permanently. To take it off the website but keep it, hide it instead.')
          : t('The product and its history are deleted permanently. To take it off the website but keep it, hide it instead.'),
      confirmLabel: t('Delete product'),
      danger: true,
    });
    if (!ok) return;
    setWorking(p.slug);
    try {
      await del(`/admin/products/${p.slug}`);
      toast('success', t('Product deleted.'));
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
        title={t('Products')}
        description={t('The product categories of the catalogue. Edit their texts, photograph and specifications, hide a category, change the order, or add a new one.')}
        actions={
          can('content.write') && (
            <Link to="/products/new" className="a-btn a-btn--primary a-btn--md">
              <Icon name="plus" />
              <span>{t('New product')}</span>
            </Link>
          )
        }
      />

      <div className="a-toolbar">
        <input className="a-input" type="search" placeholder={t('Search products')} value={q} onChange={(e) => setQ(e.target.value)} aria-label={t('Search products')} />
        <span className="a-toolbar__count">
          {t('{n} of {total}', { n: filtered.length, total: items.length })}
        </span>
      </div>

      {error && !data ? (
        <LoadError message={error} onRetry={reload} />
      ) : loading && !data ? (
        <div className="a-panel"><div className="a-panel__body"><Skeleton rows={9} /></div></div>
      ) : filtered.length === 0 ? (
        <div className="a-panel">
          <Empty icon="seo" title={t('No products match this search')} action={<Button onClick={() => setQ('')}>{t('Clear search')}</Button>} />
        </div>
      ) : (
        <div className="a-tablewrap">
          <table className="a-table a-table--stack">
            <thead>
              <tr>
                {canOrder && <th className="a-col-order">{t('Order')}</th>}
                <th>{t('Product')}</th>
                <th>{t('Group')}</th>
                <th>{t('Status')}</th>
                <th>{t('Translations')}</th>
                <th>{t('Updated')}</th>
                <th className="a-col-actions"><span className="a-sr">{t('Actions')}</span></th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((p) => {
                const index = items.indexOf(p);
                return (
                  <tr key={p.slug}>
                    {canOrder && (
                      <td className="a-col-order">
                        <span className="a-order">
                          <button type="button" aria-label={t('Move {name} up', { name: p.name })} disabled={!!q || index === 0} onClick={() => void move(index, -1)} title={q ? t('Clear the search to reorder') : t('Move up')}>
                            <Icon name="up" size={15} />
                          </button>
                          <button type="button" aria-label={t('Move {name} down', { name: p.name })} disabled={!!q || index === items.length - 1} onClick={() => void move(index, 1)} title={q ? t('Clear the search to reorder') : t('Move down')}>
                            <Icon name="down" size={15} />
                          </button>
                        </span>
                      </td>
                    )}
                    <td>
                      <div className="a-cell-main">
                        <span className="a-thumb">{p.thumb ? <img src={p.thumb} alt="" loading="lazy" /> : <Icon name="media" />}</span>
                        <div>
                          <Link to={`/products/${p.slug}`}>{p.name || t('Untitled product')}</Link>
                          <small>/products/{p.slug}</small>
                        </div>
                      </div>
                    </td>
                    <td data-label={t('Group')}>{t(p.groupLabel)}</td>
                    <td>
                      <span className="a-status">
                        <StatusBadge status={p.status} changes={p.has_changes} />
                        {p.hidden && <span className="a-badge a-badge--archived">{t('Hidden')}</span>}
                      </span>
                    </td>
                    <td><LangDots langs={p.langs} /></td>
                    <td data-label={t('Updated')} className="a-muted">{p.updated_at ? timeAgo(p.updated_at) : t('Original')}</td>
                    <td className="a-col-actions">
                      <span className="a-row" style={{ justifyContent: 'flex-end', flexWrap: 'nowrap' }}>
                        <Link to={`/products/${p.slug}`} className="a-btn a-btn--ghost a-btn--sm">
                          <span>{can('content.write') ? t('Edit') : t('View')}</span>
                        </Link>
                        {p.status === 'published' && !p.hidden && (
                          <a className="a-btn a-btn--ghost a-btn--sm a-btn--icon" href={`/products/${p.slug}`} target="_blank" rel="noopener noreferrer" aria-label={t('Open {name} on the website', { name: p.name })} title={t('Open on the website')}>
                            <Icon name="external" size={16} />
                          </a>
                        )}
                        {can('content.publish') && !p.builtIn && (
                          <Button size="sm" variant="ghost" icon="trash" aria-label={t('Delete {name}', { name: p.name })} title={t('Delete')} loading={working === p.slug} onClick={() => void remove(p)} />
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
