import type { SVGProps } from 'react';

type IconProps = SVGProps<SVGSVGElement>;

const base = {
  fill: 'none',
  stroke: 'currentColor',
  strokeWidth: 1.5,
  strokeLinecap: 'square',
  strokeLinejoin: 'miter',
  'aria-hidden': true,
  focusable: false,
} as const;

export function ArrowRight(props: IconProps) {
  return (
    <svg viewBox="0 0 20 20" width="20" height="20" className="icon icon-arrow" {...base} {...props}>
      <path d="M2.5 10h14.5M11.5 4.5 17 10l-5.5 5.5" />
    </svg>
  );
}

export function ArrowUpRight(props: IconProps) {
  return (
    <svg viewBox="0 0 20 20" width="20" height="20" className="icon icon-arrow-up" {...base} {...props}>
      <path d="M5 15 15 5M7 5h8v8" />
    </svg>
  );
}

export function ArrowDown(props: IconProps) {
  return (
    <svg viewBox="0 0 20 20" width="20" height="20" className="icon" {...base} {...props}>
      <path d="M10 2.5V17M4.5 11.5 10 17l5.5-5.5" />
    </svg>
  );
}

export function SearchIcon(props: IconProps) {
  return (
    <svg viewBox="0 0 20 20" width="20" height="20" className="icon" {...base} {...props}>
      <circle cx="8.5" cy="8.5" r="5.5" />
      <path d="m13 13 4.5 4.5" />
    </svg>
  );
}

export function CloseIcon(props: IconProps) {
  return (
    <svg viewBox="0 0 20 20" width="20" height="20" className="icon" {...base} {...props}>
      <path d="m4 4 12 12M16 4 4 16" />
    </svg>
  );
}

export function CheckIcon(props: IconProps) {
  return (
    <svg viewBox="0 0 48 48" width="48" height="48" className="icon icon-check" {...base} {...props}>
      <path d="M11 25.5 20 34l17-20" pathLength={1} />
    </svg>
  );
}

export function ChevronDown(props: IconProps) {
  return (
    <svg viewBox="0 0 20 20" width="20" height="20" className="icon icon-chevron" {...base} {...props}>
      <path d="m5 7.5 5 5 5-5" />
    </svg>
  );
}

export function PlusIcon(props: IconProps) {
  return (
    <svg viewBox="0 0 20 20" width="20" height="20" className="icon icon-plus" {...base} {...props}>
      <path d="M10 3.5v13M3.5 10h13" />
    </svg>
  );
}
