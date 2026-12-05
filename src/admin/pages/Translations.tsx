import { useMemo, useState } from 'react';
import { LANGS, type Lang, type TranslationsSnap } from '../../../shared/types';
import { useAuth } from '../auth';
import { PublishBar, useEditor } from '../editor';
import { Icon } from '../icons';
import { cx, LANG_LABELS, LoadError, PageHeader, Panel, Skeleton, Toggle } from '../ui';

const GROUP_LABELS: Record<string, string> = {
  meta: 'Dates and formats',
  common: 'Common buttons and labels',
  company: 'Company placeholders',
  footer: 'Footer',
  cta: 'Call to action',
  productsPage: 'Product catalogue',
  productDetail: 'Product page',
  newsPage: 'News',
  contactsPage: 'Contacts and inquiry form',
  notFound: 'Page not found',
  selector: 'Pipe selector',
  telegram: 'Telegram messages',
};

function humanize(segment: string): string {
  return GROUP_LABELS[segment] ?? segment.replace(/([a-z])([A-Z])/g, '$1 $2').replace(/^./, (c) => c.toUpperCase());
}

function Progress({ done, total, label }: { done: number; total: number; label?: string }) {
  const pct = total ? Math.round((done / total) * 100) : 100;
  return (
    <div className={cx('a-progress', pct < 100 && 'is-low')} title={`${done} of ${total} translated`}>
      {label && <b style={{ color: 'var(--a-text)', minWidth: '1.6rem' }}>{label}</b>}
      <span className="a-progress__bar">
        <i style={{ width: `${pct}%` }} />
      </span>
      <span className="a-num">
        {done}/{total}
      </span>
    </div>
  );
}

export default function Translations() {
  const { can } = useAuth();
  const editor = useEditor<TranslationsSnap>({ base: '/admin/translations', singleton: true, label: 'Translations' });
  const [q, setQ] = useState('');
  const [onlyMissing, setOnlyMissing] = useState(false);
  const { snap, setSnap, loadError } = editor;
  const readOnly = !can('content.write');

  const keys = useMemo(() => (snap ? Object.keys(snap.strings).sort() : []), [snap]);

  if (loadError) {
    return (
      <div className="a-page">
        <LoadError message={loadError} onRetry={() => void editor.reload()} />
      </div>
    );
  }
  if (!snap) {
    return (
      <div className="a-page">
        <Skeleton rows={12} />
      </div>
    );
  }

  const strings = snap.strings;
  const isMissing = (key: string, lang: Lang) => !strings[key][lang].trim();
  const missing = LANGS.filter((l) => keys.some((k) => isMissing(k, l)));
  const needle = q.trim().toLowerCase();

  const visible = keys.filter((key) => {
    if (onlyMissing && !LANGS.some((l) => isMissing(key, l))) return false;
    if (!needle) return true;
    return key.toLowerCase().includes(needle) || LANGS.some((l) => strings[key][l].toLowerCase().includes(needle));
  });

  const groups = new Map<string, string[]>();
  for (const key of visible) {
    const segment = key.split('.')[0];
    groups.set(segment, [...(groups.get(segment) ?? []), key]);
  }

  const update = (key: string, lang: Lang, value: string) => setSnap({ strings: { ...strings, [key]: { ...strings[key], [lang]: value } } });

  return (
    <div className="a-page a-page--wide">
      <PageHeader
        title="Translations"
        description="Interface text used across the whole website: buttons, form labels, messages and small captions. Page content, products and news are translated in their own editors."
      />
      <PublishBar editor={editor} singleton previewPath="/" missing={missing} />

      <Panel title="Completion" description="A string left empty in a language shows up empty on the website in that language.">
        <div className="a-grid a-grid--3">
          {LANGS.map((l) => (
            <div key={l} className="a-stack" style={{ gap: '0.35rem' }}>
              <span className="a-field__label">{LANG_LABELS[l]}</span>
              <Progress done={keys.filter((k) => !isMissing(k, l)).length} total={keys.length} />
            </div>
          ))}
        </div>
      </Panel>

      <div className="a-toolbar" style={{ marginTop: '1rem' }}>
        <input className="a-input" type="search" placeholder="Search text or key" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search interface text" />
        <Toggle label="Only missing" checked={onlyMissing} onChange={setOnlyMissing} />
        <span className="a-toolbar__count">
          {visible.length} of {keys.length} strings
        </span>
      </div>

      {visible.length === 0 ? (
        <div className="a-panel">
          <div className="a-empty">
            <Icon name={onlyMissing && !needle ? 'check' : 'seo'} size={28} />
            <h3>{onlyMissing && !needle ? 'Everything is translated' : 'No strings match your search'}</h3>
          </div>
        </div>
      ) : (
        <div className="a-stack">
          {[...groups.entries()].map(([segment, groupKeys]) => {
            const all = keys.filter((k) => k.split('.')[0] === segment);
            return (
              <Panel
                key={segment}
                title={humanize(segment)}
                actions={
                  <div style={{ display: 'grid', gap: '0.2rem', minWidth: '12rem' }}>
                    {LANGS.map((l) => (
                      <Progress key={l} label={l.toUpperCase()} done={all.filter((k) => !isMissing(k, l)).length} total={all.length} />
                    ))}
                  </div>
                }
              >
                <div className="a-strings">
                  {groupKeys.map((key) => (
                    <div key={key} className="a-string">
                      <span className="a-string__key">{key.split('.').slice(1).join('.') || key}</span>
                      {LANGS.map((l) => {
                        const value = strings[key][l];
                        // One element type for every string (so typing never swaps the field and loses focus); height follows the text.
                        const rows = Math.min(6, Math.max(1, Math.ceil(value.length / 48), value.split('\n').length));
                        return (
                          <div key={l}>
                            <span className="a-string__lang">{LANG_LABELS[l]}</span>
                            <textarea
                              className={cx('a-input', !value.trim() && 'is-missing')}
                              style={{ minHeight: 36, resize: 'vertical', lineHeight: 1.45 }}
                              rows={rows}
                              value={value}
                              lang={l}
                              disabled={readOnly}
                              aria-label={`${key} — ${LANG_LABELS[l]}`}
                              placeholder={`Missing ${l.toUpperCase()}`}
                              onChange={(e) => update(key, l, e.target.value)}
                            />
                          </div>
                        );
                      })}
                    </div>
                  ))}
                </div>
              </Panel>
            );
          })}
        </div>
      )}
    </div>
  );
}
