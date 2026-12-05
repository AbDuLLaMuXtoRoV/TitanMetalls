/** Shared motion helpers. Every effect checks these before it starts. */

export const canAnimate = (): boolean =>
  typeof window !== 'undefined' && !window.matchMedia('(prefers-reduced-motion: reduce)').matches;

export const finePointer = (): boolean =>
  typeof window !== 'undefined' && window.matchMedia('(hover: hover) and (pointer: fine)').matches;

/**
 * Live scroll state, written by the global effects loop (components/fx/Fx.tsx) and read by
 * anything that reacts to scrolling speed (the marquee). Velocity is px per frame, smoothed.
 */
export const scrollState = { y: 0, velocity: 0 };

export const clamp = (v: number, min = 0, max = 1) => Math.min(max, Math.max(min, v));
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

/** How far an element has travelled through the viewport: 0 as it enters at the bottom, 1 as it leaves at the top. */
export function viewProgress(el: Element): number {
  const r = el.getBoundingClientRect();
  const vh = window.innerHeight;
  return clamp((vh - r.top) / (vh + r.height));
}
