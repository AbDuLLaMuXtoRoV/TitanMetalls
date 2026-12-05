import { Fragment, type CSSProperties } from 'react';
import { cx } from '../../lib/cx';

interface SplitTextProps {
  text: string;
  /** Index of the first character, so several lines can share one stagger. */
  start?: number;
  className?: string;
  /** A closing full stop is painted in the accent colour. */
  accentStop?: boolean;
}

/**
 * Text cut into characters that rise one after another (CSS: .split__c).
 * Words never break inside; screen readers get the plain string from the parent's aria-label.
 * Renders identically on the server, so it hydrates without a mismatch.
 */
export function SplitText({ text, start = 0, className, accentStop }: SplitTextProps) {
  let i = start;
  const words = text.split(' ');
  return (
    // Keyed by the text: when it changes (another language), every letter is new and the whole
    // line rises again together, instead of only the letters that did not exist before.
    <span key={text} className={cx('split', className)} aria-hidden="true">
      {words.map((word, w) => (
        <Fragment key={w}>
        <span className="split__w">
          {Array.from(word).map((ch, c) => {
            const last = w === words.length - 1 && c === word.length - 1;
            const style = { '--i': i++ } as CSSProperties;
            return (
              <span key={c} className={cx('split__c', accentStop && last && ch === '.' && 'split__c--accent')} style={style}>
                {ch}
              </span>
            );
          })}
        </span>
        {w < words.length - 1 && ' '}
        </Fragment>
      ))}
    </span>
  );
}

/** Number of characters SplitText animates for a string (for chaining a following line). */
export const splitLength = (text: string) => text.replace(/ /g, '').length;
