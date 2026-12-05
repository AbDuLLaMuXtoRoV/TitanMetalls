import { useState } from 'react';
import { PAGES } from '../../../shared/pages';
import { LANGS, type Lang, type NavigationSnap } from '../../../shared/types';
import { useAuth } from '../auth';
import { PublishBar, useEditor } from '../editor';
import { produce } from '../hooks';
import { Icon } from '../icons';
import { Button, cx, LangTabs, LoadError, PageHeader, Panel, Skeleton, TextField, Toggle } from '../ui';

type Item = NavigationSnap['items'][number];
type Location = Item['location'];

const LINKS_ID = 'a-nav-links';

const LOCATIONS: { key: Location; title: string; description: string }[] = [
  { key: 'main', title: 'Main menu', description: 'The links in the header (and the mobile menu).' },
  { key: 'footer', title: 'Footer', description: 'The “Navigation” column in the footer. Links that are not in the main menu are also added to the mobile menu.' },
];

export default function Navigation() {
  const { can } = useAuth();
  const editor = useEditor<NavigationSnap>({ base: '/admin/navigation', singleton: true, label: 'Navigation' });
  const [lang, setLang] = useState<Lang>('en');
  const { snap, setSnap, loadError } = editor;
  const readOnly = !can('content.write');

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

  const set = (recipe: (d: NavigationSnap) => void) => setSnap(produce(snap, recipe));
  const missing = LANGS.filter((l) => snap.items.some((item) => !item.tr[l].label.trim()));
  const complete = Object.fromEntries(LANGS.map((l) => [l, !missing.includes(l)])) as Record<Lang, boolean>;

  /** Moves an item within its own list (main or footer); the snapshot keeps one flat array. */
  const move = (location: Location, from: number, dir: -1 | 1) =>
    set((d) => {
      const indexes = d.items.map((item, i) => (item.location === location ? i : -1)).filter((i) => i >= 0);
      const a = indexes[from];
      const b = indexes[from + dir];
      [d.items[a], d.items[b]] = [d.items[b], d.items[a]];
    });

  return (
    <div className="a-page">
      <datalist id={LINKS_ID}>
        {PAGES.map((p) => (
          <option key={p.key} value={p.path}>
            {p.label}
          </option>
        ))}
      </datalist>
      <PageHeader
        title="Navigation"
        description="Menu links in the header and footer. Links to unpublished pages are hidden from visitors automatically."
      />
      <PublishBar editor={editor} singleton previewPath="/" missing={missing} />

      <div className="a-lanehead">
        <p className="a-muted">
          Editing <b>{lang.toUpperCase()}</b> labels. Destinations and visibility are shared by all languages.
        </p>
        <LangTabs value={lang} onChange={setLang} complete={complete} />
      </div>

      <div className="a-stack">
        {LOCATIONS.map((loc) => {
          const list = snap.items.map((item, index) => ({ item, index })).filter(({ item }) => item.location === loc.key);
          return (
            <Panel
              key={loc.key}
              title={loc.title}
              description={loc.description}
              actions={
                !readOnly && (
                  <Button
                    size="sm"
                    icon="plus"
                    disabled={snap.items.length >= 40}
                    onClick={() => set((d) => void d.items.push({ location: loc.key, href: '', visible: true, tr: { en: { label: '' }, ru: { label: '' }, uz: { label: '' } } }))}
                  >
                    Add link
                  </Button>
                )
              }
            >
              {list.length === 0 ? (
                <p className="a-muted">No links in this menu.</p>
              ) : (
                <div className="a-repeat">
                  {list.map(({ item, index }, pos) => (
                    <div key={index} className={cx('a-repeat__item')} style={item.visible ? undefined : { opacity: 0.72 }}>
                      <div className="a-repeat__head">
                        <span>
                          Link {pos + 1}
                          {!item.visible && ' · hidden'}
                        </span>
                        {!readOnly && (
                          <span className="a-order">
                            <button type="button" aria-label="Move link up" disabled={pos === 0} onClick={() => move(loc.key, pos, -1)}>
                              <Icon name="up" size={15} />
                            </button>
                            <button type="button" aria-label="Move link down" disabled={pos === list.length - 1} onClick={() => move(loc.key, pos, 1)}>
                              <Icon name="down" size={15} />
                            </button>
                            <button type="button" aria-label="Remove link" onClick={() => set((d) => void d.items.splice(index, 1))}>
                              <Icon name="trash" size={15} />
                            </button>
                          </span>
                        )}
                      </div>
                      <div className="a-grid a-grid--2">
                        <TextField
                          label={`Label (${lang.toUpperCase()})`}
                          maxLength={60}
                          value={item.tr[lang].label}
                          disabled={readOnly}
                          onChange={(e) => { const v = e.target.value; set((d) => void (d.items[index].tr[lang].label = v)); }}
                        />
                        <TextField
                          label="Destination"
                          hint="A page such as /about, or https://, tel:, mailto:"
                          list={LINKS_ID}
                          value={item.href}
                          disabled={readOnly}
                          error={!item.href.trim() && editor.fieldError?.field === 'href' ? 'Choose where this link goes.' : undefined}
                          onChange={(e) => { const v = e.target.value; set((d) => void (d.items[index].href = v)); }}
                        />
                      </div>
                      <Toggle label="Visible" checked={item.visible} disabled={readOnly} onChange={(v) => set((d) => void (d.items[index].visible = v))} />
                    </div>
                  ))}
                </div>
              )}
            </Panel>
          );
        })}
      </div>
    </div>
  );
}
