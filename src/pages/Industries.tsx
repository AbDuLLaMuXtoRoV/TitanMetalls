import { CtaBand } from '../components/ui/CtaBand';
import { ArrowRight } from '../components/ui/Icons';
import { LocalLink } from '../components/ui/LocalLink';
import { PageHero } from '../components/ui/PageHero';
import { imageUrl, Photo } from '../components/ui/Photo';
import { Reveal } from '../components/ui/Reveal';
import { CATEGORIES, USES } from '../data/catalog';
import { useSeo } from '../hooks/useSeo';
import { useI18n } from '../i18n';
import { cx, pad } from '../lib/cx';

export default function Industries() {
  const { t } = useI18n();
  const ind = t.industries;
  useSeo({ title: ind.seo.title, description: ind.seo.description, image: imageUrl('industries-hero', 1600) });

  return (
    <>
      <PageHero title={ind.title} lead={ind.lead} image="industries-hero" crumbs={[{ label: t.nav.industries }]}>
        <nav className="page-hero__index" aria-label={ind.title}>
          {USES.map((use) => (
            <a key={use} href={`#${use}`}>
              {t.uses[use].name}
            </a>
          ))}
        </nav>
      </PageHero>

      <div className="theme-light sectors">
        {USES.map((use, i) => {
          const products = CATEGORIES.filter((c) => c.uses.includes(use));
          return (
            <section key={use} id={use} className={cx('sector', i % 2 === 1 && 'sector--flip')} aria-labelledby={`${use}-title`}>
              <div className="wrap grid">
                <div className="sector__media">
                  <Photo image={`use-${use}`} ratio="3 / 2" sizes="(min-width: 900px) 55vw, 100vw" />
                </div>
                <div className="sector__content">
                  <span className="sector__n">{pad(i + 1)}</span>
                  <Reveal as="h2" id={`${use}-title`} className="t-h2">
                    {t.uses[use].name}
                  </Reveal>
                  <Reveal delay={80}>
                    <p className="t-lead sector__lead">{t.uses[use].text}</p>
                  </Reveal>
                  <Reveal className="sector__products" delay={140}>
                    <h3>{ind.productsLabel}</h3>
                    <ul>
                      {products.map((c) => (
                        <li key={c.slug}>
                          <LocalLink to={`/products/${c.slug}`}>
                            <span>{t.products[c.slug as keyof typeof t.products].name}</span>
                            <ArrowRight />
                          </LocalLink>
                        </li>
                      ))}
                    </ul>
                  </Reveal>
                </div>
              </div>
            </section>
          );
        })}
      </div>

      <CtaBand title={ind.cta.title} text={ind.cta.text} />
    </>
  );
}
