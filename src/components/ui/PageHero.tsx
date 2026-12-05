import type { ReactNode } from 'react';
import type { ImageKey } from '../../data/images';
import { useI18n } from '../../i18n';
import { cx } from '../../lib/cx';
import { LocalLink } from './LocalLink';
import { Photo } from './Photo';
import { SplitText } from '../fx/SplitText';

export interface Crumb {
  label: string;
  to?: string;
}

export function Breadcrumbs({ items, className }: { items: Crumb[]; className?: string }) {
  const { t } = useI18n();
  const all: Crumb[] = [{ label: t.nav.home, to: '/' }, ...items];
  return (
    <nav aria-label={t.common.breadcrumb} className={cx('crumbs', className)}>
      <ol>
        {all.map((item, i) => (
          <li key={i}>
            {item.to && i < all.length - 1 ? (
              <LocalLink to={item.to}>{item.label}</LocalLink>
            ) : (
              <span aria-current="page">{item.label}</span>
            )}
          </li>
        ))}
      </ol>
    </nav>
  );
}

interface PageHeroProps {
  title: string;
  lead?: string;
  image?: ImageKey;
  focus?: string;
  crumbs?: Crumb[];
  /** Extra content under the lead (actions, search…). */
  children?: ReactNode;
  className?: string;
}

/** Dark opening band of an inner page: photographic when an image is given, otherwise compact. */
export function PageHero({ title, lead, image, focus, crumbs, children, className }: PageHeroProps) {
  return (
    <section className={cx('page-hero theme-dark', image ? 'page-hero--image' : 'page-hero--plain', className)} data-spotlight>
      {image && (
        <div className="page-hero__media" aria-hidden="true">
          <Photo image={image} alt="" eager still focus={focus} sizes="100vw" />
        </div>
      )}
      <div className="wrap page-hero__inner">
        {crumbs && <Breadcrumbs items={crumbs} className="rise" />}
        <h1 className="t-h1 page-hero__title" aria-label={title}>
          <SplitText text={title} accentStop />
        </h1>
        {(lead || children) && (
          <div className="page-hero__foot rise" style={{ animationDelay: '160ms' }}>
            {lead && <p className="t-lead">{lead}</p>}
            {children && <div className="page-hero__extra">{children}</div>}
          </div>
        )}
      </div>
    </section>
  );
}
