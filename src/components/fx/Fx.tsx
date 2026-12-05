import { useEffect, useRef } from 'react';
import { useLocation } from 'react-router';
import Lenis from 'lenis';
import { canAnimate, clamp, finePointer, lerp, scrollState } from '../../lib/motion';
import { useI18n } from '../../i18n';

/** Photographs that drift slower than the page as it scrolls. */
const PARALLAX = '.page-hero__media img, .why__photo img, .ccard--feature .ccard__photo img, .ccard--wide .ccard__photo img, .product-hero__media img, .about-hero img';

/**
 * Site-wide motion layer, mounted once in the layout:
 * smooth scrolling, a reading-progress bar, a cursor ring with labels, magnetic buttons,
 * tilting category cards, spotlight surfaces and photo parallax.
 * Nothing here renders on the server or runs under reduced motion; touch screens get only
 * the progress bar and parallax.
 */
export function Fx() {
  const { pathname } = useLocation();
  const { t } = useI18n();
  const barRef = useRef<HTMLDivElement>(null);
  const ringRef = useRef<HTMLDivElement>(null);
  const labelRef = useRef<HTMLSpanElement>(null);
  const lenisRef = useRef<Lenis | null>(null);
  const parallaxRef = useRef<HTMLElement[]>([]);
  const viewLabel = useRef(t.fx.view);
  viewLabel.current = t.fx.view;

  // Smooth scrolling (wheel and trackpad only; touch keeps native scrolling).
  useEffect(() => {
    if (!canAnimate()) return;
    const lenis = new Lenis({ lerp: 0.11, wheelMultiplier: 0.95, anchors: { offset: -96 } });
    lenisRef.current = lenis;
    document.documentElement.classList.add('has-smooth');

    // The mobile menu locks the page with overflow: hidden; pause smoothing while it is open.
    const lock = new MutationObserver(() => {
      if (document.body.style.overflow === 'hidden') lenis.stop();
      else lenis.start();
    });
    lock.observe(document.body, { attributes: true, attributeFilter: ['style'] });

    return () => {
      lock.disconnect();
      lenis.destroy();
      lenisRef.current = null;
      document.documentElement.classList.remove('has-smooth');
    };
  }, []);

  // New page: jump to the top without easing, and collect the photos that drift.
  useEffect(() => {
    // The layout has already set the scroll position for this page; make Lenis start from it.
    lenisRef.current?.scrollTo(window.scrollY, { immediate: true, force: true });
    lenisRef.current?.resize();
    const frame = requestAnimationFrame(() => {
      parallaxRef.current = canAnimate() ? Array.from(document.querySelectorAll<HTMLElement>(PARALLAX)) : [];
    });
    return () => cancelAnimationFrame(frame);
  }, [pathname]);

  // One animation loop for scroll-driven effects and the cursor.
  useEffect(() => {
    const motion = canAnimate();
    const pointer = motion && finePointer();
    const root = document.documentElement;
    if (pointer) root.classList.add('has-cursor');

    const mouse = { x: -100, y: -100 };
    const ring = { x: -100, y: -100 };
    let lastY = window.scrollY;
    let raf = 0;

    const loop = (time: number) => {
      lenisRef.current?.raf(time);

      const y = window.scrollY;
      scrollState.velocity = lerp(scrollState.velocity, y - lastY, 0.18);
      scrollState.y = y;
      lastY = y;

      const max = root.scrollHeight - window.innerHeight;
      if (barRef.current) barRef.current.style.transform = `scaleX(${max > 0 ? clamp(y / max) : 0})`;

      const vh = window.innerHeight;
      for (const img of parallaxRef.current) {
        const r = img.getBoundingClientRect();
        if (r.bottom < -100 || r.top > vh + 100) continue;
        const offset = (r.top + r.height / 2 - vh / 2) / vh; // -1 … 1 across the screen
        img.style.translate = `0 ${(offset * -6).toFixed(2)}%`;
        img.style.scale = '1.14';
      }

      if (pointer && ringRef.current) {
        ring.x = lerp(ring.x, mouse.x, 0.2);
        ring.y = lerp(ring.y, mouse.y, 0.2);
        ringRef.current.style.transform = `translate3d(${ring.x}px, ${ring.y}px, 0)`;
      }
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);

    if (!pointer) {
      return () => cancelAnimationFrame(raf);
    }

    let magnet: HTMLElement | null = null;
    let tilt: HTMLElement | null = null;

    const release = (el: HTMLElement | null, kind: 'magnet' | 'tilt') => {
      if (!el) return;
      if (kind === 'magnet') el.style.transform = '';
      else el.classList.remove('is-tilting');
    };

    const move = (event: PointerEvent) => {
      if (event.pointerType !== 'mouse') return;
      mouse.x = event.clientX;
      mouse.y = event.clientY;
      const target = event.target as Element | null;

      const ringEl = ringRef.current;
      if (ringEl) {
        const labelled = target?.closest<HTMLElement>('[data-cursor]');
        const interactive = target?.closest('a, button, input, select, textarea, label, [role="button"], [tabindex="0"]');
        const label = labelled ? labelled.dataset.cursor || viewLabel.current : '';
        if (labelRef.current && labelRef.current.textContent !== label) labelRef.current.textContent = label;
        ringEl.classList.toggle('is-label', !!label);
        ringEl.classList.toggle('is-hover', !label && !!interactive);
        ringEl.classList.add('is-on');
      }

      // Buttons lean toward the pointer.
      const btn = target?.closest<HTMLElement>('.btn') ?? null;
      if (btn !== magnet) {
        release(magnet, 'magnet');
        magnet = btn;
      }
      if (btn) {
        const r = btn.getBoundingClientRect();
        const dx = (event.clientX - (r.left + r.width / 2)) / r.width;
        const dy = (event.clientY - (r.top + r.height / 2)) / r.height;
        btn.style.transform = `translate3d(${(dx * 10).toFixed(1)}px, ${(dy * 8).toFixed(1)}px, 0)`;
      }

      // Category cards tilt in 3D with a glare that follows the pointer.
      const card = target?.closest<HTMLElement>('.ccard__link') ?? null;
      if (card !== tilt) {
        release(tilt, 'tilt');
        tilt = card;
      }
      if (card) {
        const r = card.getBoundingClientRect();
        const px = (event.clientX - r.left) / r.width;
        const py = (event.clientY - r.top) / r.height;
        card.classList.add('is-tilting');
        card.style.setProperty('--rx', `${((0.5 - py) * 7).toFixed(2)}deg`);
        card.style.setProperty('--ry', `${((px - 0.5) * 9).toFixed(2)}deg`);
        card.style.setProperty('--gx', `${(px * 100).toFixed(1)}%`);
        card.style.setProperty('--gy', `${(py * 100).toFixed(1)}%`);
      }

      // Surfaces with a light that follows the pointer.
      const spot = target?.closest<HTMLElement>('[data-spotlight]');
      if (spot) {
        const r = spot.getBoundingClientRect();
        spot.style.setProperty('--sx', `${event.clientX - r.left}px`);
        spot.style.setProperty('--sy', `${event.clientY - r.top}px`);
      }
    };

    const leave = () => {
      ringRef.current?.classList.remove('is-on');
      release(magnet, 'magnet');
      release(tilt, 'tilt');
      magnet = tilt = null;
    };
    const down = () => ringRef.current?.classList.add('is-down');
    const up = () => ringRef.current?.classList.remove('is-down');

    window.addEventListener('pointermove', move, { passive: true });
    document.documentElement.addEventListener('pointerleave', leave);
    window.addEventListener('pointerdown', down, { passive: true });
    window.addEventListener('pointerup', up, { passive: true });
    return () => {
      cancelAnimationFrame(raf);
      root.classList.remove('has-cursor');
      window.removeEventListener('pointermove', move);
      document.documentElement.removeEventListener('pointerleave', leave);
      window.removeEventListener('pointerdown', down);
      window.removeEventListener('pointerup', up);
    };
  }, []);

  // Route change: hide the label (the element under the pointer is gone).
  useEffect(() => {
    ringRef.current?.classList.remove('is-label', 'is-hover');
  }, [pathname]);

  return (
    <>
      <div className="fx-progress" aria-hidden="true">
        <div ref={barRef} className="fx-progress__bar" />
      </div>
      <div ref={ringRef} className="fx-cursor" aria-hidden="true">
        <span className="fx-cursor__ring" />
        <span ref={labelRef} className="fx-cursor__label" />
      </div>
    </>
  );
}
