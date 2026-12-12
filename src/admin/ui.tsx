import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useId,
  useRef,
  useState,
  type ButtonHTMLAttributes,
  type InputHTMLAttributes,
  type ReactNode,
  type SelectHTMLAttributes,
  type TextareaHTMLAttributes,
} from 'react';
import { createPortal } from 'react-dom';
import { LANGS, type Lang, type Status } from '../../shared/types';
import { adminLang, adminLocale, msg, tr, useT } from './i18n';
import { Icon, type IconName } from './icons';

export function cx(...parts: Array<string | false | null | undefined>): string {
  return parts.filter(Boolean).join(' ');
}

/* ------------------------------------------------------------------ buttons */

type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: 'primary' | 'secondary' | 'ghost' | 'danger';
  size?: 'sm' | 'md';
  icon?: IconName;
  loading?: boolean;
};

export function Button({ variant = 'secondary', size = 'md', icon, loading, children, className, disabled, ...rest }: ButtonProps) {
  return (
    <button
      type="button"
      className={cx('a-btn', `a-btn--${variant}`, `a-btn--${size}`, !children && 'a-btn--icon', loading && 'is-loading', className)}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      {...rest}
    >
      {loading ? <span className="a-spinner" aria-hidden="true" /> : icon && <Icon name={icon} size={size === 'sm' ? 16 : 18} />}
      {children && <span>{children}</span>}
    </button>
  );
}

/* ------------------------------------------------------------------ form fields */

interface FieldShell {
  label: ReactNode;
  hint?: ReactNode;
  error?: string;
  /** Characters used / recommended maximum (SEO fields). */
  counter?: { value: string; max: number };
  className?: string;
}

function Shell({ id, label, hint, error, counter, className, children }: FieldShell & { id: string; children: ReactNode }) {
  return (
    <div className={cx('a-field', error && 'has-error', className)}>
      <div className="a-field__top">
        <label htmlFor={id}>{label}</label>
        {counter && (
          <span className={cx('a-field__count', counter.value.length > counter.max && 'is-over')}>
            {counter.value.length}/{counter.max}
          </span>
        )}
      </div>
      {children}
      {error ? (
        <p className="a-field__error" id={`${id}-err`}>
          {error}
        </p>
      ) : (
        hint && <p className="a-field__hint">{hint}</p>
      )}
    </div>
  );
}

export function TextField({
  label,
  hint,
  error,
  counter,
  className,
  ...input
}: FieldShell & InputHTMLAttributes<HTMLInputElement>) {
  const id = useId();
  return (
    <Shell id={id} label={label} hint={hint} error={error} counter={counter} className={className}>
      <input id={id} className="a-input" aria-invalid={error ? true : undefined} aria-describedby={error ? `${id}-err` : undefined} {...input} />
    </Shell>
  );
}

export function TextArea({
  label,
  hint,
  error,
  counter,
  className,
  ...input
}: FieldShell & TextareaHTMLAttributes<HTMLTextAreaElement>) {
  const id = useId();
  return (
    <Shell id={id} label={label} hint={hint} error={error} counter={counter} className={className}>
      <textarea id={id} className="a-input a-textarea" aria-invalid={error ? true : undefined} {...input} />
    </Shell>
  );
}

export function SelectField({
  label,
  hint,
  error,
  className,
  children,
  ...input
}: FieldShell & SelectHTMLAttributes<HTMLSelectElement>) {
  const id = useId();
  return (
    <Shell id={id} label={label} hint={hint} error={error} className={className}>
      <select id={id} className="a-input a-select" aria-invalid={error ? true : undefined} {...input}>
        {children}
      </select>
    </Shell>
  );
}

export function Toggle({
  label,
  hint,
  checked,
  onChange,
  disabled,
}: {
  label: ReactNode;
  hint?: ReactNode;
  checked: boolean;
  onChange: (value: boolean) => void;
  disabled?: boolean;
}) {
  const id = useId();
  return (
    <div className="a-toggle">
      <button
        id={id}
        type="button"
        role="switch"
        aria-checked={checked}
        className="a-toggle__switch"
        disabled={disabled}
        onClick={() => onChange(!checked)}
      >
        <span />
      </button>
      <label htmlFor={id} className="a-toggle__text">
        <span>{label}</span>
        {hint && <small>{hint}</small>}
      </label>
    </div>
  );
}

/* ------------------------------------------------------------------ language tabs */

export const LANG_LABELS: Record<Lang, string> = { en: 'English', ru: 'Русский', uz: 'Oʻzbekcha' };

/**
 * EN / RU / UZ switch for translated fields. `complete` marks which languages have their
 * required text filled in, so missing translations are visible before publishing.
 */
