import { useEffect, useRef, useState } from 'react';
import { Link, useLocation } from 'react-router';
import { SITE } from '../../data/site';
import { useScrolled } from '../../hooks/useScrolled';
import { DICTIONARIES, LANGS, stripLang, useI18n } from '../../i18n';
import { cx } from '../../lib/cx';
import { ButtonLink } from '../ui/Button';
import { LocalLink, LocalNavLink } from '../ui/LocalLink';
import { Logo } from '../ui/Logo';
import { PhoneNumbers } from '../ui/PhoneNumbers';

const MAIN = [
  { to: '/', key: 'home' },
  { to: '/about', key: 'about' },
  { to: '/products', key: 'products' },
  { to: '/delivery', key: 'delivery' },
  { to: '/contacts', key: 'contacts' },
] as const;

/** The mobile menu has room for the secondary page as well. */
const MOBILE = [...MAIN.slice(0, 4), { to: '/industries', key: 'industries' }, { to: '/vacancies', key: 'vacancies' }, MAIN[4]] as const;

/** EN / RU / UZ — each link opens the current page in that language. */
export function LanguageSwitch({ className }: { className?: string }) {
  const { lang, pathIn, t } = useI18n();
  return (
    <nav className={cx('lang', className)} aria-label={t.common.language}>
      {LANGS.map((l) => (
        <Link
          key={l}
          to={pathIn(l)}
          className="lang__btn"
          hrefLang={l}
          lang={l}
          // The spoken name starts with the letters on screen ("EN — English"), so voice control can find the link by what is shown.
          aria-label={`${DICTIONARIES[l].meta.short} — ${DICTIONARIES[l].meta.label}`}
          aria-current={l === lang ? 'true' : undefined}
          state={{ keepScroll: true }}
          replace
        >
          {DICTIONARIES[l].meta.short}
        </Link>
      ))}
    </nav>
  );
}

export function Header() {
  const { t } = useI18n();
  const { pathname } = useLocation();
  const bare = stripLang(pathname);
  const scrolled = useScrolled(24);
  const [open, setOpen] = useState(false);
  const toggleRef = useRef<HTMLButtonElement>(null);

  useEffect(() => setOpen(false), [pathname]);

  useEffect(() => {
    if (!open) return;
    const previous = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setOpen(false);
        toggleRef.current?.focus();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => {
      document.body.style.overflow = previous;
      window.removeEventListener('keydown', onKey);
    };
  }, [open]);

  useEffect(() => {
    const mq = window.matchMedia('(min-width: 1080px)');
    const onChange = () => mq.matches && setOpen(false);
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);

  return (
    <header className={cx('header', scrolled && 'is-solid', open && 'is-open')}>
      <div className="wrap header__bar">
        <LocalLink to="/" className="header__logo" aria-label={t.common.homeLink}>
          <Logo />
        </LocalLink>

        <nav className="header__nav" aria-label={t.common.mainNavigation}>
          {MAIN.map((item) => (
            <LocalNavLink key={item.to} to={item.to} className="header__link">
              {t.nav[item.key]}
            </LocalNavLink>
          ))}
        </nav>

        <div className="header__actions">
          <LanguageSwitch className="header__lang" />
          {bare !== '/quote' && (
            <ButtonLink to="/quote" className="header__cta">
              {t.common.requestQuote}
            </ButtonLink>
          )}
          <button
            ref={toggleRef}
            type="button"
            className="header__toggle"
            aria-expanded={open}
            aria-controls="mobile-menu"
            aria-label={open ? t.common.close : t.common.menu}
            onClick={() => setOpen((value) => !value)}
          >
            <span aria-hidden="true" />
            <span aria-hidden="true" />
          </button>
        </div>
      </div>

      <div id="mobile-menu" className="menu theme-dark" inert={!open} aria-hidden={!open}>
        <div className="menu__inner wrap">
          <nav className="menu__nav" aria-label={t.common.mainNavigation}>
            {MOBILE.map((item, i) => (
              <LocalNavLink
                key={item.to}
                to={item.to}
                className="menu__link"
                style={{ transitionDelay: open ? `${100 + i * 40}ms` : '0ms' }}
              >
                {t.nav[item.key]}
              </LocalNavLink>
            ))}
          </nav>
          <div className="menu__foot" style={{ transitionDelay: open ? '380ms' : '0ms' }}>
            <ButtonLink to="/quote" size="lg" className="menu__cta">
              {t.common.requestQuote}
            </ButtonLink>
            <div className="menu__contacts">
              <PhoneNumbers className="menu__phones" />
              <a href={SITE.telegram.href} target="_blank" rel="noopener noreferrer">
                Telegram {SITE.telegram.handle}
              </a>
            </div>
            <LanguageSwitch />
          </div>
        </div>
      </div>
    </header>
  );
}
