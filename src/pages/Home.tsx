import { lazy, Suspense, useEffect, useRef, useState, type CSSProperties } from 'react';
import { CategoryCard, catalogIndex } from '../components/CategoryCard';
import { Counter } from '../components/fx/Counter';
import { Marquee } from '../components/fx/Marquee';
import { SplitText, splitLength } from '../components/fx/SplitText';
import { SizeChart } from '../components/home/SizeChart';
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
import { canAnimate, clamp, viewProgress } from '../lib/motion';
import { pipeSizes } from '../lib/pipe';
import { seamlessDiameters } from '../data/pipe-sizes';

const HeroScene = lazy(() => import('../components/fx/HeroScene'));

/** A device that asks for less data or is clearly low-end keeps the photograph. */
function lowEndDevice(): boolean {
  const nav = navigator as Navigator & { deviceMemory?: number; connection?: { saveData?: boolean } };
  return !!nav.connection?.saveData || (nav.hardwareConcurrency ?? 8) <= 2 || (nav.deviceMemory ?? 8) < 4;
}

/**
 * WebGL is worth starting only with motion allowed, a capable device and a context available.
 * Devices that pass but turn out slow are caught by HeroScene's own frame-rate watch.
 */
function useLiveHero(): boolean {
  const [live, setLive] = useState(false);
  useEffect(() => {
    if (!canAnimate() || lowEndDevice()) return;
    try {
      const probe = document.createElement('canvas');
      if (!probe.getContext('webgl2') && !probe.getContext('webgl')) return;
    } catch {
      return; // the photograph stays
    }
    // Setting up WebGL (shaders, lighting) can hold the main thread for a moment on a first
    // visit, so it waits until the curtain and the title have finished animating, then for an
    // idle moment. Until then the photograph is the hero; the 3D fades in over it.
    const root = document.documentElement;
    const introAt = Number(root.getAttribute('data-intro-at'));
    const settled = root.classList.contains('has-intro') && Number.isFinite(introAt) ? introAt + 3800 : 1900;
    let idle = 0;
    const timer = window.setTimeout(() => {
      if ('requestIdleCallback' in window) idle = window.requestIdleCallback(() => setLive(true), { timeout: 800 });
      else setLive(true);
    }, Math.max(0, settled - performance.now()));
    return () => {
      clearTimeout(timer);
      if (idle) window.cancelIdleCallback(idle);
    };
  }, []);
  return live;
}

function Hero() {
  const { t } = useI18n();
  const h = t.home.hero;
  const live = useLiveHero();
  const [ready, setReady] = useState(false);
  const [failed, setFailed] = useState(false);
  return (
    <section className={cx('hero theme-dark', ready && !failed && 'hero--live')}>
      <div className="hero__media" aria-hidden="true">
        <Photo image="hero-pipes" alt="" eager still sizes="100vw" focus="50% 55%" />
      </div>
      {live && !failed && (
        <Suspense fallback={null}>
          <HeroScene onReady={() => setReady(true)} onError={() => setFailed(true)} />
        </Suspense>
      )}
      <div className="hero__grain" aria-hidden="true" />
      <div className="wrap hero__inner">
        <h1 className="hero__title" aria-label={`${h.line1} ${h.line2}`}>
          <span className="hero__line">
            <SplitText text={h.line1} />
          </span>
          <span className="hero__line">
            <SplitText text={h.line2} start={splitLength(h.line1)} accentStop />
          </span>
        </h1>
        <div className="hero__foot rise rise--late">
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
        <p className="hero__indicator rise rise--later">
          <b>
            <Counter value={SITE.yearsOnMarket} duration={1600} delay={900} />
          </b>
          <span>{h.indicator.replace(/^\d+\s*/, '')}</span>
        </p>
      </div>
      <nav className="hero__index wrap" aria-label={t.home.range.title}>
        <ol>
          {CATEGORIES.map((c, i) => (
            <li key={c.slug} style={{ '--n': i } as CSSProperties}>
              <LocalLink to={`/products/${c.slug}`}>
                <span className="hero__index-n">{catalogIndex(c)}</span>
                {t.products[c.slug as keyof typeof t.products].name}
              </LocalLink>
            </li>
          ))}
        </ol>
      </nav>
      <div className="hero__scroll" aria-hidden="true">
        <span>{t.fx.scroll}</span>
        <i />
      </div>
    </section>
  );
}

/** Product names running across the page, between the hero and the first section. */
function ProductBand() {
  const { t } = useI18n();
  const names = CATEGORIES.map((c) => t.products[c.slug as keyof typeof t.products].name);
  return (
    <div className="band theme-dark">
      <Marquee items={names} speed={55} />
    </div>
  );
}

