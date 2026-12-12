import { SITE } from '../../data/site';
import { cx } from '../../lib/cx';

/**
 * TITAN METALLS symbol — a "TM" monogram cut like steel sections: the T is a flange whose
 * mitre-cut web nests into the V of the M. One 7-unit member thickness on a 40-unit grid.
 */
export function LogoMark({ size = 34, className }: { size?: number; className?: string }) {
  return (
    <svg viewBox="0 0 40 40" width={size} height={size} className={cx('logo-mark', className)} aria-hidden="true" focusable="false">
      <path
        fill="currentColor"
        d="M2 3h36v7H23.5v6L20 20l-3.5-4v-6H2z M2 14h7l11 12.5L31 14h7v23h-7V24.6L20 37 9 24.6V37H2z"
      />
    </svg>
  );
}

export function Logo({ className }: { className?: string }) {
  const [first, ...rest] = SITE.brand.split(' ');
  return (
    <span className={cx('logo', className)}>
      <LogoMark />
      <span className="logo__word" aria-hidden="true">
        <b>{first}</b>{' '}
        <span>{rest.join(' ')}</span>
      </span>
    </span>
  );
}
