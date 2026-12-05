import { useState } from 'react';
import { Link } from 'react-router';
import { del, errorMessage } from '../api';
import { useAuth } from '../auth';
import { useLoad } from '../hooks';
import { Icon } from '../icons';
import { Button, Empty, LangDots, LoadError, PageHeader, Skeleton, StatusBadge, useFeedback } from '../ui';

interface NewsRow {
  id: number;
  slug: string;
  status: string;
  has_changes: number;
  updated_at: string;
  published_on: string;
  author: string;
  category: 'guide' | 'update';
  is_demo: number;
  name: string | null;
  langs: string | null;
  thumb: string | null;
}

const CATEGORY: Record<string, string> = { guide: 'Guide', update: 'Update' };

function formatDay(iso: string): string {
  const d = new Date(`${iso}T00:00:00`);
  return Number.isNaN(d.getTime()) ? iso : d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
}

export default function News() {
  const { can } = useAuth();
  const { toast, confirm } = useFeedback();
  const { data, error, loading, reload } = useLoad<{ items: NewsRow[] }>('/admin/news');
  const [q, setQ] = useState('');
  const [status, setStatus] = useState('');
  const items = data?.items ?? [];
  const filtered = items.filter((n) => {
    if (status && n.status !== status) return false;
    if (q && !`${n.name} ${n.slug} ${n.author}`.toLowerCase().includes(q.toLowerCase())) return false;
    return true;
  });

  const remove = async (n: NewsRow) => {
    const ok = await confirm({
      title: `Delete “${n.name || n.slug}”?`,
      message: `${n.status === 'published' ? 'It is removed from the website immediately. ' : ''}The article and its version history are deleted permanently. To hide it but keep it, archive it instead.`,
      confirmLabel: 'Delete article',
      danger: true,
    });
    if (!ok) return;
    try {
      await del(`/admin/news/${n.id}`);
      toast('success', 'Article deleted.');
      reload();
    } catch (e) {
      toast('error', errorMessage(e));
    }
  };

  return (
    <div className="a-page a-page--wide">
      <PageHeader
        title="News"
        description="Articles on the News page, newest first by publication date."
        actions={
          can('content.write') && (
            <Link to="/news/new" className="a-btn a-btn--primary a-btn--md">
              <Icon name="plus" />
              <span>New article</span>
            </Link>
          )
        }
      />

      <div className="a-toolbar">
        <input className="a-input" type="search" placeholder="Search articles" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search articles" />
        <select className="a-input a-select" value={status} onChange={(e) => setStatus(e.target.value)} aria-label="Filter by status">
          <option value="">All statuses</option>
          <option value="published">Published</option>
          <option value="draft">Draft</option>
          <option value="archived">Archived</option>
        </select>
        <span className="a-toolbar__count">
          {filtered.length} of {items.length}
        </span>
      </div>

      {error && !data ? (
        <LoadError message={error} onRetry={reload} />
      ) : loading && !data ? (
        <div className="a-panel"><div className="a-panel__body"><Skeleton rows={6} /></div></div>
      ) : items.length === 0 ? (
        <div className="a-panel">
          <Empty
            icon="news"
            title="No articles yet"
            text="Write the first article. It stays a draft until you publish it."
            action={can('content.write') && <Link to="/news/new" className="a-btn a-btn--primary a-btn--md"><span>New article</span></Link>}
          />
        </div>
      ) : filtered.length === 0 ? (
        <div className="a-panel">
          <Empty icon="seo" title="No articles match these filters" action={<Button onClick={() => { setQ(''); setStatus(''); }}>Clear filters</Button>} />
        </div>
      ) : (
        <div className="a-tablewrap">
          <table className="a-table a-table--stack">
            <thead>
              <tr>
                <th>Article</th>
                <th>Category</th>
                <th>Date</th>
                <th>Author</th>
                <th>Status</th>
                <th>Translations</th>
                <th className="a-col-actions"><span className="a-sr">Actions</span></th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((n) => (
                <tr key={n.id}>
                  <td>
                    <div className="a-cell-main">
                      <span className="a-thumb">{n.thumb ? <img src={n.thumb} alt="" loading="lazy" /> : <Icon name="news" />}</span>
                      <div>
                        <Link to={`/news/${n.id}`}>{n.name || 'Untitled article'}</Link>
                        <small>
                          /news/{n.slug}
                          {n.is_demo ? ' · sample content' : ''}
                        </small>
                      </div>
                    </div>
                  </td>
                  <td data-label="Category">{CATEGORY[n.category] ?? n.category}</td>
                  <td data-label="Date" className="a-num">{formatDay(n.published_on)}</td>
                  <td data-label="Author">{n.author || <span className="a-muted">—</span>}</td>
                  <td>
                    <span className="a-status">
                      <StatusBadge status={n.status} changes={n.has_changes} />
                      {!!n.is_demo && <span className="a-badge">Demo</span>}
                    </span>
                  </td>
                  <td><LangDots langs={n.langs} /></td>
                  <td className="a-col-actions">
                    <span className="a-row" style={{ justifyContent: 'flex-end', flexWrap: 'nowrap' }}>
                      <Link to={`/news/${n.id}`} className="a-btn a-btn--ghost a-btn--sm">
                        <span>{can('content.write') ? 'Edit' : 'View'}</span>
                      </Link>
                      {can('content.publish') && (
                        <Button size="sm" variant="ghost" icon="trash" aria-label={`Delete ${n.name}`} title="Delete" onClick={() => void remove(n)} />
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