export function LangTabs({ value, onChange, complete }: { value: Lang; onChange: (lang: Lang) => void; complete?: Partial<Record<Lang, boolean>> }) {
  const { t } = useT();
  return (
    <div className="a-langtabs" role="tablist" aria-label={t('Language')}>
      {LANGS.map((lang) => {
        const done = complete?.[lang];
        return (
          <button
            key={lang}
            type="button"
            role="tab"
            aria-selected={value === lang}
            className="a-langtabs__tab"
            onClick={() => onChange(lang)}
            title={done === false ? t('{lang}: required text missing', { lang: LANG_LABELS[lang] }) : LANG_LABELS[lang]}
          >
            {lang.toUpperCase()}
            {complete && <i className={cx('a-dot', done ? 'a-dot--ok' : 'a-dot--missing')} aria-label={done ? t('complete') : t('incomplete')} />}
          </button>
        );
      })}
    </div>
  );
}

/** Completion dots for list rows: "en:1,ru:0,uz:1" from the server. */
export function LangDots({ langs }: { langs: string | null | undefined }) {
  const { t } = useT();
  const map = Object.fromEntries((langs ?? '').split(',').map((part) => part.split(':')));
  return (
    <span className="a-langdots">
      {LANGS.map((lang) => (
        <span key={lang} className={cx('a-langdots__item', map[lang] === '1' ? 'is-ok' : 'is-missing')} title={map[lang] === '1' ? t('{lang}: translated', { lang: LANG_LABELS[lang] }) : t('{lang}: missing', { lang: LANG_LABELS[lang] })}>
          {lang.toUpperCase()}
        </span>
      ))}
    </span>
  );
}

/* ------------------------------------------------------------------ status */

const STATUS_LABEL: Record<Status, string> = { draft: msg('Draft'), published: msg('Published'), archived: msg('Archived') };

export function StatusBadge({ status, changes }: { status: string; changes?: number | boolean }) {
  const { t } = useT();
  const s = (status in STATUS_LABEL ? status : 'draft') as Status;
  return (
    <span className="a-status">
      <span className={cx('a-badge', `a-badge--${s}`)}>{t(STATUS_LABEL[s])}</span>
      {s === 'published' && !!changes && <span className="a-badge a-badge--changes">{t('Unpublished changes')}</span>}
    </span>
  );
}

/* ------------------------------------------------------------------ layout helpers */

export function PageHeader({ title, description, actions, back }: { title: ReactNode; description?: ReactNode; actions?: ReactNode; back?: ReactNode }) {
  return (
    <header className="a-pagehead">
      <div className="a-pagehead__main">
        {back}
        <h1>{title}</h1>
        {description && <p>{description}</p>}
      </div>
      {actions && <div className="a-pagehead__actions">{actions}</div>}
    </header>
  );
}

export function Panel({ title, description, actions, children, className }: { title?: ReactNode; description?: ReactNode; actions?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <section className={cx('a-panel', className)}>
      {(title || actions) && (
        <header className="a-panel__head">
          <div>
            {title && <h2>{title}</h2>}
            {description && <p>{description}</p>}
          </div>
          {actions}
        </header>
      )}
      <div className="a-panel__body">{children}</div>
    </section>
  );
}

export function Empty({ icon = 'products', title, text, action }: { icon?: IconName; title: string; text?: string; action?: ReactNode }) {
  return (
    <div className="a-empty">
      <Icon name={icon} size={28} />
      <h3>{title}</h3>
      {text && <p>{text}</p>}
      {action}
    </div>
  );
}

export function Skeleton({ rows = 5 }: { rows?: number }) {
  const { t } = useT();
  return (
    <div className="a-skeleton" aria-busy="true" aria-label={t('Loading')}>
      {Array.from({ length: rows }, (_, i) => (
        <span key={i} style={{ width: `${92 - ((i * 17) % 40)}%` }} />
      ))}
    </div>
  );
}

export function LoadError({ message, onRetry }: { message: string; onRetry: () => void }) {
  const { t } = useT();
  return (
    <div className="a-loaderror" role="alert">
      <Icon name="alert" />
      <p>{message}</p>
      <Button size="sm" icon="refresh" onClick={onRetry}>
        {t('Try again')}
      </Button>
    </div>
  );
}

/* ------------------------------------------------------------------ dates */

const UZ_MONTHS = ['yan', 'fev', 'mar', 'apr', 'may', 'iyn', 'iyl', 'avg', 'sen', 'okt', 'noy', 'dek'];

export function formatDateTime(iso: string | null | undefined): string {
  if (!iso) return '—';
  const d = new Date(iso.includes('T') ? iso : `${iso.replace(' ', 'T')}Z`);
  if (Number.isNaN(d.getTime())) return iso;
  // Browsers carry no Uzbek month names (the month comes out as "M12"), so Uzbek dates are written out here.
  if (adminLang() === 'uz') {
    const p = (n: number) => String(n).padStart(2, '0');
    return `${d.getDate()}-${UZ_MONTHS[d.getMonth()]}, ${d.getFullYear()}, ${p(d.getHours())}:${p(d.getMinutes())}`;
  }
  return d.toLocaleString(adminLocale(), { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });
}

