import type { CSSProperties } from 'react';
import { UZ_CITIES, UZ_OUTLINE, UZ_VIEWBOX, type CityKey } from '../data/uzbekistan';
import { useI18n } from '../i18n';
import { cx } from '../lib/cx';
import { Reveal } from './ui/Reveal';

/** Label placement per city, hand-set so neighbours never collide. */
const LABELS: Record<CityKey, { dx: number; dy: number; anchor: 'start' | 'middle' | 'end' }> = {
  tashkent: { dx: 0, dy: -24, anchor: 'middle' },
  nukus: { dx: 0, dy: -16, anchor: 'middle' },
  urgench: { dx: 0, dy: 30, anchor: 'middle' },
  bukhara: { dx: -12, dy: 6, anchor: 'end' },
  navoiy: { dx: 0, dy: -16, anchor: 'middle' },
  samarkand: { dx: 4, dy: 30, anchor: 'middle' },
  qarshi: { dx: -12, dy: 6, anchor: 'end' },
  termez: { dx: 14, dy: 6, anchor: 'start' },
  jizzakh: { dx: -12, dy: -8, anchor: 'end' },
  gulistan: { dx: 12, dy: 20, anchor: 'start' },
  namangan: { dx: 0, dy: -16, anchor: 'middle' },
  andijan: { dx: 12, dy: -10, anchor: 'start' },
  fergana: { dx: 0, dy: 30, anchor: 'middle' },
};

const ORIGIN = UZ_CITIES.find((c) => c.key === 'tashkent')!;

/** A gentle arc from Tashkent to a regional centre. */
function arc(x: number, y: number): { d: string; length: number } {
  const mx = (ORIGIN.x + x) / 2;
  const my = (ORIGIN.y + y) / 2;
  const dx = x - ORIGIN.x;
  const dy = y - ORIGIN.y;
  const length = Math.hypot(dx, dy);
  // Bow every arc to the south so the space above Tashkent stays clear for its label.
  let nx = -dy / length;
  let ny = dx / length;
  if (ny < 0) {
    nx = -nx;
    ny = -ny;
  }
  const bend = 0.14 * length;
  const cx = mx + nx * bend;
  const cy = my + ny * bend;
  return { d: `M${ORIGIN.x} ${ORIGIN.y}Q${cx.toFixed(1)} ${cy.toFixed(1)} ${x} ${y}`, length };
}

/**
 * Uzbekistan with the regional centres, and lines drawn out from Tashkent when the map
 * scrolls into view. It illustrates nationwide delivery; it does not claim routes or depots.
 */
export function UzMap({ className, caption = true, live = false }: { className?: string; caption?: boolean; live?: boolean }) {
  const { t } = useI18n();
  const others = UZ_CITIES.filter((c) => c.key !== 'tashkent');
  const longest = Math.max(...others.map((c) => arc(c.x, c.y).length));
  const pad = 40;

  return (
    <figure className={cx('uzmap', className)}>
      <Reveal variant="fade" className="uzmap__frame">
        <svg
          viewBox={`${-pad} ${-pad} ${UZ_VIEWBOX.width + pad * 2} ${UZ_VIEWBOX.height + pad * 2}`}
          role="img"
          aria-label={t.map.label}
        >
          <path className="uzmap__land" d={UZ_OUTLINE} />
          <g className="uzmap__routes">
            {others.map((c) => {
              const { d, length } = arc(c.x, c.y);
              return (
                <path
                  key={c.key}
                  d={d}
                  pathLength={1}
                  style={{ '--delay': `${Math.round(200 + (length / longest) * 900)}ms` } as CSSProperties}
                />
              );
            })}
          </g>
          {live && (
            <g className="uzmap__trucks" aria-hidden="true">
              {others.map((c, i) => {
                const { d, length } = arc(c.x, c.y);
                const dur = `${(2.4 + (length / longest) * 2.2).toFixed(2)}s`;
                const begin = `${(2.2 + i * 0.37).toFixed(2)}s`;
                return (
                  <g key={c.key}>
                    <circle r="9" className="uzmap__truck-glow">
                      <animateMotion dur={dur} begin={begin} repeatCount="indefinite" path={d} />
                      <animate attributeName="opacity" values="0;0.5;0.5;0" keyTimes="0;0.12;0.85;1" dur={dur} begin={begin} repeatCount="indefinite" />
                    </circle>
                    <circle r="4" className="uzmap__truck">
                      <animateMotion dur={dur} begin={begin} repeatCount="indefinite" path={d} />
                      <animate attributeName="opacity" values="0;1;1;0" keyTimes="0;0.12;0.85;1" dur={dur} begin={begin} repeatCount="indefinite" />
                    </circle>
                  </g>
                );
              })}
            </g>
          )}
          <g className="uzmap__cities">
            {others.map((c) => {
              const l = LABELS[c.key];
              return (
                <g key={c.key} className={cx('uzmap__city', `uzmap__city--${c.key}`)}>
                  <circle cx={c.x} cy={c.y} r="4.5" />
                  <text x={c.x + l.dx} y={c.y + l.dy} textAnchor={l.anchor}>
                    {t.map.cities[c.key]}
                  </text>
                </g>
              );
            })}
          </g>
          <g className="uzmap__origin">
            <circle cx={ORIGIN.x} cy={ORIGIN.y} r="16" className="uzmap__pulse" />
            <rect x={ORIGIN.x - 7} y={ORIGIN.y - 7} width="14" height="14" />
            <text x={ORIGIN.x + LABELS.tashkent.dx} y={ORIGIN.y + LABELS.tashkent.dy} textAnchor={LABELS.tashkent.anchor}>
              {t.map.origin}
            </text>
          </g>
        </svg>
      </Reveal>
      {caption && <figcaption className="uzmap__caption">{t.map.caption}</figcaption>}
    </figure>
  );
}
