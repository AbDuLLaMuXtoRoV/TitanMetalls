import type { ReactNode } from 'react';
import type { Glyph } from '../../data/catalog';
import { cx } from '../../lib/cx';

/**
 * Hairline section drawings — the graphic signature of the catalogue.
 * Each category is identified by its profile, the way it appears on a technical drawing.
 */
const GLYPHS: Record<Glyph, ReactNode> = {
  pipe: (
    <>
      <circle cx="32" cy="32" r="25" />
      <circle cx="32" cy="32" r="18" />
      <path d="M32 2v6M32 56v6M2 32h6M56 32h6" />
    </>
  ),
  elbow: (
    <>
      <path d="M10 58V34a24 24 0 0 1 24-24h24" />
      <path d="M28 58V36a8 8 0 0 1 8-8h22" />
      <path d="M5 58h28M58 5v28" />
    </>
  ),
  flange: (
    <>
      <circle cx="32" cy="32" r="27" />
      <circle cx="32" cy="32" r="10" />
      {Array.from({ length: 8 }, (_, i) => {
        const a = (i * Math.PI) / 4 + Math.PI / 8;
        return <circle key={i} cx={(32 + 19 * Math.cos(a)).toFixed(2)} cy={(32 + 19 * Math.sin(a)).toFixed(2)} r="2.6" />;
      })}
    </>
  ),
  valve: (
    <>
      <path d="M4 26v16M60 26v16M4 34h10M50 34h10" />
      <path d="M14 25h36v18H14z" />
      <path d="M25 25V15h14v10M32 15V7M19 7h26" />
    </>
  ),
  rebar: (
    <>
      <rect x="3" y="23" width="58" height="18" rx="9" />
      <path d="M14 23l6 18M25 23l6 18M36 23l6 18M47 23l6 18" />
    </>
  ),
  angle: <path d="M10 7h9v38h38v9H10z" />,
  channel: <path d="M14 8h36v8H23v32h27v8H14z" />,
  wire: (
    <>
      <circle cx="30" cy="30" r="25" />
      <circle cx="30" cy="30" r="19" />
      <circle cx="30" cy="30" r="13" />
      <circle cx="30" cy="30" r="7" />
      <path d="M30 55h30" />
    </>
  ),
  sheet: (
    <>
      <path d="M5 24 37 10l22 8-32 14z" />
      <path d="M5 31l22 8 32-14M5 38l22 8 32-14M5 45l22 8 32-14" />
    </>
  ),
};

export function ProfileGlyph({ kind, className }: { kind: Glyph; className?: string }) {
  return (
    <svg
      viewBox="0 0 64 64"
      className={cx('glyph', className)}
      fill="none"
      stroke="currentColor"
      strokeWidth="1.25"
      aria-hidden="true"
      focusable="false"
    >
      {GLYPHS[kind]}
    </svg>
  );
}
