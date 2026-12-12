import { useParams } from 'react-router';
import { CategoryCard, catalogIndex } from '../components/CategoryCard';
import { PipeSelector } from '../components/PipeSelector';
import { SizeTables } from '../components/SizeTables';
import { ButtonAnchor, ButtonLink } from '../components/ui/Button';
import { CtaBand } from '../components/ui/CtaBand';
import { LocalLink } from '../components/ui/LocalLink';
import { Breadcrumbs } from '../components/ui/PageHero';
import { imageUrl, Photo } from '../components/ui/Photo';
import { ProfileGlyph } from '../components/ui/ProfileGlyph';
import { Reveal } from '../components/ui/Reveal';
import { CATEGORIES, getCategory, type Category, type ParamKey } from '../data/catalog';
import { seamlessSizes } from '../data/pipe-sizes';
import { SIZE_TABLES } from '../data/price-list';
import { SITE } from '../data/site';
import { useSeo } from '../hooks/useSeo';
import { fill, useI18n, type Dictionary, type Lang } from '../i18n';
import { formatNumber } from '../lib/pipe';
import NotFound from './NotFound';

/** Related categories: the rest of the group first, then neighbours in catalogue order. */
function related(category: Category): Category[] {
  const same = CATEGORIES.filter((c) => c !== category && c.group === category.group);
  const rest = CATEGORIES.filter((c) => c !== category && c.group !== category.group);
  return [...same, ...rest].slice(0, 3);
}

/**
 * Values confirmed by a company price list, with the date that list is valid from: seamless pipe
 * and seamless elbows. Every other field is "on request": nothing is filled in that the company
 * has not supplied.
 */
function verifiedValues(category: Category, t: Dictionary, lang: Lang): { values: Partial<Record<ParamKey, string>>; date: string } | null {
  const v = t.product.verified;
  const mm = t.selector.unitMm;
  const range = (values: number[]) => `${formatNumber(Math.min(...values), lang, 1)}–${formatNumber(Math.max(...values), lang, 1)} ${mm}`;
  if (category.sizeTable) {
    return {
      date: SITE.priceListDate,
      values: {
        pipeType: `${v.type} · ${v.typeValue}`,
        steelGrade: v.gradeValue,
        standard: v.standardValue,
        outerDiameter: v.rangeValue,
        wallThickness: range([...seamlessSizes.cold, ...seamlessSizes.hot].map(([, s]) => s)),
      },
    };
  }
  // Seamless 90° elbows have their own price list, with its own date.
  const elbows = SIZE_TABLES[category.slug]?.find((table) => table.key === 'elbows90');
  if (elbows) {
    return {
      date: elbows.validFrom,
      values: {
        bendAngle: '90°',
        steelGrade: v.gradeValue,
        outerDiameter: range(elbows.sizes.map(([d]) => d)),
        wallThickness: range(elbows.sizes.map(([, s]) => s)),
      },
    };
  }
  return null;
}

function Specs({ category }: { category: Category }) {
  const { t, lang, formatDate } = useI18n();
  const known = verifiedValues(category, t, lang);
  const verified = known?.values ?? {};
  const hasVerified = !!known;

  return (
    <Reveal className="specs" delay={120}>
      <h2 className="specs__title">{hasVerified ? t.product.verifiedTitle : t.product.specsTitle}</h2>
      {!hasVerified && <p className="specs__hint">{t.product.specsHint}</p>}
      <dl className="specs__list">
        {category.params.map((key) => (
          <div key={key} className="specs__row">
            <dt>{t.params[key]}</dt>
            <dd className={verified[key] ? 'is-known' : undefined}>{verified[key] ?? t.product.onRequest}</dd>
          </div>
        ))}
      </dl>
      <p className="specs__note">{t.product.specsNote}</p>
      {known && <p className="specs__source">{fill(t.product.verifiedNote, { date: formatDate(known.date) })}</p>}
    </Reveal>
  );
}

export default function ProductDetail() {
  const { slug } = useParams();
  const category = getCategory(slug);
  // Unknown slugs (including addresses from the previous site) are resolved by NotFound.
  if (!category) return <NotFound />;
  return <Product key={category.slug} category={category} />;
}

