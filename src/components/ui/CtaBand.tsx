import type { CSSProperties } from 'react';
import { SITE } from '../../data/site';
import { useI18n } from '../../i18n';
import { cx } from '../../lib/cx';
import { ButtonAnchor, ButtonLink } from './Button';
import { Reveal } from './Reveal';

interface CtaBandProps {
  title: string;
  text: string;
  /** Where "Request a Quote" leads (may carry a prefilled category). */
  quoteTo?: string;
  quoteLabel?: string;
  theme?: 'dark' | 'charcoal';
}

/** Closing call to action: one decision, two ways to make it. */
export function CtaBand({ title, text, quoteTo = '/quote', quoteLabel, theme = 'charcoal' }: CtaBandProps) {
  const { t } = useI18n();
  return (
    <section className={cx('cta', `theme-${theme}`)} data-spotlight>
      <div className="cta__rings" aria-hidden="true">
        {Array.from({ length: 7 }, (_, i) => (
          <span key={i} style={{ '--i': i } as CSSProperties} />
        ))}
      </div>
      <div className="wrap cta__inner">
        <Reveal as="h2" className="cta__title">
          {title}
        </Reveal>
        <Reveal className="cta__side" delay={120}>
          <p className="t-lead">{text}</p>
          <div className="cta__actions">
            <ButtonLink to={quoteTo} size="lg">
              {quoteLabel ?? t.common.requestQuote}
            </ButtonLink>
            <ButtonAnchor href={SITE.phone.href} size="lg">
              {t.common.callUs}
            </ButtonAnchor>
          </div>
          <p className="cta__direct">
            <a href={SITE.phone.href}>{SITE.phone.display}</a>
            <a href={SITE.telegram.href} target="_blank" rel="noopener noreferrer">
              Telegram {SITE.telegram.handle}
            </a>
          </p>
        </Reveal>
      </div>
    </section>
  );
}