/** Four figures, all taken from confirmed facts or counted from the price list. */
function Stats() {
  const { t, lang } = useI18n();
  const s = t.fx.stats;
  const dMin = seamlessDiameters[0];
  const dMax = seamlessDiameters[seamlessDiameters.length - 1];
  const items = [
    { value: <Counter value={SITE.yearsOnMarket} />, label: s.years },
    { value: <Counter value={CATEGORIES.length} delay={120} />, label: s.categories },
    { value: <Counter value={pipeSizes.length} delay={240} />, label: s.sizes },
    {
      value: (
        <>
          <Counter value={dMin} delay={360} />
          <span className="stats__dash">–</span>
          <Counter value={dMax} delay={360} format={(v) => new Intl.NumberFormat(lang === 'en' ? 'en-US' : 'ru-RU').format(Math.round(v))} />
        </>
      ),
      label: s.range,
    },
  ];
  return (
    <section className="stats theme-charcoal" data-spotlight>
      <div className="wrap">
        <Reveal as="h2" className="stats__title">
          {s.title}
        </Reveal>
        <ul className="stats__grid">
          {items.map((item, i) => (
            <Reveal as="li" key={i} className="stats__item" delay={i * 90}>
              <span className="stats__value">{item.value}</span>
              <span className="stats__rule" aria-hidden="true" />
              <span className="stats__label">{item.label}</span>
            </Reveal>
          ))}
        </ul>
      </div>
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
  const listRef = useRef<HTMLOListElement>(null);
  const [active, setActive] = useState(0);
  const [progress, setProgress] = useState(0);

  useEffect(() => {
    const list = listRef.current;
    if (!list || !('IntersectionObserver' in window)) return;
    const items = Array.from(list.querySelectorAll<HTMLElement>('.why__item'));
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) setActive(items.indexOf(entry.target as HTMLElement));
        }
      },
      { rootMargin: '-45% 0px -45% 0px' },
    );
    items.forEach((item) => observer.observe(item));
    const onScroll = () => setProgress(clamp((window.innerHeight * 0.5 - list.getBoundingClientRect().top) / list.offsetHeight));
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => {
      observer.disconnect();
      window.removeEventListener('scroll', onScroll);
    };
  }, []);

  return (
    <section className="section theme-dark why">
      <div className="wrap grid why__grid">
        <div className="why__head">
          <Reveal as="h2" className="t-h2">
            {t.home.why.title}
          </Reveal>
          <div className="why__counter" aria-hidden="true">
            <span key={active} className="why__counter-n">
              {pad(active + 1)}
            </span>
            <span className="why__counter-of">/ {pad(t.home.why.items.length)}</span>
          </div>
          <Photo image="stock-racks" ratio="4 / 5" sizes="(max-width: 960px) 100vw, 34vw" className="why__photo" />
        </div>
        <ol ref={listRef} className="why__list" style={{ '--p': progress } as CSSProperties}>
          {t.home.why.items.map((item, i) => (
            <Reveal as="li" key={item.title} className={cx('why__item', i === active && 'is-active')} delay={i * 80}>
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
        <UzMap className="home-delivery__map" caption={false} live />
      </div>
    </section>
  );
}

export function ProcessSteps({ steps }: { steps: { title: string; text: string }[] }) {
  const wrapRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const wrap = wrapRef.current;
    if (!wrap || !canAnimate()) return;
    wrap.classList.add('is-linked');
    let raf = 0;
    const update = () => {
      raf = 0;
      // Filled from when the steps reach the lower third of the screen until they reach the top third.
      const p = clamp((viewProgress(wrap) - 0.28) / 0.4);
      wrap.style.setProperty('--p', p.toFixed(3));
      wrap.querySelectorAll<HTMLElement>('.process__step').forEach((step, i) => {
        step.classList.toggle('is-passed', p >= (steps.length > 1 ? i / (steps.length - 1) : 1) - 0.001);
      });
    };
    const onScroll = () => {
      if (!raf) raf = requestAnimationFrame(update);
    };
    update();
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onScroll);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', onScroll);
    };
  }, [steps.length]);

  return (
    <div ref={wrapRef} className="process-wrap">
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
    </div>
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
      <ProductBand />
      <About />
      <Stats />
      <Range />
      <SizeChart />
      <Delivery />
      <Why />
      <Process />
      <CtaBand title={t.home.cta.title} text={t.home.cta.text} theme="dark" />
    </>
  );
}