function Product({ category }: { category: Category }) {
  const { t } = useI18n();
  const copy = t.products[category.slug as keyof typeof t.products];
  const quoteTo = `/quote?category=${category.slug}`;
  const hasTables = !!SIZE_TABLES[category.slug]?.length;
  const tablesHeading = (t.product.tables.heading as Record<string, string>)[category.slug] ?? t.product.verifiedTitle;
  useSeo({ title: copy.name, description: `${copy.lead} ${copy.short}`, image: imageUrl(category.image, 1000) });

  return (
    <>
      <section className="product-hero theme-dark">
        <div className="wrap product-hero__grid">
          <div className="product-hero__copy">
            <Breadcrumbs items={[{ label: t.nav.products, to: '/products' }, { label: copy.name }]} className="rise" />
            <p className="product-hero__meta rise" style={{ animationDelay: '40ms' }}>
              <span>
                {catalogIndex(category)} / {String(CATEGORIES.length).padStart(2, '0')}
              </span>
              <LocalLink to={`/products?group=${category.group}`}>{t.groups[category.group].name}</LocalLink>
            </p>
            <h1 className="t-h1 product-hero__title rise" style={{ animationDelay: '80ms' }}>
              {copy.name}
            </h1>
            <p className="t-lead product-hero__lead rise" style={{ animationDelay: '160ms' }}>
              {copy.lead}
            </p>
            <div className="product-hero__actions rise" style={{ animationDelay: '240ms' }}>
              <ButtonLink to={quoteTo} size="lg">
                {t.product.requestInfo}
              </ButtonLink>
              <ButtonAnchor href={SITE.phone.href} size="lg">
                {t.common.callUs}
              </ButtonAnchor>
            </div>
          </div>
          <div className="product-hero__media">
            <Photo image={category.image} eager still focus={category.focus} sizes="(max-width: 960px) 100vw, 50vw" />
            <ProfileGlyph kind={category.glyph} className="product-hero__glyph" />
          </div>
        </div>
      </section>

      <section className="section theme-light product-overview">
        <div className="wrap grid product-overview__grid">
          <Reveal className="product-overview__text">
            <p className="t-lead">{copy.body[0]}</p>
            <p className="t-body">{copy.body[1]}</p>
            {category.sizeTable ? (
              <a href="#sizes" className="text-link product-overview__jump">
                <span>{t.product.selectorTitle}</span>
              </a>
            ) : (
              hasTables && (
                <a href="#price-list" className="text-link product-overview__jump">
                  <span>{tablesHeading.replace(/\.$/, '')}</span>
                </a>
              )
            )}
          </Reveal>
          <Specs category={category} />
        </div>
      </section>

      {category.sizeTable && (
        <section className="section theme-white product-sizes" id="sizes">
          <div className="wrap">
            <div className="head">
              <div className="head__main">
                <Reveal as="h2" className="t-h2">
                  {t.product.selectorTitle}
                </Reveal>
              </div>
              <Reveal className="head__aside" delay={100}>
                <p>{t.product.selectorText}</p>
              </Reveal>
            </div>
            <PipeSelector syncUrl category={category.slug} />
          </div>
        </section>
      )}

      {hasTables && (
        <section className={`section ${category.sizeTable ? 'theme-dark' : 'theme-white'} product-tables`} id="price-list">
          <div className="wrap">
            <div className="head">
              <div className="head__main">
                <Reveal as="h2" className="t-h2">
                  {tablesHeading}
                </Reveal>
              </div>
              <Reveal className="head__aside" delay={100}>
                <p>{t.product.tables.text}</p>
              </Reveal>
            </div>
            <SizeTables category={category.slug} />
          </div>
        </section>
      )}

      <section className="section theme-light product-uses">
        <div className="wrap grid">
          <Reveal as="h2" className="t-h3 product-uses__title">
            {t.product.usesTitle}
          </Reveal>
          <ul className="product-uses__list">
            {category.uses.map((use, i) => (
              <Reveal as="li" key={use} delay={i * 60}>
                <LocalLink to={`/industries#${use}`} className="product-uses__item">
                  <span className="product-uses__name">{t.uses[use].name}</span>
                  <span className="product-uses__text">{t.uses[use].text}</span>
                </LocalLink>
              </Reveal>
            ))}
          </ul>
        </div>
      </section>

      <section className="section theme-white product-related">
        <div className="wrap">
          <div className="product-related__head">
            <Reveal as="h2" className="t-h3">
              {t.product.relatedTitle}
            </Reveal>
            <LocalLink to="/products" className="text-link">
              <span>{t.common.viewCatalog}</span>
            </LocalLink>
          </div>
          <ul className="product-related__grid">
            {related(category).map((c) => (
              <li key={c.slug}>
                <CategoryCard category={c} size="compact" sizes="(max-width: 720px) 100vw, 33vw" />
              </li>
            ))}
          </ul>
        </div>
      </section>

      <CtaBand title={t.product.contactTitle} text={t.product.contactText} quoteTo={quoteTo} quoteLabel={t.product.requestInfo} />
    </>
  );
}
