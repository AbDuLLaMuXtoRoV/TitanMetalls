import { ButtonAnchor, ButtonLink } from '../components/ui/Button';
import { PageHero } from '../components/ui/PageHero';
import { Reveal } from '../components/ui/Reveal';
import { SITE } from '../data/site';
import { useSeo } from '../hooks/useSeo';
import { fill, useI18n } from '../i18n';

/**
 * Work at TITAN METALLS. No positions are listed: the company asks applicants to call its
 * jobs number to hear about current openings and terms.
 */
export default function Vacancies() {
  const { t } = useI18n();
  const v = t.vacancies;
  useSeo({ title: v.seo.title, description: fill(v.seo.description, { phone: SITE.jobsPhone.display }) });

  return (
    <>
      <PageHero title={v.title} lead={v.lead} crumbs={[{ label: t.nav.vacancies }]} />

      <section className="section theme-light jobs">
        <div className="wrap grid jobs__grid">
          <Reveal className="jobs__call">
            <h2 className="contact__label">{v.phoneLabel}</h2>
            <a href={SITE.jobsPhone.href} className="jobs__phone">
              {SITE.jobsPhone.display}
            </a>
            <p className="jobs__text">{v.callText}</p>
            <ButtonAnchor href={SITE.jobsPhone.href} variant="primary" size="lg">
              {v.call}
            </ButtonAnchor>
          </Reveal>

          <Reveal className="jobs__aside" delay={100}>
            <h2 className="t-h3">{v.askTitle}</h2>
            <ul className="jobs__list">
              {v.ask.map((item) => (
                <li key={item}>{item}</li>
              ))}
            </ul>
            <div className="jobs__orders">
              <p>{fill(v.ordersNote, { phone: SITE.phone.display })}</p>
              <ButtonLink to="/contacts" variant="outline">
                {t.nav.contacts}
              </ButtonLink>
            </div>
          </Reveal>
        </div>
      </section>
    </>
  );
}
