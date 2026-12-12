import { TextLink } from '../components/ui/Button';
import { CtaBand } from '../components/ui/CtaBand';
import { LocalLink } from '../components/ui/LocalLink';
import { PageHero } from '../components/ui/PageHero';
import { PhoneNumbers } from '../components/ui/PhoneNumbers';
import { imageUrl, Photo } from '../components/ui/Photo';
import { ProfileGlyph } from '../components/ui/ProfileGlyph';
import { Reveal } from '../components/ui/Reveal';
import { CATEGORIES, GROUPS } from '../data/catalog';
import { SITE } from '../data/site';
import { useSeo } from '../hooks/useSeo';
import { useI18n } from '../i18n';
import { pad } from '../lib/cx';

export default function About() {
  const { t } = useI18n();
  const a = t.about;
  useSeo({ title: a.seo.title, description: a.seo.description, image: imageUrl('about-hero', 1600) });

  return (
    <>
      <PageHero title={a.title} lead={a.lead} image="about-hero" crumbs={[{ label: t.nav.about }]} />

      <section className="section theme-light about-intro">
        <div className="wrap grid">
          <Reveal as="h2" className="t-h2 about-intro__title">
            {a.intro.title}
          </Reveal>
          <Reveal className="about-intro__text" delay={100}>
            <p className="t-lead">{a.intro.text[0]}</p>
            <p className="t-body">{a.intro.text[1]}</p>
          </Reveal>
        </div>
      </section>

      <section className="theme-dark about-years">
        <div className="wrap grid about-years__grid">
          <Reveal className="about-years__figure" aria-hidden="true">
            <span className="about-years__n">{pad(SITE.yearsOnMarket)}</span>
          </Reveal>
          <Reveal className="about-years__copy" delay={100}>
            <h2 className="t-h3">{a.experience.title}</h2>
            <p className="t-lead">{a.experience.text}</p>
          </Reveal>
          <Photo image="pipes-dark" ratio="4 / 3" sizes="(max-width: 960px) 100vw, 40vw" className="about-years__photo" />
        </div>
      </section>

      <section className="section theme-white about-range">
        <div className="wrap">
          <div className="head">
            <div className="head__main">
              <Reveal as="h2" className="t-h2">
                {a.range.title}
              </Reveal>
            </div>
            <Reveal className="head__aside" delay={100}>
              <p>{a.range.text}</p>
              <TextLink to="/products">{t.common.viewCatalog}</TextLink>
            </Reveal>
          </div>
          <div className="about-range__groups">
            {GROUPS.map((g, i) => (
              <Reveal key={g} className="about-range__group" delay={i * 80}>
                <h3 className="t-h3">{t.groups[g].name}</h3>
                <p className="about-range__text">{t.groups[g].text}</p>
                <ul>
                  {CATEGORIES.filter((c) => c.group === g).map((c) => (
                    <li key={c.slug}>
                      <LocalLink to={`/products/${c.slug}`}>
                        <ProfileGlyph kind={c.glyph} />
                        <span>{t.products[c.slug as keyof typeof t.products].name}</span>
                      </LocalLink>
                    </li>
                  ))}
                </ul>
              </Reveal>
            ))}
          </div>
        </div>
      </section>

      <section className="section theme-light about-approach">
        <div className="wrap grid">
          <Reveal as="h2" className="t-h2 about-approach__title">
            {a.approach.title}
          </Reveal>
          <ol className="about-approach__list">
            {a.approach.items.map((item, i) => (
              <Reveal as="li" key={item.title} delay={i * 80}>
                <span className="about-approach__n">{pad(i + 1)}</span>
                <h3>{item.title}</h3>
                <p>{item.text}</p>
              </Reveal>
            ))}
          </ol>
        </div>
      </section>

      <section className="theme-white about-links">
        <div className="wrap about-links__grid">
          <LocalLink to="/delivery" className="about-link">
            <Photo image="yard-pipes" ratio="16 / 9" sizes="(max-width: 860px) 100vw, 50vw" />
            <h2 className="t-h3">{a.delivery.title}</h2>
            <p>{a.delivery.text}</p>
            <span className="text-link">
              <span>{a.delivery.link}</span>
            </span>
          </LocalLink>
          <LocalLink to="/industries" className="about-link">
            <Photo image="industries-hero" ratio="16 / 9" sizes="(max-width: 860px) 100vw, 50vw" />
            <h2 className="t-h3">{a.industries.title}</h2>
            <p>{a.industries.text}</p>
            <span className="text-link">
              <span>{a.industries.link}</span>
            </span>
          </LocalLink>
        </div>
      </section>

      <section className="section theme-light about-details">
        <div className="wrap grid">
          <Reveal as="h2" className="t-h3 about-details__title">
            {a.details.title}
          </Reveal>
          <dl className="about-details__list">
            <div>
              <dt>{a.details.legalName}</dt>
              <dd>{t.company.legalName}</dd>
            </div>
            <div>
              <dt>{a.details.taxId}</dt>
              <dd className="mono">{SITE.taxId}</dd>
            </div>
            <div>
              <dt>{t.common.address}</dt>
              <dd>{t.company.address}</dd>
            </div>
            <div>
              <dt>{t.common.phone}</dt>
              <dd>
                <PhoneNumbers />
              </dd>
            </div>
          </dl>
        </div>
      </section>

      <CtaBand title={t.home.cta.title} text={t.home.cta.text} />
    </>
  );
}
