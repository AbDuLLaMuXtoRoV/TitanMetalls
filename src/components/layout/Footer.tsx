import { CATEGORIES } from '../../data/catalog';
import { SITE } from '../../data/site';
import { useI18n } from '../../i18n';
import { ArrowUpRight } from '../ui/Icons';
import { LocalLink } from '../ui/LocalLink';
import { PhoneNumbers } from '../ui/PhoneNumbers';
import { Logo } from '../ui/Logo';
import { LanguageSwitch } from './Header';

const PAGES = [
  { to: '/', key: 'home' },
  { to: '/about', key: 'about' },
  { to: '/products', key: 'products' },
  { to: '/delivery', key: 'delivery' },
  { to: '/industries', key: 'industries' },
  { to: '/vacancies', key: 'vacancies' },
  { to: '/contacts', key: 'contacts' },
  { to: '/quote', key: 'quote' },
] as const;

export function Footer() {
  const { t } = useI18n();
  const year = new Date().getFullYear();

  return (
    <footer className="footer theme-dark">
      <div className="wrap footer__grid">
        <div className="footer__brand">
          <LocalLink to="/" aria-label={t.common.homeLink} className="footer__logo">
            <Logo />
          </LocalLink>
          <p className="footer__desc">{t.company.description}</p>
          <p className="footer__delivery">
            <span>{t.company.years}</span>
            <span>{t.company.deliveryLine}</span>
          </p>
        </div>

        <nav className="footer__col footer__col--products" aria-label={t.footer.products}>
          <h2 className="footer__heading">{t.footer.products}</h2>
          <ul>
            {CATEGORIES.map((c) => (
              <li key={c.slug}>
                <LocalLink to={`/products/${c.slug}`}>{t.products[c.slug as keyof typeof t.products].name}</LocalLink>
              </li>
            ))}
          </ul>
        </nav>

        <nav className="footer__col" aria-label={t.footer.navigation}>
          <h2 className="footer__heading">{t.footer.navigation}</h2>
          <ul>
            {PAGES.map((p) => (
              <li key={p.to}>
                <LocalLink to={p.to}>{t.nav[p.key]}</LocalLink>
              </li>
            ))}
          </ul>
        </nav>

        <div className="footer__col footer__col--contacts">
          <h2 className="footer__heading">{t.footer.contacts}</h2>
          <ul>
            <li>
              <PhoneNumbers linkClassName="footer__phone" />
            </li>
            <li>
              {/* The domain is not confirmed, so the address is text, not a mail link. */}
              <span className="footer__email">{SITE.email}</span>
            </li>
            <li>
              <address>{t.company.address}</address>
            </li>
          </ul>
          <h2 className="footer__heading footer__heading--spaced">{t.footer.follow}</h2>
          <ul className="footer__social">
            <li>
              <a href={SITE.telegram.href} target="_blank" rel="noopener noreferrer">
                <span>
                  {t.contacts.sales} <i>{SITE.telegram.handle}</i>
                </span>
                <ArrowUpRight />
              </a>
            </li>
            <li>
              <a href={SITE.telegramChannel.href} target="_blank" rel="noopener noreferrer">
                <span>
                  {t.contacts.channel} <i>{SITE.telegramChannel.handle}</i>
                </span>
                <ArrowUpRight />
              </a>
            </li>
          </ul>
        </div>
      </div>

      <div className="wrap footer__bottom">
        <p>
          © {year} {SITE.brand}. {t.footer.rights}
        </p>
        <p>
          {t.company.legalName} · {t.company.taxIdLabel} {SITE.taxId}
        </p>
        <p className="footer__demo">{t.footer.demo}</p>
        <LanguageSwitch className="footer__lang" />
      </div>
    </footer>
  );
}
