import { useEffect, useRef } from 'react';
import { canAnimate } from '../../lib/motion';

interface CounterProps {
  value: number;
  /** Formats each frame's value (locale grouping, decimals). */
  format?: (n: number) => string;
  duration?: number;
  delay?: number;
  className?: string;
}

/**
 * A number that counts up from zero the first time it scrolls into view.
 * The server renders the final figure, so the page reads correctly without scripts.
 */
export function Counter({ value, format = (n) => String(Math.round(n)), duration = 1800, delay = 0, className }: CounterProps) {
  const ref = useRef<HTMLSpanElement>(null);
  // The formatter is read through a ref: callers often pass a new function on every render
  // (a language switch, for one), which must not restart the count.
  const formatRef = useRef(format);
  formatRef.current = format;

  useEffect(() => {
    const el = ref.current;
    if (!el || !canAnimate() || !('IntersectionObserver' in window)) return;
    const format = (n: number) => formatRef.current(n);
    // Hold at zero until it is seen, unless it is already on screen.
    const r = el.getBoundingClientRect();
    const onScreen = r.top < window.innerHeight && r.bottom > 0;
    el.textContent = format(0);
    let raf = 0;
    let timer = 0;

    const run = () => {
      const t0 = performance.now();
      const step = (now: number) => {
        const p = Math.min(1, (now - t0) / duration);
        const eased = 1 - Math.pow(1 - p, 4);
        el.textContent = format(p < 1 ? value * eased : value);
        if (p < 1) raf = requestAnimationFrame(step);
      };
      raf = requestAnimationFrame(step);
    };

    const observer = new IntersectionObserver(
      (entries) => {
        if (!entries.some((e) => e.isIntersecting)) return;
        observer.disconnect();
        timer = window.setTimeout(run, delay + (onScreen ? 300 : 0));
      },
      { threshold: 0.4 },
    );
    observer.observe(el);
    return () => {
      observer.disconnect();
      cancelAnimationFrame(raf);
      clearTimeout(timer);
      el.textContent = format(value);
    };
  }, [value, duration, delay]);

  return (
    <span ref={ref} className={className}>
      {format(value)}
    </span>
  );
}
