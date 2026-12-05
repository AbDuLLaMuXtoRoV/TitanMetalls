import type { Category } from '../data/catalog';
import { CATEGORIES } from '../data/catalog';
import { useI18n } from '../i18n';
import { cx, pad } from '../lib/cx';
import { TextLinkLabel } from './ui/Button';
import { LocalLink } from './ui/LocalLink';
import { Photo } from './ui/Photo';
import { ProfileGlyph } from './ui/ProfileGlyph';

/** Position of a category in the full catalogue: 1-based, stable across filters. */
export function catalogIndex(category: Category): string {
  return pad(CATEGORIES.indexOf(category) + 1);
}

interface CategoryCardProps {
  category: Category;
  /** Layout variant used by the editorial grids. */
  size?: 'feature' | 'wide' | 'std' | 'compact';
  sizes?: string;
  headingLevel?: 'h2' | 'h3';
  className?: string;
}

/** A catalogue category: photograph, section glyph, name, one line of description and a link. */
export function CategoryCard({ category, size = 'std', sizes = '(max-width: 720px) 100vw, 33vw', headingLevel = 'h3', className }: CategoryCardProps) {
  const { t } = useI18n();
  const copy = t.products[category.slug as keyof typeof t.products];
  const Heading = headingLevel;
  const ratio = size === 'feature' ? undefined : size === 'wide' ? '16 / 7' : size === 'compact' ? '3 / 2' : '4 / 3';

  return (
    <article className={cx('ccard', `ccard--${size}`, className)}>
      <LocalLink to={`/products/${category.slug}`} className="ccard__link" data-cursor="">
        <div className="ccard__frame">
          <Photo image={category.image} alt="" ratio={ratio} sizes={sizes} focus={category.focus} className="ccard__photo" />
          <span className="ccard__glare" aria-hidden="true" />
        </div>
        <div className="ccard__body">
          <div className="ccard__meta" aria-hidden="true">
            <span className="ccard__index">{catalogIndex(category)}</span>
            <ProfileGlyph kind={category.glyph} className="ccard__glyph" />
          </div>
          <Heading className="ccard__title">{copy.name}</Heading>
          <p className="ccard__text">{copy.short}</p>
          <TextLinkLabel className="ccard__cta">{t.common.viewProducts}</TextLinkLabel>
        </div>
      </LocalLink>
    </article>
  );
}
