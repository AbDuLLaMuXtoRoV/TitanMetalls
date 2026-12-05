import { useState } from 'react';
import { LANGS, type Lang, type SettingsSnap } from '../../../shared/types';
import { useAuth } from '../auth';
import { PublishBar, useEditor } from '../editor';
import { produce } from '../hooks';
import { Icon } from '../icons';
import { ImageField } from '../media';
import { LANG_LABELS, LangTabs, LoadError, PageHeader, Panel, SelectField, Skeleton, TextArea, TextField, Toggle } from '../ui';

/**
 * General settings: company details, contacts, social links, languages and indexing.
 * Values are saved as a draft and go live when published, like any other content.
 */
export default function Settings() {
  const { can } = useAuth();
  const editor = useEditor<SettingsSnap>({ base: '/admin/settings', singleton: true, label: 'Settings' });
  const [lang, setLang] = useState<Lang>('en');
  const { snap, setSnap, loadError, fieldError } = editor;
  const readOnly = !can('settings.write');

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
        <Skeleton rows={10} />
      </div>
    );
  }

  const v = snap.values;
  const t = snap.tr[lang];
  const setValue = (key: string, value: string) => setSnap(produce(snap, (d) => void (d.values[key] = value)));
  const setTr = (key: string, value: string) => setSnap(produce(snap, (d) => void (d.tr[lang][key] = value)));
  const err = (field: string) => (fieldError?.field === field ? fieldError.message : undefined);
  const enabled = (v.languages || '').split(',').filter(Boolean) as Lang[];
  const toggleLang = (l: Lang, on: boolean) => {
    const next = LANGS.filter((x) => (x === l ? on : enabled.includes(x)));
    setValue('languages', next.join(','));
  };
  const field = (key: string, label: string, extra: Partial<Parameters<typeof TextField>[0]> = {}) => (
    <TextField label={label} value={v[key] ?? ''} disabled={readOnly} error={err(key)} onChange={(e) => setValue(key, e.target.value)} {...extra} />
  );

  return (
    <div className="a-page">
      <PageHeader
        title="General settings"
        description="Company details, contacts and languages used across the whole website. Empty contact fields are simply not shown to visitors."
      />
      <PublishBar editor={editor} singleton writePermission="settings.write" publishPermission="settings.write" previewPath="/contacts" />
      {readOnly && (
        <p className="a-notice" style={{ marginBottom: '1rem' }}>
          <Icon name="lock" size={15} /> Only a Super Admin can change general settings.
        </p>
      )}

      <div className="a-stack">
        <Panel title="Company">
          <div className="a-grid a-grid--2">
            {field('companyName', 'Company name', { maxLength: 160, hint: 'Used in page titles, the footer and the logo when no logo image is set.' })}
            {field('taxId', 'Tax ID (INN / STIR)', { maxLength: 40 })}
            {field('yearsOnMarket', 'Years on the market', { inputMode: 'numeric', maxLength: 3, hint: 'Shown in the homepage hero. Leave empty to hide it.' })}
            {field('priceListDate', 'Price list valid from', { type: 'date', hint: 'Shown under the pipe size table.' })}
            <ImageField
              label="Logo"
              hint="Optional. Without it the drawn TM mark and the company name are used."
              value={v.logoId ? Number(v.logoId) : null}
              disabled={readOnly}
              onChange={(id) => setValue('logoId', id ? String(id) : '')}
            />
            <ImageField
              label="Favicon"
              hint="Optional square image for browser tabs."
              value={v.faviconId ? Number(v.faviconId) : null}
              disabled={readOnly}
              onChange={(id) => setValue('faviconId', id ? String(id) : '')}
            />
          </div>
        </Panel>

        <Panel title="Contact">
          <div className="a-grid a-grid--2">
            {field('phone', 'Phone', { type: 'tel', placeholder: '+998 77 1887079', maxLength: 20 })}
            {field('email', 'Email', { type: 'email', maxLength: 160, hint: 'While empty, the site shows a marked placeholder.' })}
            {field('telegram', 'Telegram (sales)', { placeholder: '@username', maxLength: 64, hint: 'Username or t.me link. Used for “Ask in Telegram” buttons.' })}
            {field('telegramChannel', 'Telegram channel', { placeholder: '@channel', maxLength: 64 })}
            {field('mapsUrl', 'Map link', { type: 'url', placeholder: 'https://', className: 'a-span-2', hint: 'Full https:// link to the location on Google or Yandex Maps.' })}
          </div>
        </Panel>

        <Panel title="Social links" description="Full https:// links. Empty ones are hidden.">
          <div className="a-grid a-grid--2">
            {field('instagram', 'Instagram', { type: 'url', placeholder: 'https://instagram.com/…' })}
            {field('linkedin', 'LinkedIn', { type: 'url', placeholder: 'https://linkedin.com/company/…' })}
            {field('otherLinkLabel', 'Other link — label', { maxLength: 60, placeholder: 'e.g. YouTube' })}
            {field('otherLinkUrl', 'Other link — address', { type: 'url', placeholder: 'https://' })}
          </div>
        </Panel>

        <Panel title="Translated company details" actions={<LangTabs value={lang} onChange={setLang} />}>
          <div className="a-grid a-grid--2">
            <TextArea label="Short company description" hint="Shown in the footer." className="a-span-2" rows={3} maxLength={600} value={t.description ?? ''} disabled={readOnly} onChange={(e) => setTr('description', e.target.value)} />
            <TextField label="Legal name" maxLength={200} value={t.legalName ?? ''} disabled={readOnly} onChange={(e) => setTr('legalName', e.target.value)} />
            <TextField label="Opening hours" maxLength={200} value={t.hours ?? ''} disabled={readOnly} placeholder="e.g. Mon–Sat 9:00–18:00" onChange={(e) => setTr('hours', e.target.value)} />
            <TextArea label="Address" rows={2} maxLength={400} value={t.address ?? ''} disabled={readOnly} onChange={(e) => setTr('address', e.target.value)} />
            <TextArea label="Landmark" rows={2} maxLength={200} value={t.landmark ?? ''} disabled={readOnly} onChange={(e) => setTr('landmark', e.target.value)} />
            <TextField label="Copyright line" className="a-span-2" hint="After “© year company name.”" maxLength={200} value={t.copyright ?? ''} disabled={readOnly} onChange={(e) => setTr('copyright', e.target.value)} />
            <TextField
              label="Default page title for search engines"
              className="a-span-2"
              counter={{ value: t.seoTitle ?? '', max: 60 }}
              maxLength={200}
              value={t.seoTitle ?? ''}
              disabled={readOnly}
              onChange={(e) => setTr('seoTitle', e.target.value)}
            />
            <TextArea
              label="Default meta description"
              className="a-span-2"
              rows={3}
              counter={{ value: t.seoDescription ?? '', max: 160 }}
              maxLength={320}
              value={t.seoDescription ?? ''}
              disabled={readOnly}
              onChange={(e) => setTr('seoDescription', e.target.value)}
            />
          </div>
        </Panel>

        <Panel title="Languages and search engines">
          <div className="a-stack">
            <div className="a-field">
              <span className="a-field__label">Languages available on the website</span>
              <div className="a-row" style={{ gap: '1.25rem' }}>
                {LANGS.map((l) => (
                  <label key={l} className="a-check">
                    <input
                      type="checkbox"
                      checked={enabled.includes(l)}
                      disabled={readOnly || (enabled.length === 1 && enabled.includes(l))}
                      onChange={(e) => toggleLang(l, e.target.checked)}
                    />
                    <span>{LANG_LABELS[l]}</span>
                  </label>
                ))}
              </div>
              {err('languages') ? <p className="a-field__error">{err('languages')}</p> : <p className="a-field__hint">At least one language stays available. Hidden languages disappear from the language switcher.</p>}
            </div>
            <SelectField
              label="Default language"
              hint="Shown to first-time visitors."
              value={v.defaultLanguage || 'en'}
              disabled={readOnly}
              error={err('defaultLanguage')}
              onChange={(e) => setValue('defaultLanguage', e.target.value)}
            >
              {LANGS.filter((l) => enabled.includes(l)).map((l) => (
                <option key={l} value={l}>
                  {LANG_LABELS[l]}
                </option>
              ))}
            </SelectField>
            <Toggle
              label="Allow search engines to index the website"
              hint={
                v.indexing === '1'
                  ? 'On: published pages can appear in Google and Yandex. Drafts and previews are never indexed.'
                  : 'Off: every page asks search engines not to index it (recommended while the site is a demo).'
              }
              checked={v.indexing === '1'}
              disabled={readOnly}
              onChange={(on) => setValue('indexing', on ? '1' : '0')}
            />
          </div>
        </Panel>
      </div>
    </div>
  );
}
