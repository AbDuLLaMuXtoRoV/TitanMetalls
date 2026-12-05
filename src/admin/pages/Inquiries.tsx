import { useEffect, useState, type FormEvent } from 'react';
import { Link, useNavigate, useParams } from 'react-router';
import { INQUIRY_STATUSES, type InquiryStatus } from '../../../shared/types';
import { del, errorMessage, get, patch, post } from '../api';
import { useAuth } from '../auth';
import { useLoad } from '../hooks';
import { Icon } from '../icons';
import { useLive, useLiveEvent } from '../live';
import { Button, cx, Empty, formatDateTime, LANG_LABELS, LoadError, PageHeader, Panel, Skeleton, TextArea, timeAgo, useFeedback } from '../ui';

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
  new: 'New',
  in_progress: 'In progress',
  contacted: 'Contacted',
  completed: 'Completed',
  archived: 'Archived',
};

const FILTERS: [string, string][] = [
  ['', 'All'],
  ['open', 'Open'],
  ...INQUIRY_STATUSES.map((s) => [s, STATUS_LABELS[s]] as [string, string]),
];

export default function Inquiries() {
  const { id } = useParams();
  const selected = id ? Number(id) : null;
  const { setUnread } = useLive();
  const [status, setStatus] = useState('open');
  const [q, setQ] = useState('');
  const [query, setQuery] = useState('');
  const [sort, setSort] = useState<'newest' | 'oldest'>('newest');

  // Debounce the search box so each keystroke does not hit the server.
  useEffect(() => {
    const t = window.setTimeout(() => setQuery(q.trim()), 250);
    return () => window.clearTimeout(t);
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
      <PageHeader title="Inquiries" description="Requests sent from the website contact form. New ones appear here instantly." />

      <div className={cx('a-inbox', !!selected && 'has-selection')}>
        <div>
          <div className="a-toolbar">
            <input className="a-input" type="search" placeholder="Search name, company, phone, message" aria-label="Search inquiries" value={q} onChange={(e) => setQ(e.target.value)} />
            <select className="a-input a-select" aria-label="Filter by status" value={status} onChange={(e) => setStatus(e.target.value)}>
              {FILTERS.map(([value, label]) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </select>
            <select className="a-input a-select" aria-label="Sort" value={sort} onChange={(e) => setSort(e.target.value as 'newest' | 'oldest')}>
              <option value="newest">Newest first</option>
              <option value="oldest">Oldest first</option>
            </select>
          </div>
          <div className="a-inbox__list">
            {list.error && !list.data ? (
              <div className="a-panel__body">
                <LoadError message={list.error} onRetry={list.reload} />
              </div>
            ) : !list.data ? (
              <div className="a-panel__body">
                <Skeleton rows={8} />
              </div>
            ) : items.length === 0 ? (
              <Empty
                icon="inquiries"
                title={query || status ? 'No inquiries match' : 'No inquiries yet'}
                text={query || status ? 'Try another filter or search.' : 'When a visitor sends the contact form, the request appears here.'}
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
                    <span className={`a-badge a-badge--${item.status}`}>{STATUS_LABELS[item.status]}</span>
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
              <Empty icon="inquiries" title="Select an inquiry" text="Choose a request on the left to read it, change its status and add internal notes." />
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

function InquiryDetail({ id, onChanged }: { id: number; onChanged: () => void }) {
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
        <Empty icon="trash" title="This inquiry was deleted" text="Another administrator removed it." action={<Link to="/inquiries" className="a-btn a-btn--secondary a-btn--md"><span>Back to inquiries</span></Link>} />
      </div>
    );
  }
  if (error && !data) return <LoadError message={error} onRetry={() => void load()} />;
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
      toast('success', `Marked as ${STATUS_LABELS[next].toLowerCase()}.`);
      onChanged();
    } catch (e) {
      toast('error', errorMessage(e));
    } finally {
      setBusy(null);
    }
  };

  const markUnread = async () => {
    setBusy('unread');
    try {
      const res = await patch<{ unread: number }>(`/admin/inquiries/${id}`, { read: false });
      setUnread(res.unread);
      toast('success', 'Marked as unread.');
      onChanged();
      navigate('/inquiries');
    } catch (e) {
      toast('error', errorMessage(e));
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
      toast('error', errorMessage(err));
    } finally {
      setBusy(null);
    }
  };

  const remove = async () => {
    const ok = await confirm({
      title: `Delete the inquiry from ${inquiry.full_name}?`,
      message: 'The request and its internal notes are deleted permanently. To keep it out of the way instead, set its status to Archived.',
      confirmLabel: 'Delete inquiry',
      danger: true,
    });
    if (!ok) return;
    setBusy('delete');
    try {
      const res = await del<{ unread: number }>(`/admin/inquiries/${id}`);
      setUnread(res.unread);
      toast('success', 'Inquiry deleted.');
      onChanged();
      navigate('/inquiries');
    } catch (e) {
      toast('error', errorMessage(e));
      setBusy(null);
    }
  };

  const telHref = `tel:${inquiry.phone.replace(/[^\d+]/g, '')}`;

  return (
    <div className="a-stack">
      <Panel
        title={inquiry.full_name}
        description={`${inquiry.company} · received ${formatDateTime(inquiry.created_at)}`}
        actions={
          <Link to="/inquiries" className="a-btn a-btn--ghost a-btn--sm">
            <Icon name="back" size={16} />
            <span>All</span>
          </Link>
        }
      >
        <div className="a-inquiry a-stack">
          <div className="a-row">
            {writable ? (
              <label className="a-row" style={{ gap: '0.5rem' }}>
                <span className="a-field__label">Status</span>
                <select
                  className="a-input a-select"
                  style={{ width: 'auto', minHeight: 34 }}
                  value={inquiry.status}
                  disabled={busy === 'status'}
                  onChange={(e) => void changeStatus(e.target.value as InquiryStatus)}
                >
                  {INQUIRY_STATUSES.map((s) => (
                    <option key={s} value={s}>
                      {STATUS_LABELS[s]}
                    </option>
                  ))}
                </select>
              </label>
            ) : (
              <span className={`a-badge a-badge--${inquiry.status}`}>{STATUS_LABELS[inquiry.status]}</span>
            )}
            {writable && (
              <span className="a-row" style={{ marginLeft: 'auto' }}>
                <Button size="sm" variant="ghost" loading={busy === 'unread'} onClick={() => void markUnread()}>
                  Mark as unread
                </Button>
                <Button size="sm" variant="ghost" icon="trash" loading={busy === 'delete'} onClick={() => void remove()}>
                  Delete
                </Button>
              </span>
            )}
          </div>

          <dl>
            <dt>Phone</dt>
            <dd>
              <a className="a-link" href={telHref}>
                {inquiry.phone}
              </a>
            </dd>
            <dt>Email</dt>
            <dd>
              {inquiry.email ? (
                <a className="a-link" href={`mailto:${inquiry.email}`}>
                  {inquiry.email}
                </a>
              ) : (
                <span className="a-muted">Not given</span>
              )}
            </dd>
            <dt>Company</dt>
            <dd>{inquiry.company}</dd>
            <dt>Product</dt>
            <dd>{inquiry.product_label}</dd>
            <dt>Site language</dt>
            <dd>{LANG_LABELS[inquiry.lang as keyof typeof LANG_LABELS] ?? inquiry.lang}</dd>
            <dt>Read</dt>
            <dd>{inquiry.read_at ? formatDateTime(inquiry.read_at) : 'Not yet'}</dd>
          </dl>

          <div>
            <p className="a-field__label" style={{ marginBottom: '0.4rem' }}>
              Message
            </p>
            <p className="a-inquiry__message">{inquiry.message}</p>
          </div>
        </div>
      </Panel>

      <Panel title="Internal notes" description="Visible only to the team in this admin panel.">
        <div className="a-stack">
          {notes.length === 0 ? (
            <p className="a-muted">No notes yet.</p>
          ) : (
            <ul className="a-notes">
              {notes.map((n) => (
                <li key={n.id} className="a-note">
                  <p>{n.body}</p>
                  <small>
                    {n.author ?? 'Former user'} · {formatDateTime(n.created_at)}
                  </small>
                </li>
              ))}
            </ul>
          )}
          {writable && (
            <form className="a-stack" onSubmit={addNote}>
              <TextArea label="Add a note" rows={3} maxLength={4000} value={note} placeholder="e.g. Called back, sending a quote for 12 t of 108 × 4 on Monday." onChange={(e) => setNote(e.target.value)} />
              <div>
                <Button type="submit" icon="note" loading={busy === 'note'} disabled={!note.trim()}>
                  Add note
                </Button>
              </div>
            </form>
          )}
        </div>
      </Panel>
    </div>
  );
}
