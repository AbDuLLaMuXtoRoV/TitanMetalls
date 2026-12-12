import { SITE } from '../../data/site';
import { useI18n } from '../../i18n';
import { cx } from '../../lib/cx';

/**
 * Both company numbers, always shown together and labelled: sales first, then job enquiries.
 * Each place styles the links through `linkClassName`; the numbers come from Company settings.
 */
export function PhoneNumbers({ className, linkClassName }: { className?: string; linkClassName?: string }) {
  const { t } = useI18n();
  const numbers = [
    { ...SITE.phone, label: t.common.phoneSales },
    { ...SITE.jobsPhone, label: t.common.phoneJobs },
  ];
  return (
    <ul className={cx('phones', className)}>
      {numbers.map((n) => (
        <li key={n.href} className="phones__item">
          <a href={n.href} className={linkClassName}>
            {n.display}
          </a>
          <span className="phones__label">{n.label}</span>
        </li>
      ))}
    </ul>
  );
}