export function timeAgo(iso: string | null | undefined): string {
  if (!iso) return '—';
  const d = new Date(iso.includes('T') ? iso : `${iso.replace(' ', 'T')}Z`);
  const s = Math.round((Date.now() - d.getTime()) / 1000);
  if (s < 45) return tr('just now');
  if (s < 3600) return tr('{n} min ago', { n: Math.round(s / 60) });
  if (s < 86400) return tr('{n} h ago', { n: Math.round(s / 3600) });
  if (s < 86400 * 7) return tr('{n} d ago', { n: Math.round(s / 86400) });
  return formatDateTime(iso);
}

/* ------------------------------------------------------------------ modal */

export function Modal({
  open,
  title,
  onClose,
  children,
  footer,
  size = 'md',
}: {
  open: boolean;
  title: ReactNode;
  onClose: () => void;
  children: ReactNode;
  footer?: ReactNode;
  size?: 'sm' | 'md' | 'lg' | 'full';
}) {
  const { t } = useT();
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (open && !el.open) el.showModal();
    if (!open && el.open) el.close();
  }, [open]);
  if (!open) return null;
  return createPortal(
    <dialog
      ref={ref}
      className={cx('a-modal', `a-modal--${size}`)}
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      onClick={(e) => e.target === e.currentTarget && onClose()}
    >
      <div className="a-modal__box">
        <header className="a-modal__head">
          <h2>{title}</h2>
          <Button variant="ghost" size="sm" icon="close" aria-label={t('Close')} onClick={onClose} />
        </header>
        <div className="a-modal__body">{children}</div>
        {footer && <footer className="a-modal__foot">{footer}</footer>}
      </div>
    </dialog>,
    document.body,
  );
}

/* ------------------------------------------------------------------ toasts + confirm */

type Toast = { id: number; kind: 'success' | 'error' | 'info'; text: string };
interface ConfirmOptions {
  title: string;
  message?: ReactNode;
  confirmLabel?: string;
  danger?: boolean;
}
interface FeedbackValue {
  toast: (kind: Toast['kind'], text: string) => void;
  confirm: (options: ConfirmOptions) => Promise<boolean>;
}

const FeedbackContext = createContext<FeedbackValue | null>(null);

export function FeedbackProvider({ children }: { children: ReactNode }) {
  const { t } = useT();
  const [toasts, setToasts] = useState<Toast[]>([]);
  const [pending, setPending] = useState<(ConfirmOptions & { resolve: (v: boolean) => void }) | null>(null);
  const counter = useRef(0);

  const toast = useCallback((kind: Toast['kind'], text: string) => {
    const id = ++counter.current;
    setToasts((list) => [...list.slice(-3), { id, kind, text }]);
    window.setTimeout(() => setToasts((list) => list.filter((t) => t.id !== id)), kind === 'error' ? 7000 : 4000);
  }, []);

  const confirm = useCallback(
    (options: ConfirmOptions) => new Promise<boolean>((resolve) => setPending({ ...options, resolve })),
    [],
  );

  const close = (result: boolean) => {
    pending?.resolve(result);
    setPending(null);
  };

  return (
    <FeedbackContext.Provider value={{ toast, confirm }}>
      {children}
      <div className="a-toasts" role="status" aria-live="polite">
        {toasts.map((item) => (
          <div key={item.id} className={cx('a-toast', `a-toast--${item.kind}`)}>
            <Icon name={item.kind === 'error' ? 'alert' : item.kind === 'success' ? 'check' : 'inquiries'} />
            <span>{item.text}</span>
            <button type="button" aria-label={t('Dismiss')} onClick={() => setToasts((list) => list.filter((x) => x.id !== item.id))}>
              <Icon name="close" size={14} />
            </button>
          </div>
        ))}
      </div>
      <Modal
        open={!!pending}
        title={pending?.title ?? ''}
        size="sm"
        onClose={() => close(false)}
        footer={
          <>
            <Button onClick={() => close(false)}>{t('Cancel')}</Button>
            <Button variant={pending?.danger ? 'danger' : 'primary'} onClick={() => close(true)} autoFocus>
              {pending?.confirmLabel ?? t('Confirm')}
            </Button>
          </>
        }
      >
        {pending?.message && <div className="a-confirm__text">{pending.message}</div>}
      </Modal>
    </FeedbackContext.Provider>
  );
}

export function useFeedback(): FeedbackValue {
  const ctx = useContext(FeedbackContext);
  if (!ctx) throw new Error('useFeedback must be used inside <FeedbackProvider>');
  return ctx;
}
