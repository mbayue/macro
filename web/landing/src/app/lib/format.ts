/**
 * Shared formatting helpers for the Macro app (no DOM).
 */
import type { ParseErrorView } from '../../../../../src/api-types.ts';
import { roundHalfAway } from '../../../../../src/run/format.ts';

/**
 * A count in running copy, grouped like `1,500`. Fixed to en-US on purpose: the app's copy is English,
 * and a browser locale would put `1.500` into English sentences. Readings on screen are grouped the same way
 * (`fmtMs`, `fmtCount`, `groupDigits`); stored reports, exports and AI prompts keep plain digits.
 */
const GROUPED = new Intl.NumberFormat('en-US');
export function fmtGrouped(n: number): string {
  return GROUPED.format(n);
}

/** Response time in whole milliseconds, e.g. `1,500`. Rounds like src/run/format.ts. */
export function fmtMs(x: number): string {
  return fmtGrouped(roundHalfAway(x, 0));
}

/** A whole count, e.g. `1,200`. */
export const fmtCount = fmtMs;

/** Groups a report's display value (`2410`, `+1270`, `1234.5`); anything else comes back as it is. */
export function groupDigits(text: string): string {
  return text.replace(/^([+-]?)(\d{4,})(?=$|[.%])/, (_m, sign: string, digits: string) => sign + fmtGrouped(Number(digits)));
}

/** `2026-05-21 14:03:07 UTC` for an epoch-ms value. */
export function fmtUtc(ms: number): string {
  const d = new Date(ms);
  if (Number.isNaN(d.getTime())) return 'an unknown time';
  return `${d.toISOString().slice(0, 19).replace('T', ' ')} UTC`;
}

/** Plain-text description of a parse error: reason plus path or offset. */
export function parseErrorText(pe: ParseErrorView): string {
  let text = pe.reason;
  if (pe.path !== undefined && pe.path !== '') text += ` (at ${pe.path})`;
  if (pe.offset !== undefined) text += ` (at character offset ${pe.offset})`;
  return text;
}
