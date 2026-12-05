import { useEffect, useMemo, useRef, useState, type CSSProperties, type KeyboardEvent, type PointerEvent } from 'react';
import { useNavigate } from 'react-router';
import { Reveal } from '../ui/Reveal';
import { ArrowRight } from '../ui/Icons';
import { useI18n } from '../../i18n';
import { cx } from '../../lib/cx';
import { DEFAULT_PIPE, formatNumber, formatSize, insideDiameter, kgPerMetre, metresPerTonne, pipeSizes, type PipeSize } from '../../lib/pipe';

const W = 1000;
const H = 560;
const M = { l: 58, r: 26, t: 48, b: 58 };
const D_MIN = 13;
const D_MAX = 620;
const S_MAX = 14;
const X_TICKS = [16, 25, 40, 57, 89, 133, 219, 325, 530];
const Y_TICKS = [0, 2, 4, 6, 8, 10, 12, 14];

const x = (d: number) => M.l + ((Math.log(d) - Math.log(D_MIN)) / (Math.log(D_MAX) - Math.log(D_MIN))) * (W - M.l - M.r);
const y = (s: number) => H - M.b - (s / S_MAX) * (H - M.t - M.b);
const radius = (size: PipeSize) => 3.6 + Math.sqrt(kgPerMetre(size)) * 1.45;

interface Point {
  size: PipeSize;
  cx: number;
  cy: number;
  r: number;
  kg: number;
  order: number;
}

/**
 * Every seamless size in the price list on one chart: outside diameter (log) against wall,
 * point area by weight per metre. Pointing at a size reads it out to the side with a cross-section
 * drawn to scale; clicking opens that size in the pipe selector on the Steel Pipes page.
 * The figures are computed from the price list table — nothing here is invented.
 */
