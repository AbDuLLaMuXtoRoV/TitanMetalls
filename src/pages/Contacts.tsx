import { QuoteForm } from '../components/QuoteForm';
import { ButtonAnchor } from '../components/ui/Button';
import { ArrowUpRight } from '../components/ui/Icons';
import { PageHero } from '../components/ui/PageHero';
import { PhoneNumbers } from '../components/ui/PhoneNumbers';
import { Reveal } from '../components/ui/Reveal';
import { SITE } from '../data/site';
import { useSeo } from '../hooks/useSeo';
import { useI18n } from '../i18n';
import { QuoteAside } from './Quote';

const YANDEX_LANG = { en: 'en_US', ru: 'ru_RU', uz: 'uz_UZ' } as const;

/** The company's own Yandex Maps listing: the exact location, with directions in Yandex. */
function ContactMap() {
  const { t, lang } = useI18n();
  const c = t.contacts;
  const { orgName, orgId, href, lon, lat } = SITE.yandexMaps;
  return (
    <figure className="cmap">
      <iframe
        className="cmap__frame"
        src={`https://yandex.uz/map-widget/v1/org/${orgName}/${orgId}/?ll=${lon}%2C${lat}&z=16&lang=${YANDEX_LANG[lang]}`}
        title={c.mapLabel}
        loading="lazy"
        allowFullScreen
      />
      <figcaption className="cmap__caption">
        <strong>{c.mapTitle}</strong>
        <ButtonAnchor href={href} className="cmap__link">
          {c.mapLink}
        </ButtonAnchor>
      </figcaption>
    </figure>
  );
}

export default function Contacts() {
  const { t } = useI18n();
  const c = t.contacts;
  useSeo({ title: c.seo.title, description: c.seo.description });

  return (
    <>
      <PageHero title={c.title} lead={c.lead} crumbs={[{ label: t.nav.contacts }]} />

      <section className="section theme-light contacts">
        <div className="wrap grid contacts__grid">
          <div className="contacts__list">
            <Reveal className="contact contact--phone">
              <h2 className="contact__label">{t.common.phone}</h2>
              <PhoneNumbers className="contact__phones" linkClassName="contact__phone" />
            </Reveal>
            <Reveal className="contact" delay={60}>
              <h2 className="contact__label">Telegram</h2>
              <ul className="contact__links">
                <li>
                  <a href={SITE.telegram.href} target="_blank" rel="noopener noreferrer">
                    <span>{SITE.telegram.handle}</span>
                    <small>{c.sales}</small>
                    <ArrowUpRight />
                  </a>
                </li>
                <li>
                  <a href={SITE.telegramChannel.href} target="_blank" rel="noopener noreferrer">
                    <span>{SITE.telegramChannel.handle}</span>
                    <small>{c.channel}</small>
                    <ArrowUpRight />
                  </a>
                </li>
              </ul>
            </Reveal>
            <Reveal className="contact" delay={120}>
              <h2 className="contact__label">{t.common.email}</h2>
              {/* Shown exactly as supplied; not a mail link until the domain is confirmed. */}
              <p className="contact__value">{SITE.email}</p>
              <p className="contact__note">{t.company.emailNote}</p>
            </Reveal>
            <Reveal className="contact" delay={180}>
              <h2 className="contact__label">{t.common.address}</h2>
              <address className="contact__value">{t.company.address}</address>
            </Reveal>
          </div>
          <ContactMap />
        </div>
      </section>

      <section className="section theme-white contacts-form" id="request">
        <div className="wrap grid quote-layout">
          <div className="quote-layout__main">
            <Reveal as="h2" className="t-h2">
              {c.formTitle}
            </Reveal>
            <p className="t-lead quote-layout__lead">{c.formText}</p>
            <QuoteForm />
          </div>
          <QuoteAside />
        </div>
      </section>
    </>
  );
}
