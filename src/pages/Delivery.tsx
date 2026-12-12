import { CtaBand } from '../components/ui/CtaBand';
import { PlusIcon } from '../components/ui/Icons';
import { PageHero } from '../components/ui/PageHero';
import { imageUrl, Photo } from '../components/ui/Photo';
import { Reveal } from '../components/ui/Reveal';
import { UzMap } from '../components/UzMap';
import { useSeo } from '../hooks/useSeo';
import { useI18n } from '../i18n';
import { ProcessSteps } from './Home';

export default function Delivery() {
  const { t } = useI18n();
  const d = t.delivery;
  useSeo({ title: d.seo.title, description: d.seo.description, image: imageUrl('delivery-hero', 1600) });

  return (
    <>
      <PageHero title={d.title} lead={d.lead} image="delivery-hero" crumbs={[{ label: t.nav.delivery }]} />

      <section className="section theme-light delivery-map">
        <div className="wrap grid delivery-map__grid">
          <div className="delivery-map__copy">
            <Reveal as="h2" className="t-h2">
              {d.nationwide.title}
            </Reveal>
            <Reveal delay={100}>
              <p className="t-lead">{d.nationwide.text}</p>
            </Reveal>
            <Photo image="yard-pipes" ratio="4 / 3" sizes="(max-width: 960px) 100vw, 34vw" className="delivery-map__photo" />
          </div>
          <UzMap className="delivery-map__map" />
        </div>
      </section>

      <section className="section theme-white">
        <div className="wrap">
          <div className="head head--tight">
            <div className="head__main">
              <Reveal as="h2" className="t-h2">
                {d.process.title}
              </Reveal>
            </div>
          </div>
          <ProcessSteps steps={d.process.steps} />
        </div>
      </section>

      <section className="section theme-light faq">
        <div className="wrap grid">
          <Reveal as="h2" className="t-h2 faq__title">
            {d.faq.title}
          </Reveal>
          <div className="faq__list">
            {d.faq.items.map((item) => (
              <details key={item.q} className="faq__item">
                <summary>
                  <span>{item.q}</span>
                  <PlusIcon />
                </summary>
                <p>{item.a}</p>
              </details>
            ))}
          </div>
        </div>
      </section>

      <CtaBand title={d.contact.title} text={d.contact.text} />
    </>
  );
}
