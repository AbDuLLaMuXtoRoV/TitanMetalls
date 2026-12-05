import { useEffect, useLayoutEffect, useRef } from 'react';
import { Navigate, Outlet, useLocation, useNavigationType } from 'react-router';
import { isLang, localePath, stripLang, useI18n } from '../../i18n';
import { Fx } from '../fx/Fx';
import { Footer } from './Footer';
import { Header } from './Header';

// useLayoutEffect warns during prerendering; the scroll reset only matters in the browser.
const useBrowserLayoutEffect = typeof window === 'undefined' ? useEffect : useLayoutEffect;

/** Scrolls to the top on forward navigation, or to the #hash target when one is present. */
function useScrollOnNavigate() {
  const { pathname, hash, state } = useLocation();
  const type = useNavigationType();
  // Switching language keeps the reader where they were on the page.
  const keep = (state as { keepScroll?: boolean } | null)?.keepScroll === true;

  useBrowserLayoutEffect(() => {
    if (type === 'POP' || hash || keep) return;
    window.scrollTo({ top: 0, left: 0, behavior: 'instant' });
  }, [pathname, hash, type, keep]);

  useEffect(() => {
    if (!hash) return;
    const frame = window.requestAnimationFrame(() => {
      document.getElementById(decodeURIComponent(hash.slice(1)))?.scrollIntoView({ block: 'start' });
    });
    return () => window.cancelAnimationFrame(frame);
  }, [pathname, hash]);
}

/**
 * The page-enter fade is for moving between pages. On the first load the page is already there
 * (prerendered), and fading it in over the light body made dark heroes flash grey; a language
 * switch keeps the same page (same <main>), so it does not fade either — only its titles rise again.
 * The fade is switched on (html.routed) at the first change of page, before that page is painted.
 */
function useRouteFade() {
  const page = stripLang(useLocation().pathname);
  const previous = useRef(page);
  useBrowserLayoutEffect(() => {
    if (page === previous.current) return;
    previous.current = page;
    document.documentElement.classList.add('routed');
  }, [page]);
}

/** Links from the previous site used ?lang=ru; the language now lives in the path. */
function useLegacyLangRedirect(): string | null {
  const { pathname, search, hash } = useLocation();
  const params = new URLSearchParams(search);
  const requested = params.get('lang');
  if (!requested) return null;
  params.delete('lang');
  const rest = params.toString();
  const target = isLang(requested) ? localePath(requested, stripLang(pathname)) : stripLang(pathname);
  return target + (rest ? `?${rest}` : '') + hash;
}

export function Layout() {
  const { t } = useI18n();
  const { pathname } = useLocation();
  const legacy = useLegacyLangRedirect();
  useScrollOnNavigate();
  useRouteFade();

  if (legacy) return <Navigate to={legacy} replace />;

  return (
    <>
      <a className="skip-link" href="#main">
        {t.common.skipToContent}
      </a>
      <Fx />
      <Header />
      {/* The key restarts the page-enter transition on every route change. */}
      <main id="main" key={stripLang(pathname)} className="page" tabIndex={-1}>
        <Outlet />
      </main>
      <Footer />
    </>
  );
}
