/** Joins class names, skipping falsy values. */
export function cx(...parts: Array<string | false | null | undefined>): string {
  return parts.filter(Boolean).join(' ');
}

/** Two-digit index label: 1 -> "01". */
export function pad(n: number): string {
  return String(n).padStart(2, '0');
}
