import { useEffect, useState, type FormEvent } from 'react';
import { Link, useNavigate, useParams } from 'react-router';
import { INQUIRY_STATUSES, type InquiryStatus } from '../../../shared/types';
import { del, errorMessage, get, patch, post } from '../api';
import { useAuth } from '../auth';
import { useLoad } from '../hooks';
import { msg, useT } from '../i18n';
import { Icon } from '../icons';
import { useLive, useLiveEvent } from '../live';
import { Button, cx, Empty, formatDateTime, LoadError, PageHeader, Panel, Skeleton, TextArea, timeAgo, useFeedback } from '../ui';

interface InquiryRow {
  id: number;
  full_name: string;
  company: string;
  phone: string;
  email: string;
  product_label: string;
  status: InquiryStatus;
  read_at: string | null;
  created_at: string;
  notes: number;
}
interface Inquiry extends InquiryRow {
  product_slug: string;
  message: string;
  lang: string;
  updated_at?: string;
}
interface Note {
  id: number;
  body: string;
  created_at: string;
  author: string | null;
}

const STATUS_LABELS: Record<InquiryStatus, string> = {
  new: msg('New'),
  in_progress: msg('In progress'),
  contacted: msg('Contacted'),
  completed: msg('Completed'),
  archived: msg('Archived'),
};

/** Toast shown after the status changes, one whole sentence per status. */
const STATUS_TOASTS: Record<InquiryStatus, string> = {
  new: msg('Marked as new.'),
  in_progress: msg('Marked as in progress.'),
  contacted: msg('Marked as contacted.'),
  completed: msg('Marked as completed.'),
  archived: msg('Marked as archived.'),
};

/** Language of the website the request was sent from; same names as LANG_LABELS in ui.tsx. */
const SITE_LANG_LABELS: Record<string, string> = {
  en: msg('English'),
  ru: msg('Русский'),
  uz: msg('Oʻzbekcha'),
};

const FILTERS: [string, string][] = [
  ['', msg('All')],
  ['open', msg('Open')],
  ...INQUIRY_STATUSES.map((s) => [s, STATUS_LABELS[s]] as [string, string]),
];

