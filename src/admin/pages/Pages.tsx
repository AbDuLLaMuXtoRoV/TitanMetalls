import { Link } from 'react-router';
import { useAuth } from '../auth';
import { useLoad } from '../hooks';
import { useT } from '../i18n';
import { Icon } from '../icons';
import { LoadError, PageHeader, Skeleton, StatusBadge, timeAgo } from '../ui';

interface PageRow {
  key: string;
  name: string;
  description: string;
  path: string | null;
  status: string;
  has_changes: number;
  updated_at: string;
  fields: number;
  edited: number;
}

export default function Pages() {
  const { can } = useAuth();
  const { t } = useT();
  const { data, error, loading, reload } = useLoad<{ items: PageRow[] }>('/admin/pages');
  const items = data?.items ?? [];

  return (
    <div className="a-page">
      <PageHeader
        title={t('Pages')}
        description={t('Every text of the website, page by page, in English, Russian and Uzbek. Changes are saved as a draft and go live when you publish.')}
      />

      {error && !data ? (
        <LoadError message={error} onRetry={reload} />
      ) : loading && !data ? (
        <div className="a-panel"><div className="a-panel__body"><Skeleton rows={8} /></div></div>
      ) : (
        <div className="a-tablewrap">
          <table className="a-table a-table--stack">
            <thead>
              <tr>
                <th>{t('Page')}</th>
                <th>{t('Status')}</th>
                <th>{t('Texts')}</th>
                <th>{t('Updated')}</th>
                <th className="a-col-actions"><span className="a-sr">{t('Actions')}</span></th>
              </tr>
            </thead>
            <tbody>
              {items.map((p) => (
                <tr key={p.key}>
                  <td>
                    <div className="a-cell-main">
                      <span className="a-thumb"><Icon name="pages" /></span>
                      <div>
                        <Link to={`/pages/${p.key}`}>{t(p.name)}</Link>
                        <small>{t(p.description)}</small>
                      </div>
                    </div>
                  </td>
                  <td><StatusBadge status={p.status} changes={p.has_changes} /></td>
                  <td data-label={t('Texts')} className="a-num">
                    {p.fields}
                    {p.edited > 0 && <small className="a-muted"> · {t('{n} edited', { n: p.edited })}</small>}
                  </td>
                  <td data-label={t('Updated')} className="a-muted">{p.updated_at ? timeAgo(p.updated_at) : t('Original')}</td>
                  <td className="a-col-actions">
                    <span className="a-row" style={{ justifyContent: 'flex-end', flexWrap: 'nowrap' }}>
                      <Link to={`/pages/${p.key}`} className="a-btn a-btn--ghost a-btn--sm">
                        <span>{can('content.write') ? t('Edit') : t('View')}</span>
                      </Link>
                      {p.path && p.key !== 'not-found' && (
                        <a className="a-btn a-btn--ghost a-btn--sm a-btn--icon" href={p.path} target="_blank" rel="noopener noreferrer" aria-label={t('Open {name} on the website', { name: t(p.name) })} title={t('Open on the website')}>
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
