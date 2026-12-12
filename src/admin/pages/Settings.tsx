import { useState } from 'react';
import { type Lang, type SettingsSnap, type SettingsValues, type TextSectionDef } from '../../../shared/types';
import { useAuth } from '../auth';
import { PublishBar, useEditor } from '../editor';
import { produce } from '../hooks';
import { useT } from '../i18n';
import { Icon } from '../icons';
import { incompleteLangs, TextInput } from '../texts';
import { LangTabs, LoadError, PageHeader, Panel, Skeleton, TextField, Toggle } from '../ui';

type TextKey = Exclude<keyof SettingsValues, 'indexing'>;
const VALUE_FIELDS: TextKey[] = ['phone', 'jobsPhone', 'email', 'telegram', 'telegramChannel', 'taxId', 'priceListDate', 'yearsOnMarket', 'mapsUrl', 'mapsLat', 'mapsLon'];

/**
 * Company settings: the facts used across the whole website — contacts, tax number, the map and
 * the company's name and address in three languages. Saved as a draft and published like content.
 */
export default function Settings() {
  const { can } = useAuth();
  const { t } = useT();
  const editor = useEditor<SettingsSnap, { sections: TextSectionDef[] }>({ base: '/admin/settings', singleton: true, label: t('Settings') });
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
  if (!snap || !editor.info) {
    return (
      <div className="a-page">
        <Skeleton rows={10} />
      </div>
    );
  }

  const sections = editor.info.sections;
  const v = snap.values;
  const setValue = (key: TextKey, value: string) => setSnap(produce(snap, (d) => void (d.values[key] = value)));
  const setText = (path: string, l: Lang, value: string) =>
    setSnap(
      produce(snap, (d) => {
        d.strings[path] = { ...(d.strings[path] ?? { en: '', ru: '', uz: '' }), [l]: value };
      }),
    );
  const err = (field: string) => (fieldError?.field === field ? t(fieldError.message) : undefined);
  const field = (key: TextKey, label: string, extra: Partial<Parameters<typeof TextField>[0]> = {}) => (
    <TextField label={label} value={v[key]} disabled={readOnly} error={err(key)} onChange={(e) => setValue(key, e.target.value)} {...extra} />
  );
  const textFields = sections.flatMap((s) => s.fields);
  const placed = fieldError?.field && ((VALUE_FIELDS as string[]).includes(fieldError.field) || textFields.some((f) => f.path === fieldError.field));
  // A text error in another language would otherwise be invisible.
  const errorField = textFields.find((f) => f.path === fieldError?.field);

  return (
    <div className="a-page">
      <PageHeader title={t('Company settings')} description={t('The company’s contacts and details, used in the header, the footer, the contact page and the request form.')} />
      <PublishBar editor={editor} writePermission="settings.write" publishPermission="settings.write" previewPath="/contacts" missing={incompleteLangs(sections, snap.strings)} />
      {readOnly && (
        <p className="a-notice" style={{ marginBottom: '1rem' }}>
          <Icon name="lock" size={15} /> {t('Only a Super Admin can change company settings.')}
        </p>
      )}
      {fieldError && (!placed || errorField) && (
        <p className="a-notice a-notice--warn" style={{ marginBottom: '1rem' }} role="alert">
          <Icon name="alert" size={16} /> {t(fieldError.message)}
        </p>
      )}

      <div className="a-stack">
        <Panel title={t('Contact')}>
          <div className="a-grid a-grid--2">
            {field('phone', t('Phone'), { type: 'tel', placeholder: '+998 77 188 70 79', maxLength: 30, hint: t('With the country code. Shown everywhere on the website, labelled “Sales”; every “Call” button dials it.') })}
            {field('jobsPhone', t('Phone for job enquiries'), { type: 'tel', placeholder: '+998 93 040 01 00', maxLength: 30, hint: t('Shown next to the main phone everywhere on the website, labelled “Vacancies”, and on the Vacancies page.') })}
            {field('email', t('Email'), { maxLength: 160, hint: t('Shown on the contact page and in the footer exactly as written here.') })}
            {field('telegram', t('Telegram (sales)'), { placeholder: '@username', maxLength: 100, hint: t('The account customers write to.') })}
            {field('telegramChannel', t('Telegram channel'), { placeholder: '@channel', maxLength: 100 })}
          </div>
        </Panel>

        <Panel title={t('Company')}>
          <div className="a-grid a-grid--3">
            {field('taxId', t('TIN (INN / STIR)'), { inputMode: 'numeric', maxLength: 20 })}
            {field('yearsOnMarket', t('Years on the market'), { inputMode: 'numeric', maxLength: 3, hint: t('The number shown on the homepage and the About page.') })}
            {field('priceListDate', t('Price list valid from'), { type: 'date', hint: t('Shown under the pipe size table.') })}
          </div>
        </Panel>

        <Panel title={t('Name, address and hours')} description={t('Written separately for each language.')} actions={<LangTabs value={lang} onChange={setLang} />}>
          <div className="a-stack">
            {textFields.map((f) => (
              <TextInput key={f.path} field={f} strings={snap.strings} lang={lang} onChange={setText} readOnly={readOnly} error={err(f.path)} />
            ))}
          </div>
        </Panel>

        <Panel title={t('Map')} description={t('The map on the contact page and the “Open in Yandex Maps” links.')}>
          <div className="a-grid a-grid--2">
            {field('mapsUrl', t('Yandex Maps listing'), { type: 'url', className: 'a-span-2', maxLength: 400, hint: t('The link of the company’s card on Yandex Maps, for example https://yandex.uz/maps/org/titan_metalls/4837796595/') })}
            {field('mapsLat', t('Latitude'), { inputMode: 'decimal', maxLength: 12 })}
            {field('mapsLon', t('Longitude'), { inputMode: 'decimal', maxLength: 12 })}
          </div>
        </Panel>

        <Panel title={t('Search engines')}>
          <Toggle
            label={t('Allow search engines to list the website')}
            hint={v.indexing ? t('Google and Yandex may show the website in their results.') : t('The website asks search engines not to list it. Switch this on when the website goes live on its own domain.')}
            checked={v.indexing}
            disabled={readOnly}
            onChange={(on) => setSnap(produce(snap, (d) => void (d.values.indexing = on)))}
          />
        </Panel>
      </div>
    </div>
  );
}
