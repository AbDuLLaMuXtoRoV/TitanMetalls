import { CategoryCard, catalogIndex } from '../components/CategoryCard';
import { ButtonLink, TextLink } from '../components/ui/Button';
import { CtaBand } from '../components/ui/CtaBand';
import { LocalLink } from '../components/ui/LocalLink';
import { Photo } from '../components/ui/Photo';
import { Reveal } from '../components/ui/Reveal';
import { UzMap } from '../components/UzMap';
import { CATEGORIES, GROUPS, type Category, type GroupKey } from '../data/catalog';
import { SITE } from '../data/site';
import { useSeo } from '../hooks/useSeo';
import { useI18n } from '../i18n';
import { cx, pad } from '../lib/cx';

function Hero() {
  const { t } = useI18n();
  const h = t.home.hero;
  return (
    <section className="hero theme-dark">
      <div className="hero__media" aria-hidden="true">
        <Photo image="hero-pipes" alt="" eager still sizes="100vw" focus="50% 55%" />
      </div>
      <div className="wrap hero__inner">
        <h1 className="hero__title">
          <span className="rise">{h.line1}</span>
          <span className="rise" style={{ animationDelay: '90ms' }}>
            {h.line2}
          </span>
        </h1>
        <div className="hero__foot rise" style={{ animationDelay: '220ms' }}>
          <p className="hero__text">{h.text}</p>
          <div className="hero__actions">
            <ButtonLink to="/products" size="lg">
              {t.common.exploreProducts}
            </ButtonLink>
            <ButtonLink to="/quote" variant="outline" size="lg">
              {t.common.requestQuote}
            </ButtonLink>
          </div>
        </div>
        <p className="hero__indicator rise" style={{ animationDelay: '320ms' }}>
          <span>{h.indicator}</span>
        </p>
      </div>
      <nav className="hero__index wrap" aria-label={t.home.range.title}>
        <ol>
          {CATEGORIES.map((c) => (
            <li key={c.slug}>
              <LocalLink to={`/products/${c.slug}`}>
                <span className="hero__index-n">{catalogIndex(c)}</span>
                {t.products[c.slug as keyof typeof t.products].name}
              </LocalLink>
            </li>
          ))}
        </ol>
      </nav>
    </section>
  );
}

/** Seven years drawn as seven equal segments — the one figure the company has confirmed. */
function YearRuler() {
  const { t } = useI18n();
  return (
    <Reveal className="years" role="img" aria-label={`${SITE.yearsOnMarket} — ${t.home.about.ruler}`}>
      <div className="years__track" aria-hidden="true">
        {Array.from({ length: SITE.yearsOnMarket }, (_, i) => (
          <span key={i} style={{ transitionDelay: `${150 + i * 110}ms` }}>
            {pad(i + 1)}
          </span>
        ))}
      </div>
      <p className="years__caption" aria-hidden="true">
        {t.home.about.ruler}
      </p>
    </Reveal>
  );
}

function About() {
  const { t } = useI18n();
  const a = t.home.about;
  return (
    <section className="section theme-light home-about">
      <div className="wrap grid home-about__grid">
        <Reveal as="h2" className="t-h2 home-about__title">
          {a.title}
        </Reveal>
        <Reveal className="home-about__text" delay={100}>
          <p className="t-lead">{a.text[0]}</p>
          <p className="t-body">{a.text[1]}</p>
          <TextLink to="/about">{a.link}</TextLink>
        </Reveal>
      </div>
      <div className="wrap">
        <YearRuler />
      </div>
    </section>
  );
}

const GROUP_LAYOUT: Record<GroupKey, (c: Category, i: number) => 'feature' | 'wide' | 'std' | 'compact'> = {
  pipeline: (_c, i) => (i === 0 ? 'feature' : i === 3 ? 'wide' : 'compact'),
  long: () => 'compact',
  flat: () => 'wide',
};

