import {
  useEffect,
  useRef,
  useState,
  type CSSProperties,
  type ElementType,
  type HTMLAttributes,
  type ReactNode,
} from 'react';
import { cx } from '../../lib/cx';

type Variant = 'up' | 'fade' | 'mask' | 'draw';

interface RevealProps extends HTMLAttributes<HTMLElement> {
  as?: ElementType;
  /** up: rise + fade · fade: opacity only · mask: image wipe · draw: horizontal line draw. */
  variant?: Variant;
  /** Delay in milliseconds, for gentle staggering. */
  delay?: number;
  children?: ReactNode;
}

/**
 * Scroll-triggered reveal. The element animates once, when it first enters the viewport.
 * All motion is defined in CSS and switched off under `prefers-reduced-motion`.
 */
export function Reveal({ as, variant = 'up', delay = 0, className, style, children, ...rest }: RevealProps) {
  const Tag: ElementType = as ?? 'div';
  const ref = useRef<HTMLElement>(null);
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (!('IntersectionObserver' in window)) {
      setVisible(true);
      return;
    }
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          setVisible(true);
          observer.disconnect();
        }
      },
      { threshold: 0.08, rootMargin: '0px 0px -6% 0px' },
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  return (
    <Tag
      ref={ref}
      className={cx('reveal', `reveal--${variant}`, visible && 'is-visible', className)}
      style={{ ...style, '--reveal-delay': `${delay}ms` } as CSSProperties}
      {...rest}
    >
      {children}
    </Tag>
  );
}
