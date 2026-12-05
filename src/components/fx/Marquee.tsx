import { useEffect, useRef, type ReactNode } from 'react';
import { canAnimate, scrollState } from '../../lib/motion';
import { cx } from '../../lib/cx';

interface MarqueeProps {
  items: ReactNode[];
  /** Base speed in px per second; scrolling the page adds to it and can reverse it. */
  speed?: number;
  className?: string;
  label?: string;
}

/**
 * An endless band of words. It drifts on its own, speeds up with the page scroll and
 * leans into the direction of travel. The track is rendered twice so the loop is seamless.
 */
export function Marquee({ items, speed = 60, className, label }: MarqueeProps) {
  const rootRef = useRef<HTMLDivElement>(null);
  const trackRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const root = rootRef.current;
    const track = trackRef.current;
    if (!root || !track || !canAnimate()) return;

    let x = 0;
    let direction = -1;
    let skew = 0;
    let last = performance.now();
    let raf = 0;
    let visible = false;

    const frame = (now: number) => {
      const dt = Math.min((now - last) / 1000, 0.05);
      last = now;
      const v = scrollState.velocity;
      if (Math.abs(v) > 0.5) direction = v > 0 ? -1 : 1;
      const boost = Math.min(Math.abs(v) * 28, 900);
      x += direction * (speed + boost) * dt;
      const width = track.scrollWidth / 2;
      if (width > 0) {
        if (x <= -width) x += width;
        if (x > 0) x -= width;
      }
      skew += (Math.max(-8, Math.min(8, v * -0.35)) - skew) * 0.12;
      track.style.transform = `translate3d(${x.toFixed(2)}px, 0, 0) skewX(${skew.toFixed(2)}deg)`;
      raf = requestAnimationFrame(frame);
    };

    const observer = new IntersectionObserver(([entry]) => {
      const next = entry.isIntersecting;
      if (next === visible) return;
      visible = next;
      cancelAnimationFrame(raf);
      if (visible) {
        last = performance.now();
        raf = requestAnimationFrame(frame);
      }
    });
    observer.observe(root);
    return () => {
      observer.disconnect();
      cancelAnimationFrame(raf);
    };
  }, [speed]);

  const run = (copy: number) =>
    items.map((item, i) => (
      <span key={`${copy}-${i}`} className={cx('marquee__item', i % 2 === 1 && 'marquee__item--outline')}>
        {item}
        <span className="marquee__sep" aria-hidden="true" />
      </span>
    ));

  return (
    <div ref={rootRef} className={cx('marquee', className)} role={label ? 'img' : undefined} aria-label={label} aria-hidden={label ? undefined : true}>
      <div ref={trackRef} className="marquee__track" aria-hidden="true">
        {run(0)}
        {run(1)}
      </div>
    </div>
  );
}