function Range() {
  const { t, plural } = useI18n();
  return (
    <section className="section theme-white range" id="range">
      <div className="wrap">
        <div className="head">
          <div className="head__main">
            <Reveal as="h2" className="t-h2">
              {t.home.range.title}
            </Reveal>
          </div>
          <Reveal className="head__aside" delay={100}>
            <p>{t.home.range.text}</p>
            <ButtonLink to="/products" variant="outline">
              {t.common.viewCatalog}
            </ButtonLink>
          </Reveal>
        </div>

        {GROUPS.map((group) => {
          const items = CATEGORIES.filter((c) => c.group === group);
          return (
            <div key={group} className={cx('range__group', `range__group--${group}`)}>
              <Reveal className="range__label">
                <h3 className="range__name">{t.groups[group].name}</h3>
                <p className="range__count">{plural(t.catalog.categories, items.length)}</p>
              </Reveal>
              <div className={cx('range__tiles', `range__tiles--${group}`)}>
                {items.map((c, i) => {
                  const size = GROUP_LAYOUT[group](c, i);
                  return (
                    <CategoryCard
                      key={c.slug}
                      category={c}
                      size={size}
                      sizes={size === 'feature' || size === 'wide' ? '(max-width: 720px) 100vw, 50vw' : '(max-width: 720px) 100vw, 25vw'}
                    />
                  );
                })}
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
}

function Why() {
  const { t } = useI18n();
  return (
    <section className="section theme-dark why">
      <div className="wrap grid why__grid">
        <div className="why__head">
          <Reveal as="h2" className="t-h2">
            {t.home.why.title}
          </Reveal>
          <Photo image="stock-racks" ratio="4 / 5" sizes="(max-width: 960px) 100vw, 34vw" className="why__photo" />
        </div>
        <ol className="why__list">
          {t.home.why.items.map((item, i) => (
            <Reveal as="li" key={item.title} className="why__item" delay={i * 80}>
              <span className="why__n">{pad(i + 1)}</span>
              <h3 className="t-h3">{item.title}</h3>
              <p>{item.text}</p>
            </Reveal>
          ))}
        </ol>
      </div>
    </section>
  );
}

function Delivery() {
  const { t } = useI18n();
  const d = t.home.delivery;
  return (
    <section className="section theme-light home-delivery">
      <div className="wrap grid home-delivery__grid">
        <div className="home-delivery__copy">
          <Reveal as="h2" className="t-h2">
            {d.title}
          </Reveal>
          <Reveal delay={100}>
            <p className="t-lead home-delivery__text">{d.text}</p>
            <div className="home-delivery__actions">
              <ButtonLink to="/quote">{d.cta}</ButtonLink>
              <TextLink to="/delivery">{d.more}</TextLink>
            </div>
          </Reveal>
        </div>
        <UzMap className="home-delivery__map" caption={false} />
      </div>
    </section>
  );
}

export function ProcessSteps({ steps }: { steps: { title: string; text: string }[] }) {
  return (
    <Reveal as="ol" className="process">
      {steps.map((step, i) => (
        <li key={step.title} className="process__step" style={{ transitionDelay: `${300 + i * 140}ms` }}>
          <span className="process__node" aria-hidden="true" />
          <span className="process__index">{pad(i + 1)}</span>
          <h3 className="process__title">{step.title}</h3>
          <p className="process__text">{step.text}</p>
        </li>
      ))}
    </Reveal>
  );
}

function Process() {
  const { t } = useI18n();
  return (
    <section className="section theme-white home-process">
      <div className="wrap">
        <div className="head head--tight">
          <div className="head__main">
            <Reveal as="h2" className="t-h2">
              {t.home.process.title}
            </Reveal>
          </div>
        </div>
        <ProcessSteps steps={t.home.process.steps} />
      </div>
    </section>
  );
}

export default function Home() {
  const { t } = useI18n();
  useSeo({ title: t.home.seo.title, description: t.home.seo.description, raw: true });
  return (
    <>
      <Hero />
      <About />
      <Range />
      <Why />
      <Delivery />
      <Process />
      <CtaBand title={t.home.cta.title} text={t.home.cta.text} theme="dark" />
    </>
  );
}
