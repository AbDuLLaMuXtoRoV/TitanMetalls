import { useEffect, useId, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { CATEGORIES } from '../data/catalog';
import { SITE } from '../data/site';
import { useI18n, type Dictionary } from '../i18n';
import { cx } from '../lib/cx';
import { telegramLink } from '../lib/telegram';
import { submitQuote, type QuoteLine, type QuoteRequest, type SubmitResult, type Unit } from '../services/inquiry';
import { Button, ButtonAnchor } from './ui/Button';
import { CheckIcon, ChevronDown, CloseIcon, PlusIcon } from './ui/Icons';

type Line = QuoteLine & { id: number };
type Contact = Pick<QuoteRequest, 'fullName' | 'company' | 'phone' | 'email' | 'message'>;
type Errors = Record<string, string>;

const UNITS: Unit[] = ['t', 'm', 'pcs'];
const MAX_LINES = 10;
let nextId = 1;
const emptyLine = (): Line => ({ id: nextId++, category: '', product: '', quantity: '', unit: 't', specs: '' });
const EMPTY_CONTACT: Contact = { fullName: '', company: '', phone: '', email: '', message: '' };

function categoryName(t: Dictionary, slug: string): string {
  if (slug === 'other') return t.quote.categoryOther;
  return t.products[slug as keyof typeof t.products]?.name ?? slug;
}

/** Checks the form; returns field id → message. Every message comes from the active dictionary. */
function validate(t: Dictionary, lines: Line[], contact: Contact, uid: string): Errors {
  const errors: Errors = {};
  lines.forEach((line, i) => {
    if (!line.category) errors[`${uid}-l${i}-category`] = t.quote.errors.category;
  });
  if (contact.fullName.trim().length < 2) errors[`${uid}-fullName`] = t.quote.errors.fullName;
  const digits = contact.phone.replace(/\D/g, '');
  if (!/^[+\d\s()-]+$/.test(contact.phone.trim()) || digits.length < 9 || digits.length > 15) {
    errors[`${uid}-phone`] = t.quote.errors.phone;
  }
  if (contact.email.trim() && !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(contact.email.trim())) {
    errors[`${uid}-email`] = t.quote.errors.email;
  }
  return errors;
}

/** The request written out as plain text — for Telegram, the clipboard, or a phone call. */
function requestText(t: Dictionary, request: QuoteRequest): string {
  const r = t.quote.requestText;
  const rows = request.lines.map((line, i) => {
    const parts = [
      categoryName(t, line.category),
      line.product.trim(),
      line.quantity.trim() && `${line.quantity.trim()} ${t.quote.units[line.unit]}`,
      line.specs.trim(),
    ].filter(Boolean);
    return `${i + 1}. ${parts.join(' — ')}`;
  });
  const contact = [
    `${r.name}: ${request.fullName.trim()}`,
    request.company.trim() && `${r.company}: ${request.company.trim()}`,
    `${r.phone}: ${request.phone.trim()}`,
    request.email.trim() && `${r.email}: ${request.email.trim()}`,
    request.message.trim() && `${r.note}: ${request.message.trim()}`,
  ].filter(Boolean);
  return [r.heading, '', ...rows, '', ...contact].join('\n');
}

function Field({
  id,
  label,
  optional,
  error,
  children,
  className,
}: {
  id: string;
  label: string;
  optional?: boolean;
  error?: string;
  children: ReactNode;
  className?: string;
}) {
  const { t } = useI18n();
  return (
    <div className={cx('field', error && 'has-error', className)}>
      <label htmlFor={id} className="field__label">
        {label}
        {optional ? <span className="field__optional"> ({t.quote.optional})</span> : <span aria-hidden="true"> *</span>}
      </label>
      {children}
      {error && (
        <p className="field__error" id={`${id}-error`}>
          {error}
        </p>
      )}
    </div>
  );
}

/** Props an input needs to announce its own error. */
const errorProps = (id: string, errors: Errors) =>
  errors[id] ? { 'aria-invalid': true as const, 'aria-describedby': `${id}-error` } : {};

export function QuoteForm({ className }: { className?: string }) {
  const { t, lang } = useI18n();
  const q = t.quote;
  const uid = useId().replace(/:/g, '');
  const [lines, setLines] = useState<Line[]>(() => [emptyLine()]);
  const [contact, setContact] = useState<Contact>(EMPTY_CONTACT);
  const [errors, setErrors] = useState<Errors>({});
  const [attempted, setAttempted] = useState(false);
  const [status, setStatus] = useState<'idle' | 'sending' | 'failed'>('idle');
  const [done, setDone] = useState<{ request: QuoteRequest; result: SubmitResult } | null>(null);
  const summaryRef = useRef<HTMLDivElement>(null);
  const doneRef = useRef<HTMLDivElement>(null);

  // Product pages and the pipe selector link here with the request already started.
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const category = params.get('category') ?? '';
    const known = category === 'other' || CATEGORIES.some((c) => c.slug === category);
    const product = params.get('product') ?? '';
    if (!known && !product) return;
    const unit = params.get('unit');
    setLines([
      {
        ...emptyLine(),
        category: known ? category : '',
        product: product.slice(0, 200),
        specs: (params.get('spec') ?? '').slice(0, 300),
        quantity: (params.get('qty') ?? '').slice(0, 20),
        unit: unit === 'm' || unit === 'pcs' ? unit : 't',
      },
    ]);
  }, []);

  // After a failed attempt, errors follow the input as it is corrected.
  useEffect(() => {
    if (attempted) setErrors(validate(t, lines, contact, uid));
  }, [attempted, lines, contact, t, uid]);

  useEffect(() => {
    if (done) doneRef.current?.focus();
  }, [done]);

  const setLine = (index: number, patch: Partial<QuoteLine>) =>
    setLines((current) => current.map((line, i) => (i === index ? { ...line, ...patch } : line)));
  const setField = (key: keyof Contact, value: string) => setContact((c) => ({ ...c, [key]: value }));

  const onSubmit = async (event: FormEvent) => {
    event.preventDefault();
    const found = validate(t, lines, contact, uid);
    setAttempted(true);
    setErrors(found);
    if (Object.keys(found).length) {
      window.requestAnimationFrame(() => summaryRef.current?.focus());
      return;
    }
    const request: QuoteRequest = { ...contact, lines: lines.map(({ id: _id, ...line }) => line), lang };
    setStatus('sending');
    try {
      const result = await submitQuote(request);
      setDone({ request, result });
      setStatus('idle');
    } catch {
      setStatus('failed');
    }
  };

  const reset = () => {
    setLines([emptyLine()]);
    setContact(EMPTY_CONTACT);
    setErrors({});
    setAttempted(false);
    setDone(null);
  };

  if (done) return <QuoteDone ref={doneRef} request={done.request} result={done.result} onReset={reset} />;

  const errorList = Object.entries(errors);
  const id = (name: string) => `${uid}-${name}`;

  return (
    <form className={cx('qform', className)} noValidate onSubmit={onSubmit} aria-busy={status === 'sending'}>
      {attempted && errorList.length > 0 && (
        <div className="qform__summary" role="alert" tabIndex={-1} ref={summaryRef}>
          <p>{q.errors.summary}</p>
          <ul>
            {errorList.map(([fieldId, message]) => (
              <li key={fieldId}>
                <a
                  href={`#${fieldId}`}
                  onClick={(event) => {
                    event.preventDefault();
                    document.getElementById(fieldId)?.focus();
                  }}
                >
                  {message}
                </a>
              </li>
            ))}
          </ul>
        </div>
      )}

      <fieldset className="qform__set">
        <legend className="qform__legend">{q.productsTitle}</legend>
        <ol className="qform__lines">
          {lines.map((line, i) => (
            <li key={line.id} className="qline">
              {lines.length > 1 && (
                <div className="qline__head">
                  <span>{q.line.replace('{n}', String(i + 1))}</span>
                  <button
                    type="button"
                    className="qline__remove"
                    aria-label={q.removeLine.replace('{n}', String(i + 1))}
                    onClick={() => setLines((current) => current.filter((_, j) => j !== i))}
                  >
                    <CloseIcon />
                  </button>
                </div>
              )}
              <div className="qline__grid">
                <Field id={id(`l${i}-category`)} label={q.category} error={errors[id(`l${i}-category`)]}>
                  <div className="select">
                    <select
                      id={id(`l${i}-category`)}
                      value={line.category}
                      aria-required="true"
                      onChange={(event) => setLine(i, { category: event.target.value })}
                      {...errorProps(id(`l${i}-category`), errors)}
                    >
                      <option value="">{q.categoryPlaceholder}</option>
                      {CATEGORIES.map((c) => (
                        <option key={c.slug} value={c.slug}>
                          {categoryName(t, c.slug)}
                        </option>
                      ))}
                      <option value="other">{q.categoryOther}</option>
                    </select>
                    <ChevronDown />
                  </div>
                </Field>
                <Field id={id(`l${i}-product`)} label={q.productName} optional>
                  <input
                    id={id(`l${i}-product`)}
                    type="text"
                    maxLength={200}
                    placeholder={q.productPlaceholder}
                    value={line.product}
                    onChange={(event) => setLine(i, { product: event.target.value })}
                  />
                </Field>
                <Field id={id(`l${i}-qty`)} label={q.quantity} optional>
                  <div className="qty">
                    <input
                      id={id(`l${i}-qty`)}
                      type="text"
                      inputMode="decimal"
                      maxLength={20}
                      placeholder={q.quantityPlaceholder}
                      value={line.quantity}
                      onChange={(event) => setLine(i, { quantity: event.target.value })}
                    />
                    <div className="select select--unit">
                      <select aria-label={q.unit} value={line.unit} onChange={(event) => setLine(i, { unit: event.target.value as Unit })}>
                        {UNITS.map((u) => (
                          <option key={u} value={u}>
                            {q.units[u]}
                          </option>
                        ))}
                      </select>
                      <ChevronDown />
                    </div>
                  </div>
                </Field>
                <Field id={id(`l${i}-specs`)} label={q.specs} optional>
                  <input
                    id={id(`l${i}-specs`)}
                    type="text"
                    maxLength={300}
                    placeholder={q.specsPlaceholder}
                    value={line.specs}
                    onChange={(event) => setLine(i, { specs: event.target.value })}
                  />
                </Field>
              </div>
            </li>
          ))}
        </ol>
        {lines.length < MAX_LINES && (
          <button type="button" className="qform__add" onClick={() => setLines((current) => [...current, emptyLine()])}>
            <PlusIcon />
            {q.addLine}
          </button>
        )}
      </fieldset>

      <fieldset className="qform__set">
        <legend className="qform__legend">{q.contactTitle}</legend>
        <div className="qform__grid">
          <Field id={id('fullName')} label={q.fullName} error={errors[id('fullName')]}>
            <input
              id={id('fullName')}
              type="text"
              autoComplete="name"
              maxLength={120}
              aria-required="true"
              value={contact.fullName}
              onChange={(event) => setField('fullName', event.target.value)}
              {...errorProps(id('fullName'), errors)}
            />
          </Field>
          <Field id={id('company')} label={q.company} optional>
            <input
              id={id('company')}
              type="text"
              autoComplete="organization"
              maxLength={160}
              value={contact.company}
              onChange={(event) => setField('company', event.target.value)}
            />
          </Field>
          <Field id={id('phone')} label={q.phone} error={errors[id('phone')]}>
            <input
              id={id('phone')}
              type="tel"
              autoComplete="tel"
              inputMode="tel"
              maxLength={32}
              aria-required="true"
              placeholder={q.phonePlaceholder}
              value={contact.phone}
              onChange={(event) => setField('phone', event.target.value)}
              {...errorProps(id('phone'), errors)}
            />
          </Field>
          <Field id={id('email')} label={q.email} optional error={errors[id('email')]}>
            <input
              id={id('email')}
              type="email"
              autoComplete="email"
              maxLength={160}
              placeholder={q.emailPlaceholder}
              value={contact.email}
              onChange={(event) => setField('email', event.target.value)}
              {...errorProps(id('email'), errors)}
            />
          </Field>
          <Field id={id('message')} label={q.message} optional className="field--wide">
            <textarea
              id={id('message')}
              rows={4}
              maxLength={2000}
              placeholder={q.messagePlaceholder}
              value={contact.message}
              onChange={(event) => setField('message', event.target.value)}
            />
          </Field>
        </div>
      </fieldset>

      <div className="qform__submit">
        <Button type="submit" size="lg" disabled={status === 'sending'}>
          {status === 'sending' ? q.sending : q.submit}
        </Button>
        <p className="qform__consent">{q.consent}</p>
        {status === 'failed' && (
          <p className="qform__failed" role="alert">
            {q.errors.failed}
          </p>
        )}
      </div>
      <p className="visually-hidden" aria-live="polite">
        {status === 'sending' ? q.sending : ''}
      </p>
    </form>
  );
}

