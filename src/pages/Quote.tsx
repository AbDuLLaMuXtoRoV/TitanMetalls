import { QuoteForm } from '../components/QuoteForm';
import { PageHero } from '../components/ui/PageHero';
import { PhoneNumbers } from '../components/ui/PhoneNumbers';
import { SITE } from '../data/site';
import { useSeo } from '../hooks/useSeo';
import { useI18n } from '../i18n';
import { pad } from '../lib/cx';

/** Direct contact and what happens after sending — shared by the quote and contacts pages. */
export function QuoteAside() {
  const { t } = useI18n();
  const a = t.quote.aside;
  return (
    <aside className="quote-aside">
      <div className="quote-aside__block">
        <h2>{a.talkTitle}</h2>
        <p>{a.talkText}</p>
        <PhoneNumbers className="quote-aside__phones" linkClassName="quote-aside__phone" />
        <a href={SITE.telegram.href} target="_blank" rel="noopener noreferrer" className="quote-aside__tg">
          Telegram {SITE.telegram.handle}
        </a>
      </div>
      <div className="quote-aside__block">
        <h2>{a.nextTitle}</h2>
        <ol className="quote-aside__steps">
          {a.next.map((step, i) => (
            <li key={step}>
              <span>{pad(i + 1)}</span>
              {step}
            </li>
          ))}
        </ol>
      </div>
    </aside>
  );
}

export default function Quote() {
  const { t } = useI18n();
  const q = t.quote;
  useSeo({ title: q.seo.title, description: q.seo.description });

  return (
    <>
      <PageHero title={q.title} lead={q.lead} crumbs={[{ label: t.nav.quote }]} />
      <section className="section theme-white quote-page">
        <div className="wrap grid quote-layout">
          <div className="quote-layout__main">
            <QuoteForm />
          </div>
          <QuoteAside />
        </div>
      </section>
    </>
  );
}
