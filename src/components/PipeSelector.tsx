import { Suspense, useEffect, useId, useMemo, useRef, useState, type CSSProperties } from 'react';
import { seamlessDiameters } from '../data/pipe-sizes';
import { fill, useI18n, type Lang } from '../i18n';
import { cx } from '../lib/cx';
import {
  DEFAULT_PIPE,
  findPipe,
  formatNumber,
  formatSize,
  insideDiameter,
  kgPerMetre,
  metresPerTonne,
  parseQuantity,
  pipeSizes,
  type PipeKind,
  type PipeSize,
} from '../lib/pipe';
import { SITE } from '../data/site';
import { telegramLink } from '../lib/telegram';
import { ButtonAnchor, ButtonLink } from './ui/Button';
import { Reveal } from './ui/Reveal';
import { lazyOptional } from '../lib/lazyOptional';

// three.js is only downloaded when the selector comes near the screen.
const Pipe3D = lazyOptional(() => import('./Pipe3D'));

type View = '3d' | 'drawing';

function canUseWebGL(): boolean {
  if (typeof document === 'undefined') return false;
  try {
    const canvas = document.createElement('canvas');
    return !!(canvas.getContext('webgl2') || canvas.getContext('webgl'));
  } catch {
    return false;
  }
}

function prefersReducedMotion(): boolean {
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

type Unit = 't' | 'm';

interface PipeSelectorProps {
  /** Mirror the selected size into `?size=` so the view can be shared. */
  syncUrl?: boolean;
  /** Catalogue slug the request is filed under. */
  category?: string;
}

/**
 * Interactive seamless-pipe selector built on the company price list:
 * a section drawing in true proportion, theoretical weight, a tonnes ↔ metres
 * converter and a one-tap Telegram request with the size already written out.
 */
export function PipeSelector({ syncUrl, category = 'steel-pipes' }: PipeSelectorProps) {
  const { t, lang, formatDate } = useI18n();
  const copy = t.selector;
  // Server and first client render agree on the default; the shared ?size= is applied after mount.
  const [size, setSize] = useState<PipeSize>(DEFAULT_PIPE);
  const [quantity, setQuantity] = useState('');
  const [unit, setUnit] = useState<Unit>('t');
  const viewRef = useRef<HTMLDivElement>(null);
  const firstRender = useRef(true);
  const uid = useId();
  const figureRef = useRef<HTMLElement>(null);
  const [webgl, setWebgl] = useState(false);
  const [reduced, setReduced] = useState(false);
  const [view, setView] = useState<View>('drawing');
  const [near, setNear] = useState(false);

  useEffect(() => {
    const gl = canUseWebGL();
    const still = prefersReducedMotion();
    setWebgl(gl);
    setReduced(still);
    // Reduced-motion visitors start on the static drawing; the 3D view is still one click away.
    if (gl && !still) setView('3d');
    if (syncUrl) {
      const shared = findPipe(new URLSearchParams(window.location.search).get('size'));
      if (shared) setSize(shared);
    }
  }, [syncUrl]);

  useEffect(() => {
    const el = figureRef.current;
    if (!el || near) return;
    const observer = new IntersectionObserver((entries) => {
      if (entries.some((entry) => entry.isIntersecting)) {
        setNear(true);
        observer.disconnect();
      }
    }, { rootMargin: '600px 0px' });
    observer.observe(el);
    return () => observer.disconnect();
  }, [near]);

  // Keep the address bar in step with the selection, without a router navigation.
  useEffect(() => {
    if (!syncUrl) return;
    if (firstRender.current) {
      firstRender.current = false;
      return;
    }
    const params = new URLSearchParams(window.location.search);
    params.set('size', size.id);
    try {
      window.history.replaceState(window.history.state, '', `${window.location.pathname}?${params}${window.location.hash}`);
    } catch {
      /* rate-limited — the selection itself still works */
    }
  }, [size, syncUrl]);

  const select = (next: PipeSize) => {
    setSize(next);
    // On narrow screens the drawing sits above the table: bring it back into view.
    const view = viewRef.current;
    if (view && window.matchMedia('(max-width: 900px)').matches && view.getBoundingClientRect().top < 0) {
      view.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  const weight = kgPerMetre(size);
  const amount = parseQuantity(quantity);
  const hasAmount = Number.isFinite(amount) && amount > 0;
  const metres = hasAmount ? (unit === 't' ? (amount * 1000) / weight : amount) : 0;
  const tonnes = hasAmount ? (unit === 'm' ? (amount * weight) / 1000 : amount) : 0;
  const sizeLabel = formatSize(size, lang);

  const qtyText = hasAmount
    ? fill(copy.qty, {
        value:
          unit === 't'
            ? fill(copy.qtyTonnes, { t: formatNumber(tonnes, lang, 2), m: formatNumber(metres, lang, 0) })
            : fill(copy.qtyMetres, { m: formatNumber(metres, lang, 1), t: formatNumber(tonnes, lang, 2) }),
      })
    : '';
  const telegramHref = telegramLink(SITE.telegram.href, fill(copy.telegramMessage, { size: sizeLabel, standard: size.standard, qty: qtyText }));
  const quoteParams = new URLSearchParams({
    category,
    product: fill(copy.productName, { size: sizeLabel }),
    spec: fill(copy.spec, { standard: size.standard }),
  });
  if (hasAmount) {
    quoteParams.set('qty', formatNumber(amount, lang, 2));
    quoteParams.set('unit', unit);
  }
  const inquiryHref = `/quote?${quoteParams}`;

  const groups = useMemo(
    () =>
      (['cold', 'hot'] as PipeKind[]).map((kind) => ({
        kind,
        title: kind === 'cold' ? copy.coldDrawn : copy.hotRolled,
        sizes: pipeSizes.filter((item) => item.kind === kind),
      })),
    [t],
  );

  return (
    <div className="psel">
      <div className="psel__view" ref={viewRef}>
        <figure className="psel__figure" ref={figureRef}>
          {view === '3d' && near ? (
            <Suspense fallback={<PipeDrawing size={size} lang={lang} label={fill(copy.drawing, { size: sizeLabel })} />}>
              <div className="p3d">
                <Pipe3D
                  d={size.d}
                  s={size.s}
                  still={reduced}
                  label={fill(copy.model, { size: sizeLabel })}
                  onError={() => setView('drawing')}
                />
              </div>
            </Suspense>
          ) : (
            <PipeDrawing size={size} lang={lang} label={fill(copy.drawing, { size: sizeLabel })} />
          )}

          {webgl && (
            <div className="psel__views" role="group" aria-label={copy.viewLabel}>
              <button type="button" aria-pressed={view === '3d'} onClick={() => setView('3d')}>
                {copy.view3d}
              </button>
              <button type="button" aria-pressed={view === 'drawing'} onClick={() => setView('drawing')}>
                {copy.viewDrawing}
              </button>
            </div>
          )}
          {view === '3d' && (
            <figcaption className="psel__hint" aria-hidden="true">
              {copy.dragHint}
            </figcaption>
          )}
        </figure>

        <div className="psel__stamp" aria-live="polite">
          <div className="psel__stamp-head">
            <span className="psel__stamp-label">{copy.selected}</span>
            <strong className="psel__size">
              {sizeLabel}
              <small>{copy.unitMm}</small>
            </strong>
            <span className="psel__standard">
              {size.kind === 'cold' ? copy.coldDrawn : copy.hotRolled} · {fill(copy.standard, { standard: size.standard })}
            </span>
          </div>
          <dl className="psel__facts">
            <Fact label={copy.weight} value={formatNumber(weight, lang, 2)} unit={copy.unitKgM} accent />
            <Fact label={copy.perTonne} value={formatNumber(metresPerTonne(size), lang, 1)} unit={copy.unitM} />
            <Fact label={copy.inside} value={formatNumber(insideDiameter(size), lang, 1)} unit={copy.unitMm} />
            <Fact label={copy.wall} value={formatNumber(size.s, lang, 1)} unit={copy.unitMm} />
          </dl>
        </div>
      </div>

      <div className="psel__sizes">
        <DiameterRule
          selected={size.d}
          label={copy.diameterScale}
          cold={copy.coldDrawn}
          hot={copy.hotRolled}
        />
        <h3 className="psel__heading">{copy.chooseSize}</h3>
        {groups.map((group) => (
          <div key={group.kind} className="psel__group">
            <div className="psel__group-head">
              <h4>{group.title}</h4>
              <span>{fill(copy.sizeCount, { n: group.sizes.length })}</span>
            </div>
            <ul className="psel__chips" aria-label={group.title}>
              {group.sizes.map((item) => (
                <li key={item.id}>
                  <button
                    type="button"
                    className={cx('psel__chip', item.d === size.d && item.id !== size.id && 'is-sibling')}
                    aria-pressed={item.id === size.id}
                    onClick={() => select(item)}
                  >
                    {formatNumber(item.d, lang)}
                    <i aria-hidden="true">×</i>
                    <span className="visually-hidden"> × </span>
                    {formatNumber(item.s, lang, 1)}
                  </button>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>

      <div className="psel__order">
        <div className="psel__qty">
          <label htmlFor={`${uid}-qty`} className="psel__heading">
            {copy.quantity}
          </label>
          <div className="psel__qty-row">
            <input
              id={`${uid}-qty`}
              type="text"
              inputMode="decimal"
              autoComplete="off"
              placeholder="0"
              size={4}
              value={quantity}
              aria-describedby={`${uid}-qty-out`}
              onChange={(event) => setQuantity(event.target.value)}
            />
            <div className="psel__units" role="group" aria-label={copy.quantity}>
              <button type="button" aria-pressed={unit === 't'} onClick={() => setUnit('t')}>
                {copy.inTonnes}
              </button>
              <button type="button" aria-pressed={unit === 'm'} onClick={() => setUnit('m')}>
                {copy.inMetres}
              </button>
            </div>
          </div>
          <p className="psel__result" id={`${uid}-qty-out`} aria-live="polite">
            {hasAmount ? (
              <>
                <span>≈</span>
                {unit === 't' ? (
                  <>
                    {formatNumber(metres, lang, 0)} <small>{copy.unitM}</small>
                  </>
                ) : (
                  <>
                    {formatNumber(tonnes, lang, 2)} <small>{copy.unitT}</small>
                  </>
                )}
              </>
            ) : (
              <em>{copy.quantityHint}</em>
            )}
          </p>
        </div>

        <div className="psel__actions">
          <ButtonLink to={inquiryHref} size="lg">
            {copy.inquiry}
          </ButtonLink>
          <ButtonAnchor href={telegramHref}>{copy.telegram}</ButtonAnchor>
        </div>

        <p className="psel__note">{fill(copy.note, { date: formatDate(SITE.priceListDate) })}</p>
      </div>
    </div>
  );
}

function Fact({ label, value, unit, accent }: { label: string; value: string; unit: string; accent?: boolean }) {
  return (
    <div className={cx('psel__fact', accent && 'is-accent')}>
      <dt>{label}</dt>
      <dd>
        {value}
        <small>{unit}</small>
      </dd>
    </div>
  );
}

/* -------------------------------------------------------------------------- */

const VIEW = { w: 400, h: 420, cx: 196, cy: 192, R: 138 };

/**
 * The section of the selected pipe as on a technical drawing: hatched wall in true
 * proportion to the outside diameter, centre lines and dimension callouts.
 * The outside diameter is always drawn at the same size; only the wall changes.
 */
function PipeDrawing({ size, lang, label }: { size: PipeSize; lang: Lang; label: string }) {
  const hatchId = `hatch-${useId().replace(/:/g, '')}`;
  const { cx: x, cy: y, R } = VIEW;
  const r = (R * insideDiameter(size)) / size.d;
  const mid = (R + r) / 2;
  const wall = R - r;
  const diag = Math.SQRT1_2;
  const leaderStart = { x: x + mid * diag, y: y - mid * diag };
  const knee = { x: x + (R + 34) * diag, y: y - (R + 34) * diag };
  const dimY = y + R + 44;
  const leader = `M${leaderStart.x.toFixed(2)} ${leaderStart.y.toFixed(2)}L${knee.x.toFixed(2)} ${knee.y.toFixed(2)}H${(knee.x + 44).toFixed(2)}`;
  const geometry = (radius: number, width?: number) =>
    ({ r: `${radius}px`, ...(width !== undefined ? { strokeWidth: `${width}px` } : {}) }) as CSSProperties;

  return (
    <svg className="pdraw" viewBox={`0 0 ${VIEW.w} ${VIEW.h}`} role="img" aria-label={label}>
      <defs>
        <pattern id={hatchId} width="7" height="7" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
          <line x1="0" y1="0" x2="0" y2="7" className="pdraw__hatch-line" />
        </pattern>
      </defs>

      {/* centre lines */}
      <path
        className="pdraw__centre"
        d={`M${x - R - 26} ${y}H${x + R + 26}M${x} ${y - R - 26}V${y + R + 26}`}
      />

      {/* the wall: a solid ring under a hatched ring */}
      <circle className="pdraw__wall" cx={x} cy={y} r={mid} strokeWidth={wall} style={geometry(mid, wall)} />
      <circle
        className="pdraw__wall-hatch"
        cx={x}
        cy={y}
        r={mid}
        strokeWidth={wall}
        stroke={`url(#${hatchId})`}
        style={geometry(mid, wall)}
      />
      <circle className="pdraw__edge" cx={x} cy={y} r={R} />
      <circle className="pdraw__edge pdraw__edge--inner" cx={x} cy={y} r={r} style={geometry(r)} />

      {/* outside diameter dimension */}
      <path className="pdraw__dim" d={`M${x - R} ${y}V${dimY + 10}M${x + R} ${y}V${dimY + 10}M${x - R} ${dimY}H${x + R}`} />
      <path className="pdraw__tick" d={`M${x - R - 5} ${dimY + 5}l10 -10M${x + R - 5} ${dimY + 5}l10 -10`} />
      <text className="pdraw__label" x={x} y={dimY - 9} textAnchor="middle">
        Ø {formatNumber(size.d, lang)}
      </text>

      {/* wall thickness leader */}
      <path
        className="pdraw__dim pdraw__leader"
        d={leader}
        style={{ d: `path("${leader}")` } as CSSProperties}
      />
      <circle
        className="pdraw__dot"
        cx={leaderStart.x}
        cy={leaderStart.y}
        r="3"
        style={{ cx: `${leaderStart.x}px`, cy: `${leaderStart.y}px` } as CSSProperties}
      />
      <text className="pdraw__label" x={knee.x + 4} y={knee.y - 9}>
        s {formatNumber(size.s, lang, 1)}
      </text>
    </svg>
  );
}

/* -------------------------------------------------------------------------- */

/**
 * Every stocked outside diameter on a logarithmic rule, with the selected one marked.
 * Derived entirely from the price-list data.
 */
function DiameterRule({ selected, label, cold, hot }: { selected: number; label: string; cold: string; hot: string }) {
  const first = seamlessDiameters[0];
  const last = seamlessDiameters[seamlessDiameters.length - 1];
  const min = Math.log(first);
  const max = Math.log(last);
  const position = (diameter: number) => ((Math.log(diameter) - min) / (max - min)) * 100;
  const coldMax = Math.max(...pipeSizes.filter((size) => size.kind === 'cold').map((size) => size.d));
  const hotMin = Math.min(...pipeSizes.filter((size) => size.kind === 'hot').map((size) => size.d));
  const split = (position(coldMax) + position(hotMin)) / 2;
  const marks = [16, 25, 38, 57, 89, 133, 219, 325, 530];

  return (
    <Reveal className="dscale" role="img" aria-label={`${label}: ${first}–${last}`}>
      <p className="dscale__label" aria-hidden="true">
        {label}
      </p>
      <div className="dscale__track" aria-hidden="true">
        {seamlessDiameters.map((diameter, i) => (
          <i
            key={diameter}
            className={cx(diameter <= coldMax ? 'is-cold' : 'is-hot', diameter === selected && 'is-selected')}
            style={{ left: `${position(diameter)}%`, transitionDelay: `${200 + i * 22}ms` }}
          />
        ))}
        <b className="dscale__pointer" style={{ left: `${position(selected)}%` }}>
          {selected}
        </b>
      </div>
      <div className="dscale__marks" aria-hidden="true">
        {marks.map((diameter) => (
          <span key={diameter} style={{ left: `${position(diameter)}%` }}>
            {diameter}
          </span>
        ))}
      </div>
      <div className="dscale__ranges" aria-hidden="true">
        <span style={{ width: `${split}%` }}>{cold}</span>
        <span style={{ width: `${100 - split}%` }}>{hot}</span>
      </div>
    </Reveal>
  );
}
