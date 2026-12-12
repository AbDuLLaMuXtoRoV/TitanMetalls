import { SIZE_TABLES, type SizeTable } from '../data/price-list';
import { fill, useI18n, type Lang } from '../i18n';
import { formatNumber } from '../lib/pipe';
import { LocalLink } from './ui/LocalLink';
import { Reveal } from './ui/Reveal';

/** "108 × 5" — the size as printed on the price list. Sheet widths and lengths are whole millimetres. */
export function tableSize(table: SizeTable, size: number[], lang: Lang): string {
  const [first, ...rest] = size;
  const parts = table.shape === 'sheet' ? [formatNumber(first, lang, 1), ...rest.map(String)] : size.map((n) => formatNumber(n, lang, 1));
  return parts.join(' × ');
}

/**
 * The sizes a category has in the company's price lists, other than the carbon seamless pipe
 * table (that one has the pipe selector). Each size starts a quote request with the size,
 * grade and unit already filled in. Prices are not shown.
 */
export function SizeTables({ category }: { category: string }) {
  const { t, lang, formatDate } = useI18n();
  const tables = SIZE_TABLES[category];
  if (!tables?.length) return null;
  const copy = t.product.tables;

  return (
    <div className="ptables">
      {tables.map((table, i) => {
        const text = copy[table.key];
        return (
          <Reveal key={table.key} className="ptable" delay={i * 80}>
            <div className="ptable__head">
              <h3>{text.title}</h3>
              <span>
                {text.meta} · {fill(t.selector.sizeCount, { n: table.sizes.length })}
              </span>
            </div>
            <ul className={table.shape === 'sheet' ? 'ptable__list ptable__list--wide' : 'ptable__list'}>
              {table.sizes.map((size) => {
                const label = tableSize(table, size, lang);
                const params = new URLSearchParams({
                  category,
                  product: fill(text.product, { size: label }),
                  spec: text.spec,
                  unit: table.unit,
                });
                return (
                  <li key={size.join('x')}>
                    <LocalLink to={`/quote?${params}`} className="ptable__size" aria-label={`${fill(text.product, { size: label })} — ${t.product.requestInfo}`}>
                      {label}
                    </LocalLink>
                  </li>
                );
              })}
            </ul>
            <p className="ptable__note">
              {'extra' in text && <>{text.extra} </>}
              {fill(copy.note, { date: formatDate(table.validFrom) })}
            </p>
          </Reveal>
        );
      })}
    </div>
  );
}
