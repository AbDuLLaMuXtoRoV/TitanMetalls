import type { SVGProps } from 'react';

/** One drawn icon set for the admin: 20-unit grid, 1.6 stroke, round joins. */
const PATHS = {
  overview: 'M3 10.5 10 4l7 6.5M5 9v7h4v-4h2v4h4V9',
  products: 'M10 2.8 17 6.5v7L10 17.2 3 13.5v-7zM3 6.5l7 3.7 7-3.7M10 10.2v7',
  categories: 'M2.8 5.5h5l1.6 1.8h7.8v8.9H2.8z',
  pages: 'M5 2.8h7l3.2 3.2v11.2H5zM12 2.8V6h3.2M7.5 10h5M7.5 13h5',
  media: 'M3 4h14v12H3zM3 13l4-4 3.5 3.5L13 10l4 4M12.5 7.2a.01.01 0 1 0 0 .02',
  news: 'M3 4.5h11v11.5H5a2 2 0 0 1-2-2zM14 7.5h3V14a2 2 0 0 1-2 2M6 8h5M6 11h5M6 14h3',
  industries: 'M2.8 17V9l4.4 3V9l4.4 3V4h4.6v13zM2.8 17h14.4',
  inquiries: 'M3 5h14v10H3zM3 5l7 5.5L17 5',
  navigation: 'M3 5h14M3 10h14M3 15h9',
  translations: 'M3 4.5h8M7 3v1.5c0 3.5-1.8 6-4 7.2M5 7.6c.9 1.7 2.6 3.2 4.6 4M10.5 17l3.2-8 3.3 8M11.7 14.2h4',
  seo: 'M8.7 3.2a5.5 5.5 0 1 1 0 11 5.5 5.5 0 0 1 0-11zM12.7 12.7 17 17',
  settings:
    'M10 7.2a2.8 2.8 0 1 1 0 5.6 2.8 2.8 0 0 1 0-5.6zM10 2.5v2M10 15.5v2M2.5 10h2M15.5 10h2M4.7 4.7l1.4 1.4M13.9 13.9l1.4 1.4M4.7 15.3l1.4-1.4M13.9 6.1l1.4-1.4',
  users: 'M7.5 9.5a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM2.5 16.5c.4-2.8 2.4-4.4 5-4.4s4.6 1.6 5 4.4M13 3.7a3 3 0 0 1 0 5.6M14.6 12.4c1.6.6 2.6 2 2.9 4.1',
  activity: 'M2.5 10h3l2.2-5.5 4.6 11 2.2-5.5h3',
  logout: 'M8 3H4v14h4M13 6.5 16.5 10 13 13.5M16.5 10H8',
  plus: 'M10 4v12M4 10h12',
  trash: 'M3.5 5.5h13M8 5.5V3.5h4v2M5.2 5.5l.8 11h8l.8-11M8.4 8.5v5M11.6 8.5v5',
  copy: 'M7 7h9.5v9.5H7zM13 7V3.5H3.5V13H7',
  eye: 'M1.8 10S4.8 4.5 10 4.5 18.2 10 18.2 10 15.2 15.5 10 15.5 1.8 10 1.8 10zM10 7.5a2.5 2.5 0 1 1 0 5 2.5 2.5 0 0 1 0-5z',
  check: 'M4 10.5 8 14.5 16 5.5',
  close: 'M5 5l10 10M15 5 5 15',
  grip: 'M7.5 5h.01M12.5 5h.01M7.5 10h.01M12.5 10h.01M7.5 15h.01M12.5 15h.01',
  up: 'M10 15.5v-11M5.5 9 10 4.5 14.5 9',
  down: 'M10 4.5v11M5.5 11 10 15.5l4.5-4.5',
  upload: 'M10 13V3.5M6 7.5l4-4 4 4M3.5 13v3.5h13V13',
  back: 'M12.5 4.5 7 10l5.5 5.5',
  chevron: 'M7.5 4.5 13 10l-5.5 5.5',
  external: 'M11.5 3.5h5v5M16.5 3.5 9 11M14 11.5v5H3.5V6h5',
  alert: 'M10 3 18 16.5H2zM10 8v4M10 14.4h.01',
  lock: 'M5 9h10v8H5zM7 9V6.5a3 3 0 0 1 6 0V9',
  desktop: 'M2.5 3.5h15v10h-15zM7 17h6M10 13.5V17',
  tablet: 'M4.5 2.5h11v15h-11zM9 15h2',
  phone: 'M6.5 2.5h7v15h-7zM9.2 15h1.6',
  menu: 'M3 5.5h14M3 10h14M3 14.5h14',
  history: 'M3.5 10a6.5 6.5 0 1 0 2-4.7M3.5 3.5v3h3M10 6.5V10l2.5 1.6',
  archive: 'M2.8 4h14.4v3.5H2.8zM4 7.5V16h12V7.5M8 10.5h4',
  star: 'M10 2.8l2.2 4.6 5 .6-3.7 3.4 1 5-4.5-2.5-4.5 2.5 1-5L2.8 8l5-.6z',
  refresh: 'M16 4.5v4h-4M4 15.5v-4h4M15.3 8.5A5.8 5.8 0 0 0 5 6.5M4.7 11.5A5.8 5.8 0 0 0 15 13.5',
  note: 'M4 3h12v10l-4 4H4zM12 17v-4h4',
} as const;

export type IconName = keyof typeof PATHS;

export function Icon({ name, size = 18, ...rest }: { name: IconName; size?: number } & SVGProps<SVGSVGElement>) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 20 20"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.6}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
      {...rest}
    >
      <path d={PATHS[name]} />
    </svg>
  );
}