function QuoteDone({
  request,
  result,
  onReset,
  ref,
}: {
  request: QuoteRequest;
  result: SubmitResult;
  onReset: () => void;
  ref: React.Ref<HTMLDivElement>;
}) {
  const { t, plural } = useI18n();
  const s = t.quote.success;
  const sent = result.delivered;
  const text = requestText(t, request);
  const [copied, setCopied] = useState(false);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      const area = document.createElement('textarea');
      area.value = text;
      document.body.append(area);
      area.select();
      document.execCommand('copy');
      area.remove();
    }
    setCopied(true);
    window.setTimeout(() => setCopied(false), 2400);
  };

  return (
    <div className="qdone" ref={ref} tabIndex={-1} aria-labelledby="qdone-title">
      <CheckIcon className="qdone__check" />
      <h2 id="qdone-title" className="t-h3">
        {sent ? s.sentTitle : s.title}
      </h2>
      <p className="t-lead qdone__text">
        {(sent ? s.sentText : s.text)
          .replace('{name}', request.fullName.trim().split(/\s+/)[0])
          .replace('{count}', plural(s.products, request.lines.length))}
      </p>
      {sent && result.reference && (
        <p className="qdone__ref">
          {s.reference} <b>{result.reference}</b>
        </p>
      )}

      {!sent && (
        <div className="qdone__demo">
          <h3>{s.fallbackTitle}</h3>
          <p>{s.fallbackText}</p>
        </div>
      )}

      <div className="qdone__actions">
        {!sent && (
          <ButtonAnchor href={telegramLink(SITE.telegram.href, text)} variant="primary" size="lg">
            {s.telegram}
          </ButtonAnchor>
        )}
        <ButtonAnchor href={SITE.phone.href} size="lg">
          {t.common.call} {SITE.phone.display}
        </ButtonAnchor>
        <Button variant="outline" size="lg" onClick={copy}>
          {copied ? t.common.copied : s.copy}
        </Button>
      </div>
      <p className="visually-hidden" aria-live="polite">
        {copied ? t.common.copied : ''}
      </p>

      <div className="qdone__summary">
        <h3>{s.summary}</h3>
        <pre>{text}</pre>
      </div>

      <button type="button" className="text-link qdone__again" onClick={onReset}>
        <span>{s.another}</span>
      </button>
    </div>
  );
}
