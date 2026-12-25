/** Joins class names, skipping the empty ones. */
export const cx = (...parts: (string | false | null | undefined)[]): string => parts.filter(Boolean).join(" ");

export const clamp = (n: number, lo: number, hi: number): number => Math.min(hi, Math.max(lo, n));

const english = new Intl.NumberFormat("en");

/**
 * Numbers the way the copy deck writes them: 1,000. The locale is fixed on purpose. The game's text
 * is authored in English, and in a numeracy task "1.000" and "1,000" must never be confused.
 */
export const formatNumber = (n: number): string => english.format(n);
