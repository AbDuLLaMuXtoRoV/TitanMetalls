import { useCallback, useEffect, useRef, useState } from 'react';
import { useBlocker } from 'react-router';
import { errorMessage, get } from './api';
import { useT } from './i18n';

/** GET with loading / error / reload. Keeps the previous data while reloading (no flicker). */
export function useLoad<T>(path: string | null) {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(!!path);
  const [tick, setTick] = useState(0);

  useEffect(() => {
    if (!path) return;
    const ctrl = new AbortController();
    setLoading(true);
    get<T>(path, ctrl.signal)
      .then((d) => {
        setData(d);
        setError(null);
      })
      .catch((e) => {
        if ((e as Error).name !== 'AbortError') setError(errorMessage(e));
      })
      .finally(() => !ctrl.signal.aborted && setLoading(false));
    return () => ctrl.abort();
  }, [path, tick]);

  const reload = useCallback(() => setTick((t) => t + 1), []);
  return { data, setData, error, loading, reload };
}

/**
 * Warns before leaving with unsaved edits: in-app navigation (a confirm dialog) and
 * closing or reloading the tab (the browser's own prompt).
 */
export function useUnsavedWarning(dirty: boolean, confirm: (o: { title: string; message: string; confirmLabel: string; danger: boolean }) => Promise<boolean>) {
  // Programmatic redirects after a successful save pass { state: { saved: true } } and are never blocked.
  const blocker = useBlocker(({ currentLocation, nextLocation }) => dirty && currentLocation.pathname !== nextLocation.pathname && !(nextLocation.state as { saved?: boolean } | null)?.saved);
  const asking = useRef(false);
  const { t } = useT();

  useEffect(() => {
    if (blocker.state !== 'blocked' || asking.current) return;
    asking.current = true;
    void confirm({
      title: t('Leave without saving?'),
      message: t('Your changes on this page have not been saved. If you leave now they will be lost.'),
      confirmLabel: t('Leave page'),
      danger: true,
    }).then((ok) => {
      asking.current = false;
      if (ok) blocker.proceed();
      else blocker.reset();
    });
  }, [blocker, confirm, t]);

  useEffect(() => {
    if (!dirty) return;
    const onBeforeUnload = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = '';
    };
    window.addEventListener('beforeunload', onBeforeUnload);
    return () => window.removeEventListener('beforeunload', onBeforeUnload);
  }, [dirty]);
}

/** Immutable deep update helper for nested editor state: `update(draft, d => { d.tr.en.name = 'x' })`. */
export function produce<T>(value: T, recipe: (draft: T) => void): T {
  const copy = structuredClone(value);
  recipe(copy);
  return copy;
}

export function slugify(text: string): string {
  return text
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 80);
}