export function SizeChart() {
  const { t, lang, path } = useI18n();
  const c = t.fx.chart;
  const sel = t.selector;
  const navigate = useNavigate();
  const svgRef = useRef<SVGSVGElement>(null);
  const [active, setActive] = useState<PipeSize>(DEFAULT_PIPE);
  const [hovering, setHovering] = useState(false);
  // On touch screens a tap selects a size; the panel button opens it.
  const touchRef = useRef(false);

  const points = useMemo<Point[]>(() => {
    const ordered = [...pipeSizes].sort((a, b) => a.d - b.d || a.s - b.s);
    return ordered.map((size, order) => ({ size, cx: x(size.d), cy: y(size.s), r: radius(size), kg: kgPerMetre(size), order }));
  }, []);
  const drawOrder = useMemo(() => [...points].sort((a, b) => b.r - a.r), [points]);
  const maxKg = useMemo(() => Math.max(...points.map((p) => p.kg)), [points]);
  const heaviest = useMemo(() => points.reduce((a, b) => (b.kg > a.kg ? b : a)), [points]);
  const lightest = useMemo(() => points.reduce((a, b) => (b.kg < a.kg ? b : a)), [points]);
  const current = points.find((p) => p.size.id === active.id) ?? points[0];

  const open = (size: PipeSize) => navigate(`${path('/products/steel-pipes')}?size=${encodeURIComponent(size.id)}#sizes`);

  const nearest = (event: PointerEvent<SVGSVGElement>): Point | null => {
    const svg = svgRef.current;
    const ctm = svg?.getScreenCTM();
    if (!svg || !ctm) return null;
    const pt = new DOMPoint(event.clientX, event.clientY).matrixTransform(ctm.inverse());
    let best: Point | null = null;
    let bestD = Infinity;
    for (const p of points) {
      const dist = Math.hypot(p.cx - pt.x, (p.cy - pt.y) * 1.2) - p.r * 0.6;
      if (dist < bestD) {
        bestD = dist;
        best = p;
      }
    }
    return bestD < 70 ? best : null;
  };

  const onMove = (event: PointerEvent<SVGSVGElement>) => {
    const p = nearest(event);
    setHovering(!!p);
    if (p && p.size.id !== active.id) setActive(p.size);
  };

  const onKey = (event: KeyboardEvent<SVGSVGElement>) => {
    const i = current.order;
    if (event.key === 'ArrowRight' || event.key === 'ArrowUp') {
      event.preventDefault();
      setActive(points[Math.min(points.length - 1, i + 1)].size);
    } else if (event.key === 'ArrowLeft' || event.key === 'ArrowDown') {
      event.preventDefault();
      setActive(points[Math.max(0, i - 1)].size);
    } else if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      open(current.size);
    }
  };

  // The chart draws itself when it first scrolls into view.
  const rootRef = useRef<HTMLDivElement>(null);
  const [drawn, setDrawn] = useState(false);
  useEffect(() => {
    const el = rootRef.current;
    if (!el || !('IntersectionObserver' in window)) {
      setDrawn(true);
      return;
    }
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          setDrawn(true);
          observer.disconnect();
        }
      },
      { threshold: 0.25 },
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  const split = (x(51) + x(57)) / 2;
  const inner = insideDiameter(current.size);
  const ringInner = 86 * (inner / current.size.d);
  const n = (v: number, digits = 2) => formatNumber(v, lang, digits);

  return (
    <section className="section theme-dark schart" id="sortament">
      <div className="wrap">
        <div className="head">
          <div className="head__main">
            <Reveal as="p" className="schart__eyebrow">
              {c.eyebrow}
            </Reveal>
            <Reveal as="h2" className="t-h2 schart__title" delay={60}>
              {c.title}
            </Reveal>
          </div>
          <Reveal className="head__aside" delay={120}>
            <p>{c.text}</p>
          </Reveal>
        </div>

        <div ref={rootRef} className={cx('schart__body', drawn && 'is-drawn')}>
          <div className="schart__plot" data-cursor={c.cta.split(' ')[0]}>
            <div className="schart__scroll">
            <svg
              ref={svgRef}
              viewBox={`0 0 ${W} ${H}`}
              className={cx('schart__svg', hovering && 'is-hovering')}
              role="img"
              aria-label={c.label}
              tabIndex={0}
              onPointerMove={onMove}
              onPointerDown={(event) => {
                touchRef.current = event.pointerType !== 'mouse';
              }}
              onPointerLeave={() => setHovering(false)}
              onClick={(event) => {
                const p = nearest(event as unknown as PointerEvent<SVGSVGElement>);
                if (!p) return;
                if (touchRef.current) setActive(p.size);
                else open(p.size);
              }}
              onKeyDown={onKey}
            >
              <defs>
                <radialGradient id="schart-hot" cx="35%" cy="35%" r="70%">
                  <stop offset="0" stopColor="#f08a55" />
                  <stop offset="1" stopColor="#b9541f" />
                </radialGradient>
                <radialGradient id="schart-cold" cx="35%" cy="35%" r="70%">
                  <stop offset="0" stopColor="#f4f3ef" />
                  <stop offset="1" stopColor="#8d9295" />
                </radialGradient>
                <filter id="schart-glow" x="-50%" y="-50%" width="200%" height="200%">
                  <feGaussianBlur stdDeviation="6" />
                </filter>
              </defs>

              {/* Grid */}
              <g className="schart__grid">
                {Y_TICKS.map((s, i) => (
                  <g key={`y${s}`} style={{ '--k': i } as CSSProperties}>
                    <line x1={M.l} x2={W - M.r} y1={y(s)} y2={y(s)} pathLength={1} />
                    <text x={M.l - 14} y={y(s) + 4} textAnchor="end">
                      {s}
                    </text>
                  </g>
                ))}
                {X_TICKS.map((d, i) => (
                  <g key={`x${d}`} style={{ '--k': i } as CSSProperties}>
                    <line x1={x(d)} x2={x(d)} y1={M.t} y2={H - M.b} pathLength={1} className="schart__vline" />
                    <text x={x(d)} y={H - M.b + 24} textAnchor="middle">
                      {d}
                    </text>
                  </g>
                ))}
              </g>

              {/* Cold-drawn | hot-rolled */}
              <g className="schart__zones">
                <line x1={split} x2={split} y1={M.t} y2={H - M.b} />
                <text x={split - 12} y={M.t - 26} textAnchor="end">
                  {sel.coldDrawn} · 16–51
                </text>
                <text x={split + 12} y={M.t - 26} textAnchor="start" className="is-hot">
                  {sel.hotRolled} · 57–530
                </text>
              </g>

              <text className="schart__axis" x={(M.l + W - M.r) / 2} y={H - 8} textAnchor="middle">
                {c.xAxis}
              </text>
              <text className="schart__axis" x={M.l - 14} y={M.t - 26} textAnchor="start">
                {c.yAxis}
              </text>

              {/* Crosshair to the axes */}
              <g className="schart__cross" style={{ '--cx': `${current.cx}px`, '--cy': `${current.cy}px` } as CSSProperties}>
                <line x1={M.l} x2={current.cx} y1={current.cy} y2={current.cy} />
                <line x1={current.cx} x2={current.cx} y1={current.cy} y2={H - M.b} />
                <rect x={current.cx - 30} y={H - M.b + 8} width="60" height="24" rx="2" />
                <text x={current.cx} y={H - M.b + 25} textAnchor="middle">
                  {n(current.size.d)}
                </text>
                <rect x={M.l - 50} y={current.cy - 12} width="44" height="24" rx="2" />
                <text x={M.l - 28} y={current.cy + 5} textAnchor="middle">
                  {n(current.size.s, 1)}
                </text>
              </g>

              {/* Points */}
              <g className="schart__points">
                {drawOrder.map((p) => (
                  <circle
                    key={p.size.id}
                    cx={p.cx}
                    cy={p.cy}
                    r={p.r}
                    className={cx('schart__dot', `schart__dot--${p.size.kind}`)}
                    fill={`url(#schart-${p.size.kind})`}
                    style={{ '--o': p.order } as CSSProperties}
                  />
                ))}
              </g>

              {/* Active point */}
              <g className="schart__active" key={current.size.id}>
                <circle cx={current.cx} cy={current.cy} r={current.r + 10} className="schart__halo" filter="url(#schart-glow)" />
                <circle cx={current.cx} cy={current.cy} r={current.r + 5} className="schart__ring" />
                <circle cx={current.cx} cy={current.cy} r={current.r + 16} className="schart__pulse" />
              </g>
            </svg>
            </div>

            <ul className="schart__legend">
              <li>
                <i className="schart__key schart__key--cold" />
                {sel.coldDrawn}
              </li>
              <li>
                <i className="schart__key schart__key--hot" />
                {sel.hotRolled}
              </li>
              <li>
                <i className="schart__key schart__key--size" />
                {c.sizeLegend}
              </li>
            </ul>
          </div>

          <aside className="schart__panel" aria-live="polite">
            <p className="schart__kind">{current.size.kind === 'hot' ? sel.hotRolled : sel.coldDrawn}</p>
            <p className="schart__size">
              {formatSize(current.size, lang)}
              <small>{sel.unitMm}</small>
            </p>

            <svg className="schart__section" viewBox="-100 -100 200 200" aria-hidden="true">
              <circle r="96" className="schart__section-guide" />
              <circle r="86" className="schart__section-outer" />
              <circle r={ringInner} className="schart__section-inner" />
              <line x1="-86" x2="86" y1="0" y2="0" className="schart__section-axis" />
              <line y1="-86" y2="86" x1="0" x2="0" className="schart__section-axis" />
            </svg>

            <dl className="schart__facts">
              <div>
                <dt>{sel.weight}</dt>
                <dd className="schart__big">
                  {n(current.kg)} <small>{sel.unitKgM}</small>
                </dd>
                <div className="schart__meter" aria-hidden="true">
                  <span style={{ transform: `scaleX(${(current.kg / maxKg).toFixed(3)})` }} />
                </div>
              </div>
              <div>
                <dt>{sel.perTonne}</dt>
                <dd>
                  {n(metresPerTonne(current.size), 1)} <small>{sel.unitM}</small>
                </dd>
              </div>
              <div>
                <dt>{sel.inside}</dt>
                <dd>
                  {n(inner, 1)} <small>{sel.unitMm}</small>
                </dd>
              </div>
            </dl>

            <button type="button" className="btn btn--primary btn--md schart__cta" onClick={() => open(current.size)}>
              <span className="btn__label">{c.cta}</span>
              <ArrowRight />
            </button>

            <p className="schart__extremes">
              <span>
                {c.lightest}: <b>{formatSize(lightest.size, lang)}</b> — {n(lightest.kg)} {sel.unitKgM}
              </span>
              <span>
                {c.heaviest}: <b>{formatSize(heaviest.size, lang)}</b> — {n(heaviest.kg)} {sel.unitKgM}
              </span>
            </p>
          </aside>
        </div>
      </div>
    </section>
  );
}
