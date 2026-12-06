import { lazy, useEffect, useRef, type ComponentType } from 'react';

interface Optional {
  onError?: () => void;
}

/** Stands in for a component whose code could not be downloaded: renders nothing, reports once. */
function Unavailable({ onError }: Optional) {
  const report = useRef(onError);
  report.current = onError;
  useEffect(() => {
    report.current?.();
  }, []);
  return null;
}

/**
 * lazy() for an optional enhancement such as a 3D view. If its code cannot be downloaded
 * (a dropped connection, or an old page asking for a file replaced by a newer release), the
 * component reports through onError so the page can show its fallback — instead of the failed
 * import reaching React and blanking the whole page.
 */
export function lazyOptional<P extends Optional>(load: () => Promise<{ default: ComponentType<P> }>) {
  return lazy(() => load().catch(() => ({ default: Unavailable as ComponentType<P> })));
}
