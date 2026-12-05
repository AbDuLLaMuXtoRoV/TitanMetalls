import { Link, NavLink, type LinkProps, type NavLinkProps } from 'react-router';
import { useI18n } from '../../i18n';

/** A router link to a site path in the active language ("/products" → "/ru/products"). */
export function LocalLink({ to, ...rest }: Omit<LinkProps, 'to'> & { to: string }) {
  const { path } = useI18n();
  return <Link to={path(to)} {...rest} />;
}

/** NavLink variant: marks the current section with aria-current. */
export function LocalNavLink({ to, end, ...rest }: Omit<NavLinkProps, 'to'> & { to: string }) {
  const { path } = useI18n();
  return <NavLink to={path(to)} end={end ?? to === '/'} {...rest} />;
}
