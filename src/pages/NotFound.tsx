import { Navigate, useLocation } from 'react-router';
import { ButtonLink } from '../components/ui/Button';
import { LocalLink } from '../components/ui/LocalLink';
import { CATEGORIES, LEGACY_REDIRECTS } from '../data/catalog';
import { useSeo } from '../hooks/useSeo';
import { stripLang, useI18n } from '../i18n';

export default function NotFound() {
  const { t, path } = useI18n();
  const { pathname } = useLocation();
  const legacy = LEGACY_REDIRECTS[stripLang(pathname).replace(/\/+$/, '') || '/'];
  useSeo({ title: t.notFound.seo.title, description: t.notFound.seo.description, noindex: true });
  if (legacy) return <Navigate to={path(legacy)} replace />;

  return (
    <section className="theme-dark notfound">
      <div className="wrap notfound__inner">
        <p className="notfound__code" aria-hidden="true">
          404
        </p>
        <h1 className="t-h1">{t.notFound.title}</h1>
        <p className="t-lead notfound__text">{t.notFound.text}</p>
        <div className="notfound__actions">
          <ButtonLink to="/products">{t.common.viewCatalog}</ButtonLink>
          <ButtonLink to="/" variant="outline">
            {t.notFound.home}
          </ButtonLink>
        </div>
        <ul className="notfound__list">
          {CATEGORIES.map((c) => (
            <li key={c.slug}>
              <LocalLink to={`/products/${c.slug}`}>{t.products[c.slug as keyof typeof t.products].name}</LocalLink>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
