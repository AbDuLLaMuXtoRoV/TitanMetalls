import { useEffect, useState } from 'react';
import { Link, NavLink, Outlet, useLocation } from 'react-router';
import type { Permission } from '../../shared/types';
import { ROLE_LABELS } from '../../shared/types';
import { useAuth } from './auth';
import { Icon, type IconName } from './icons';
import { useLive, useLiveEvent } from './live';
import { cx, useFeedback } from './ui';

interface NavEntry {
  to: string;
  label: string;
  icon: IconName;
  permission?: Permission;
  badge?: 'inquiries';
}

const NAV: { title?: string; items: NavEntry[] }[] = [
  { items: [{ to: '/', label: 'Overview', icon: 'overview' }] },
  {
    title: 'Content',
    items: [
      { to: '/products', label: 'Products', icon: 'products' },
      { to: '/categories', label: 'Categories', icon: 'categories' },
      { to: '/pages', label: 'Pages', icon: 'pages' },
      { to: '/industries', label: 'Industries', icon: 'industries' },
      { to: '/news', label: 'News', icon: 'news' },
      { to: '/media', label: 'Media library', icon: 'media' },
    ],
  },
  {
    title: 'Customers',
    items: [{ to: '/inquiries', label: 'Inquiries', icon: 'inquiries', permission: 'inquiries.read', badge: 'inquiries' }],
  },
  {
    title: 'Website',
    items: [
      { to: '/navigation', label: 'Navigation', icon: 'navigation' },
      { to: '/translations', label: 'Translations', icon: 'translations' },
      { to: '/seo', label: 'SEO', icon: 'seo' },
      { to: '/settings', label: 'General settings', icon: 'settings' },
    ],
  },
  {
    title: 'Administration',
    items: [
      { to: '/users', label: 'Users & roles', icon: 'users', permission: 'users.manage' },
      { to: '/activity', label: 'Activity log', icon: 'activity' },
    ],
  },
];

export function Shell() {
  const { user, can, logout } = useAuth();
  const { unread, connected } = useLive();
  const { toast } = useFeedback();
  const [drawer, setDrawer] = useState(false);
  const location = useLocation();

  useEffect(() => setDrawer(false), [location.pathname]);

  useLiveEvent('inquiry', (data) => {
    const name = typeof data.name === 'string' ? data.name : 'A visitor';
    toast('info', `New inquiry from ${name}${typeof data.product === 'string' ? ` — ${data.product}` : ''}.`);
  });

  if (!user) return null;
  const initials = user.name
    .split(/\s+/)
    .map((p) => p[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();

  return (
    <div className={cx('a-app', drawer && 'is-drawer-open')}>
      <a href="#a-main" className="a-skip">
        Skip to content
      </a>
      <aside className="a-sidebar" aria-label="Admin sections">
        <Link to="/" className="a-brand" aria-label="TITAN METALLS admin — overview">
          <svg viewBox="0 0 40 40" width="26" height="26" aria-hidden="true">
            <path fill="currentColor" d="M2 3h36v7H23.5v6L20 20l-3.5-4v-6H2z M2 14h7l11 12.5L31 14h7v23h-7V24.6L20 37 9 24.6V37H2z" />
          </svg>
          <span>
            <b>TITAN</b> METALLS
          </span>
        </Link>
        <nav className="a-nav">
          {NAV.map((group, gi) => {
            const items = group.items.filter((i) => !i.permission || can(i.permission));
            if (!items.length) return null;
            return (
              <div key={gi} className="a-nav__group">
                {group.title && <p className="a-nav__title">{group.title}</p>}
                <ul>
                  {items.map((item) => (
                    <li key={item.to}>
                      <NavLink to={item.to} end={item.to === '/'} className="a-nav__link" title={item.label}>
                        <Icon name={item.icon} />
                        <span className="a-nav__label">{item.label}</span>
                        {item.badge === 'inquiries' && unread > 0 && (
                          <span className="a-nav__badge" aria-label={`${unread} unread`}>
                            {unread > 99 ? '99+' : unread}
                          </span>
                        )}
                      </NavLink>
                    </li>
                  ))}
                </ul>
              </div>
            );
          })}
        </nav>
        <div className="a-sidebar__foot">
          <NavLink to="/account" className="a-user" title="Your account">
            <span className="a-user__avatar">{initials}</span>
            <span className="a-user__text">
              <b>{user.name}</b>
              <small>{ROLE_LABELS[user.role]}</small>
            </span>
          </NavLink>
          <button type="button" className="a-nav__link a-signout" onClick={() => void logout()} title="Sign out">
            <Icon name="logout" />
            <span className="a-nav__label">Sign out</span>
          </button>
        </div>
      </aside>
      <button type="button" className="a-scrim" aria-label="Close menu" onClick={() => setDrawer(false)} tabIndex={-1} />

      <div className="a-body">
        <header className="a-topbar">
          <button type="button" className="a-btn a-btn--ghost a-btn--icon a-topbar__menu" aria-label="Open menu" aria-expanded={drawer} onClick={() => setDrawer(true)}>
            <Icon name="menu" />
          </button>
          <span className="a-topbar__brand">TITAN METALLS</span>
          <span className={cx('a-live', connected ? 'is-on' : 'is-off')} title={connected ? 'Live updates connected' : 'Reconnecting to live updates…'}>
            <i aria-hidden="true" />
            {connected ? 'Live' : 'Reconnecting…'}
          </span>
          <a className="a-btn a-btn--ghost a-btn--sm" href="/" target="_blank" rel="noopener noreferrer">
            <Icon name="external" size={16} />
            <span>View website</span>
          </a>
        </header>
        <main id="a-main" className="a-main" tabIndex={-1}>
          <Outlet />
        </main>
      </div>
    </div>
  );
}