export default function Inquiries() {
  const { t } = useT();
  const { id } = useParams();
  const selected = id ? Number(id) : null;
  const { setUnread } = useLive();
  const [status, setStatus] = useState('open');
  const [q, setQ] = useState('');
  const [query, setQuery] = useState('');
  const [sort, setSort] = useState<'newest' | 'oldest'>('newest');

  // Debounce the search box so each keystroke does not hit the server.
  useEffect(() => {
    const timer = window.setTimeout(() => setQuery(q.trim()), 250);
    return () => window.clearTimeout(timer);
  }, [q]);

  const params = new URLSearchParams();
  if (status) params.set('status', status);
  if (query) params.set('q', query);
  if (sort === 'oldest') params.set('sort', 'oldest');
  const list = useLoad<{ items: InquiryRow[]; unread: number }>(`/admin/inquiries?${params}`);

  useEffect(() => {
    if (list.data) setUnread(list.data.unread);
  }, [list.data, setUnread]);

  useLiveEvent('inquiry', list.reload);
  useLiveEvent('inquiry-updated', list.reload);

  const items = list.data?.items ?? [];

  return (
    <div className="a-page a-page--wide">
      <PageHeader title={t('Inquiries')} description={t('Requests sent from the website’s request form. New ones appear here instantly.')} />

      <div className={cx('a-inbox', !!selected && 'has-selection')}>
        <div>
          <div className="a-toolbar">
            <input className="a-input" type="search" placeholder={t('Search name, company, phone, message')} aria-label={t('Search inquiries')} value={q} onChange={(e) => setQ(e.target.value)} />
            <select className="a-input a-select" aria-label={t('Filter by status')} value={status} onChange={(e) => setStatus(e.target.value)}>
              {FILTERS.map(([value, label]) => (
                <option key={value} value={value}>
                  {t(label)}
                </option>
              ))}
            </select>
            <select className="a-input a-select" aria-label={t('Sort')} value={sort} onChange={(e) => setSort(e.target.value as 'newest' | 'oldest')}>
              <option value="newest">{t('Newest first')}</option>
              <option value="oldest">{t('Oldest first')}</option>
            </select>
          </div>
          <div className="a-inbox__list">
            {list.error && !list.data ? (
              <div className="a-panel__body">
                <LoadError message={t(list.error)} onRetry={list.reload} />
              </div>
            ) : !list.data ? (
              <div className="a-panel__body">
                <Skeleton rows={8} />
              </div>
            ) : items.length === 0 ? (
              <Empty
                icon="inquiries"
                title={query || status ? t('No inquiries match') : t('No inquiries yet')}
                text={query || status ? t('Try another filter or search.') : t('When a visitor sends the request form, the request appears here.')}
              />
            ) : (
              items.map((item) => (
                <Link
                  key={item.id}
                  to={`/inquiries/${item.id}`}
                  className={cx('a-inbox__item', item.id === selected && 'is-active', !item.read_at && 'is-unread')}
                  aria-current={item.id === selected ? 'true' : undefined}
                >
                  <span className="a-inbox__row">
                    <span className="a-inbox__name">{item.full_name}</span>
                    <time className="a-muted" style={{ fontSize: '0.75rem', whiteSpace: 'nowrap' }} dateTime={item.created_at}>
                      {timeAgo(item.created_at)}
                    </time>
                  </span>
                  <span className="a-inbox__row">
                    <span className="a-inbox__sub">
                      {item.company} · {item.product_label}
                    </span>
                    <span className={`a-badge a-badge--${item.status}`}>{t(STATUS_LABELS[item.status])}</span>
                  </span>
                </Link>
              ))
            )}
          </div>
        </div>

        <div className="a-inbox__detail">
          {selected ? (
            <InquiryDetail key={selected} id={selected} onChanged={list.reload} />
          ) : (
            <div className="a-panel">
              <Empty icon="inquiries" title={t('Select an inquiry')} text={t('Choose a request on the left to read it, change its status and add internal notes.')} />
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

function InquiryDetail({ id, onChanged }: { id: number; onChanged: () => void }) {
  const { t } = useT();
  const { can } = useAuth();
  const { toast, confirm } = useFeedback();
  const { setUnread } = useLive();
  const navigate = useNavigate();
  const [data, setData] = useState<{ inquiry: Inquiry; notes: Note[] } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState<null | 'status' | 'note' | 'delete' | 'unread'>(null);
  const [gone, setGone] = useState(false);
  const writable = can('inquiries.write');

  const load = async () => {
    try {
      const d = await get<{ inquiry: Inquiry; notes: Note[]; unread: number }>(`/admin/inquiries/${id}`);
      setData({ inquiry: d.inquiry, notes: d.notes });
      setUnread(d.unread);
      setError(null);
    } catch (e) {
      setError(errorMessage(e));
    }
  };

  useEffect(() => {
    void load().then(onChanged);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);

  // A colleague changed or deleted this inquiry: show their change.
  useLiveEvent('inquiry-updated', (event) => {
    if (Number(event.id) !== id || busy) return;
    if (event.deleted) setGone(true);
    else void load();
  });

  if (gone) {
    return (
      <div className="a-panel">
        <Empty icon="trash" title={t('This inquiry was deleted')} text={t('Another administrator removed it.')} action={<Link to="/inquiries" className="a-btn a-btn--secondary a-btn--md"><span>{t('Back to inquiries')}</span></Link>} />
      </div>
    );
  }
  if (error && !data) return <LoadError message={t(error)} onRetry={() => void load()} />;
  if (!data) {
    return (
      <div className="a-panel">
        <div className="a-panel__body">
          <Skeleton rows={8} />
        </div>
      </div>
    );
  }
  const { inquiry, notes } = data;

  const changeStatus = async (next: InquiryStatus) => {
    setBusy('status');
    try {
      const res = await patch<{ unread: number }>(`/admin/inquiries/${id}`, { status: next });
      setUnread(res.unread);
      setData((d) => d && { ...d, inquiry: { ...d.inquiry, status: next } });
      toast('success', t(STATUS_TOASTS[next]));
      onChanged();
    } catch (e) {
      toast('error', t(errorMessage(e)));
    } finally {
      setBusy(null);
    }
  };

  const markUnread = async () => {
    setBusy('unread');
    try {
      const res = await patch<{ unread: number }>(`/admin/inquiries/${id}`, { read: false });
      setUnread(res.unread);
      toast('success', t('Marked as unread.'));
      onChanged();
      navigate('/inquiries');
    } catch (e) {
      toast('error', t(errorMessage(e)));
    } finally {
      setBusy(null);
    }
  };

  const addNote = async (e: FormEvent) => {
    e.preventDefault();
    if (!note.trim()) return;
    setBusy('note');
    try {
      const res = await post<{ notes: Note[] }>(`/admin/inquiries/${id}/notes`, { body: note });
      setData((d) => d && { ...d, notes: res.notes });
      setNote('');
      onChanged();
    } catch (err) {
      toast('error', t(errorMessage(err)));
    } finally {
      setBusy(null);
    }
  };

  const remove = async () => {
    const ok = await confirm({
      title: t('Delete the inquiry from {name}?', { name: inquiry.full_name }),
      message: t('The request and its internal notes are deleted permanently. To keep it out of the way instead, set its status to Archived.'),
      confirmLabel: t('Delete inquiry'),
      danger: true,
    });
    if (!ok) return;
    setBusy('delete');
    try {
      const res = await del<{ unread: number }>(`/admin/inquiries/${id}`);
      setUnread(res.unread);
      toast('success', t('Inquiry deleted.'));
      onChanged();
      navigate('/inquiries');
    } catch (e) {
      toast('error', t(errorMessage(e)));
      setBusy(null);
    }
  };

  const telHref = `tel:${inquiry.phone.replace(/[^\d+]/g, '')}`;

  return (
    <div className="a-stack">
      <Panel
        title={inquiry.full_name}
        description={inquiry.company ? t('{company} · received {time}', { company: inquiry.company, time: formatDateTime(inquiry.created_at) }) : t('Received {time}', { time: formatDateTime(inquiry.created_at) })}
        actions={
          <Link to="/inquiries" className="a-btn a-btn--ghost a-btn--sm">
            <Icon name="back" size={16} />
            <span>{t('All')}</span>
          </Link>
        }
      >
        <div className="a-inquiry a-stack">
          <div className="a-row">
            {writable ? (
              <label className="a-row" style={{ gap: '0.5rem' }}>
                <span className="a-field__label">{t('Status')}</span>
                <select
                  className="a-input a-select"
                  style={{ width: 'auto', minHeight: 34 }}
                  value={inquiry.status}
                  disabled={busy === 'status'}
                  onChange={(e) => void changeStatus(e.target.value as InquiryStatus)}
                >
                  {INQUIRY_STATUSES.map((s) => (
                    <option key={s} value={s}>
                      {t(STATUS_LABELS[s])}
                    </option>
                  ))}
                </select>
              </label>
            ) : (
              <span className={`a-badge a-badge--${inquiry.status}`}>{t(STATUS_LABELS[inquiry.status])}</span>
            )}
            {writable && (
              <span className="a-row" style={{ marginLeft: 'auto' }}>
                <Button size="sm" variant="ghost" loading={busy === 'unread'} onClick={() => void markUnread()}>
                  {t('Mark as unread')}
                </Button>
                <Button size="sm" variant="ghost" icon="trash" loading={busy === 'delete'} onClick={() => void remove()}>
                  {t('Delete')}
                </Button>
              </span>
            )}
          </div>

          <dl>
            <dt>{t('Phone')}</dt>
            <dd>
              <a className="a-link" href={telHref}>
                {inquiry.phone}
              </a>
            </dd>
            <dt>{t('Email')}</dt>
            <dd>
              {inquiry.email ? (
                <a className="a-link" href={`mailto:${inquiry.email}`}>
                  {inquiry.email}
                </a>
              ) : (
                <span className="a-muted">{t('Not given')}</span>
              )}
            </dd>
            <dt>{t('Company')}</dt>
            <dd>{inquiry.company}</dd>
            <dt>{t('Product')}</dt>
            <dd>{inquiry.product_label}</dd>
            <dt>{t('Site language')}</dt>
            <dd>{SITE_LANG_LABELS[inquiry.lang] ? t(SITE_LANG_LABELS[inquiry.lang]) : inquiry.lang}</dd>
            <dt>{t('Read')}</dt>
            <dd>{inquiry.read_at ? formatDateTime(inquiry.read_at) : t('Not yet')}</dd>
          </dl>

          <div>
            <p className="a-field__label" style={{ marginBottom: '0.4rem' }}>
              {t('Message')}
            </p>
            <p className="a-inquiry__message">{inquiry.message}</p>
          </div>
        </div>
      </Panel>

      <Panel title={t('Internal notes')} description={t('Visible only to the team in this admin panel.')}>
        <div className="a-stack">
          {notes.length === 0 ? (
            <p className="a-muted">{t('No notes yet.')}</p>
          ) : (
            <ul className="a-notes">
              {notes.map((n) => (
                <li key={n.id} className="a-note">
                  <p>{n.body}</p>
                  <small>
                    {n.author ?? t('Former user')} · {formatDateTime(n.created_at)}
                  </small>
                </li>
              ))}
            </ul>
          )}
          {writable && (
            <form className="a-stack" onSubmit={addNote}>
              <TextArea label={t('Add a note')} rows={3} maxLength={4000} value={note} placeholder={t('e.g. Called back, sending a quote for 12 t of 108 × 4 on Monday.')} onChange={(e) => setNote(e.target.value)} />
              <div>
                <Button type="submit" icon="note" loading={busy === 'note'} disabled={!note.trim()}>
                  {t('Add note')}
                </Button>
              </div>
            </form>
          )}
        </div>
      </Panel>
    </div>
  );
}
