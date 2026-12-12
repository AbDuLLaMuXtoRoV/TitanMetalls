import type { CSSProperties } from 'react';
import { PHOTOS, photoUrl, type PhotoKey } from '../../data/photos';
import { useI18n } from '../../i18n';
import { cx } from '../../lib/cx';
import { Reveal } from './Reveal';

/** Address of a photograph, at the listed width nearest the one asked for. */
export const imageUrl = photoUrl;

interface PhotoProps {
  image: PhotoKey;
  /** Defaults to the translated description (images.<key>); pass "" for decorative use. */
  alt?: string;
  /** CSS aspect-ratio, e.g. "4 / 3". Omit when the parent defines the box. */
  ratio?: string;
  /** `sizes` attribute describing the rendered width. */
  sizes?: string;
  focus?: string;
  /** Above-the-fold: load immediately with high priority. */
  eager?: boolean;
  /** Skip the mask reveal. */
  still?: boolean;
  className?: string;
}

/** Responsive photograph from the local image set, with a reserved box and a mask reveal. */
export function Photo({ image, alt, ratio, sizes = '100vw', focus, eager, still, className }: PhotoProps) {
  const { t } = useI18n();
  const meta = PHOTOS[image];
  if (!meta) return null;
  const style: CSSProperties | undefined = ratio ? { aspectRatio: ratio } : undefined;
  const inner = (
    <span className="photo__inner">
      <img
        src={imageUrl(image)}
        srcSet={meta.widths.map((w) => `${imageUrl(image, w)} ${w}w`).join(', ')}
        sizes={sizes}
        alt={alt ?? (t.images as Record<string, string>)[image] ?? ''}
        width={meta.width}
        height={meta.height}
        loading={eager ? 'eager' : 'lazy'}
        decoding={eager ? 'sync' : 'async'}
        fetchPriority={eager ? 'high' : undefined}
        style={focus ? { objectPosition: focus } : undefined}
      />
    </span>
  );

  if (still) {
    return (
      <div className={cx('photo', className)} style={style}>
        {inner}
      </div>
    );
  }
  return (
    <Reveal variant="mask" className={cx('photo', className)} style={style}>
      {inner}
    </Reveal>
  );
}
