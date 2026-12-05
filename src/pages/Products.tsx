import { useId, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router';
import { CategoryCard } from '../components/CategoryCard';
import { Button, ButtonLink } from '../components/ui/Button';
import { ChevronDown, CloseIcon, SearchIcon } from '../components/ui/Icons';
import { LocalLink } from '../components/ui/LocalLink';
import { PageHero } from '../components/ui/PageHero';
import { CATEGORIES, GROUPS, USES, type GroupKey } from '../data/catalog';
import { useSeo } from '../hooks/useSeo';
import { fill, useI18n } from '../i18n';
import { cx } from '../lib/cx';
import { matches } from '../lib/search';

type Sort = 'order' | 'az' | 'za';
const SORTS: Sort[] = ['order', 'az', 'za'];

const oneOf = <T extends string>(list: readonly T[], value: string | null): T | null =>
  value && (list as readonly string[]).includes(value) ? (value as T) : null;

export default function Products() {
  const { t, lang } = useI18n();
  const c = t.catalog;
  useSeo({ title: c.seo.title, description: c.seo.description });
  const uid = useId();
  const [params, setParams] = useSearchParams();
  const [filtersOpen, setFiltersOpen] = useState(false);

  const q = params.get('q') ?? '';
  const group = oneOf(GROUPS, params.get('group'));
  const use = oneOf(USES, params.get('use'));
  const sort = oneOf(SORTS, params.get('sort')) ?? 'order';
  const name = (slug: string) => t.products[slug as keyof typeof t.products].name;

  const update = (changes: Record<string, string | null>) => {
    const next = new URLSearchParams(params);
    for (const [key, value] of Object.entries(changes)) {
      if (value) next.set(key, value);
      else next.delete(key);
    }
    setParams(next, { replace: true, preventScrollReset: true });
  };

  const results = useMemo(() => {
    const list = CATEGORIES.filter((cat) => (!group || cat.group === group) && (!use || cat.uses.includes(use)) && matches(cat, q));
    if (sort === 'order') return list;
    const collator = new Intl.Collator(t.meta.locale);
    const sorted = [...list].sort((a, b) => collator.compare(name(a.slug), name(b.slug)));
    return sort === 'za' ? sorted.reverse() : sorted;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [group, use, sort, q, lang]);

  const countIn = (g: GroupKey | null) => CATEGORIES.filter((cat) => !g || cat.group === g).length;
  const filtered = Boolean(group || use || q);
  const heading = group ? t.groups[group].name : c.all;

  return (
    <>
      <PageHero title={c.title} lead={c.lead} crumbs={[{ label: t.nav.products }]} className="catalog-hero">
        <form role="search" className="search" onSubmit={(event) => event.preventDefault()}>
          <label htmlFor={`${uid}-q`} className="visually-hidden">
            {c.searchLabel}
          </label>
          <SearchIcon className="search__icon" />
          <input
            id={`${uid}-q`}
            type="search"
            className="search__input"
            placeholder={c.searchPlaceholder}
            autoComplete="off"
            enterKeyHint="search"
            value={q}
            onChange={(event) => update({ q: event.target.value || null })}
          />
          {q && (
            <button type="button" className="search__clear" aria-label={c.clearSearch} onClick={() => update({ q: null })}>
              <CloseIcon />
            </button>
          )}
        </form>
      </PageHero>

      <section className="theme-light catalog-section">
        <div className="wrap catalog">
          <aside className="catalog__side" aria-label={c.filters}>
            <div className="catalog__block">
              <h2 className="catalog__label" id={`${uid}-groups`}>
                {c.groupLabel}
              </h2>
              <ul className="catalog__groups" aria-labelledby={`${uid}-groups`}>
                {[null, ...GROUPS].map((g) => (
                  <li key={g ?? 'all'}>
                    <button
                      type="button"
                      className="catalog__group"
                      aria-pressed={group === g}
                      onClick={() => update({ group: g })}
                    >
                      <span>{g ? t.groups[g].name : c.all}</span>
                      <span className="catalog__n">{countIn(g)}</span>
                    </button>
                  </li>
                ))}
              </ul>
            </div>

            <button
              type="button"
              className="catalog__toggle"
              aria-expanded={filtersOpen}
              aria-controls={`${uid}-filters`}
              onClick={() => setFiltersOpen((v) => !v)}
            >
              <span>
                {c.filters}
                {use && <i className="catalog__dot" aria-hidden="true" />}
              </span>
              <ChevronDown />
            </button>

            <div id={`${uid}-filters`} className={cx('catalog__filters', filtersOpen && 'is-open')}>
              <fieldset className="catalog__block">
                <legend className="catalog__label">{c.useLabel}</legend>
                {[null, ...USES].map((u) => (
                  <label key={u ?? 'any'} className="catalog__radio">
                    <input type="radio" name={`${uid}-use`} checked={use === u} onChange={() => update({ use: u })} />
                    <span>{u ? t.uses[u].name : c.anyUse}</span>
                  </label>
                ))}
              </fieldset>

              <div className="catalog__block catalog__sort">
                <label className="catalog__label" htmlFor={`${uid}-sort`}>
                  {c.sortLabel}
                </label>
                <div className="select">
                  <select id={`${uid}-sort`} value={sort} onChange={(event) => update({ sort: event.target.value === 'order' ? null : event.target.value })}>
                    <option value="order">{c.sortOrder}</option>
                    <option value="az">{c.sortAz}</option>
                    <option value="za">{c.sortZa}</option>
                  </select>
                  <ChevronDown />
                </div>
              </div>
            </div>

            {filtered && (
              <button type="button" className="catalog__reset" onClick={() => update({ q: null, group: null, use: null })}>
                {c.resetFilters}
              </button>
            )}

            <div className="catalog__note">
              <h2>{c.notListedTitle}</h2>
              <p>{c.notListedText}</p>
              <LocalLink to="/quote" className="catalog__note-link">
                {t.common.requestQuote}
              </LocalLink>
            </div>
          </aside>

          <div className="catalog__main">
            <div className="catalog__bar">
              <div>
                <h2 className="t-h3 catalog__heading">{heading}</h2>
                {group && <p className="catalog__group-text">{t.groups[group].text}</p>}
              </div>
              <p className="catalog__count" role="status">
                {fill(c.count, { n: results.length, total: CATEGORIES.length })}
                {use && <span className="catalog__chip">{t.uses[use].name}</span>}
              </p>
            </div>

            {results.length > 0 ? (
              <ul className="catalog__grid">
                {results.map((cat) => (
                  <li key={cat.slug}>
                    <CategoryCard category={cat} sizes="(max-width: 720px) 100vw, (max-width: 1200px) 50vw, 30vw" />
                  </li>
                ))}
              </ul>
            ) : (
              <div className="empty">
                <h3 className="t-h3">{q ? fill(c.emptyTitle, { q }) : c.emptyTitleFiltered}</h3>
                <p className="empty__text">{c.emptyText}</p>
                <ul className="empty__list">
                  {CATEGORIES.map((cat) => (
                    <li key={cat.slug}>
                      <LocalLink to={`/products/${cat.slug}`}>{name(cat.slug)}</LocalLink>
                    </li>
                  ))}
                </ul>
                <div className="empty__actions">
                  <Button variant="outline" onClick={() => update({ q: null, group: null, use: null })}>
                    {c.resetFilters}
                  </Button>
                  <ButtonLink to={q ? `/quote?product=${encodeURIComponent(q)}` : '/quote'}>{t.common.requestQuote}</ButtonLink>
                </div>
              </div>
            )}
          </div>
        </div>
      </section>
    </>
  );
}
