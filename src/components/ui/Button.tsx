import type { ButtonHTMLAttributes, ReactNode } from 'react';
import { cx } from '../../lib/cx';
import { ArrowRight, ArrowUpRight } from './Icons';
import { LocalLink } from './LocalLink';

type Variant = 'primary' | 'outline';

interface CommonProps {
  variant?: Variant;
  size?: 'md' | 'lg';
  className?: string;
  children: ReactNode;
}

const classes = (variant: Variant, size: 'md' | 'lg', className?: string) =>
  cx('btn', `btn--${variant}`, `btn--${size}`, className);

/** Site link styled as a button (the path is localised automatically). */
export function ButtonLink({ to, variant = 'primary', size = 'md', className, children }: CommonProps & { to: string }) {
  return (
    <LocalLink to={to} className={classes(variant, size, className)}>
      <span className="btn__label">{children}</span>
    </LocalLink>
  );
}

/** tel: or external link styled as a button. Only links that leave the site carry an arrow. */
export function ButtonAnchor({ href, variant = 'outline', size = 'md', className, children }: CommonProps & { href: string }) {
  const external = href.startsWith('http');
  return (
    <a
      href={href}
      className={classes(variant, size, className)}
      {...(external ? { target: '_blank', rel: 'noopener noreferrer' } : {})}
    >
      <span className="btn__label">{children}</span>
      {external && <ArrowUpRight />}
    </a>
  );
}

export function Button({
  variant = 'primary',
  size = 'md',
  className,
  children,
  ...rest
}: CommonProps & ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button className={classes(variant, size, className)} {...rest}>
      <span className="btn__label">{children}</span>
    </button>
  );
}

/** Quiet text link with an arrow. */
export function TextLink({ to, children, className }: { to: string; children: ReactNode; className?: string }) {
  return (
    <LocalLink to={to} className={cx('text-link', className)}>
      <span>{children}</span>
      <ArrowRight />
    </LocalLink>
  );
}

/** The TextLink visual for elements that are already inside a link. */
export function TextLinkLabel({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <span className={cx('text-link', className)}>
      <span>{children}</span>
      <ArrowRight />
    </span>
  );
}
