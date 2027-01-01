import { niceScale } from '../../lib/chart.ts';
import type { RunsTableRow } from './runs-table-view.ts';

/** Top of the shared scale for a list of runs, so bars in different rows can be read against each other. */
export function gaugeScale(rows: readonly Pick<RunsTableRow, 'safeCapacity' | 'breakingPoint'>[]): number {
  return niceScale(Math.max(0, ...rows.map((r) => Math.max(r.safeCapacity ?? 0, r.breakingPoint ?? 0))), 5).max;
}

const pct = (v: number, max: number): string => `${Math.min(100, (v / max) * 100).toFixed(2)}%`;

/** Safe Capacity as a bar and the Breaking Point as a red mark on a scale from 0 to `max`. The numbers stand beside it. */
export function CapacityGauge({ safe, breaking, max }: { safe: number | null; breaking: number | null; max: number }) {
  if (safe === null && breaking === null) return null;
  return (
    <svg className="block h-3.5 w-full min-w-24" aria-hidden="true">
      <line className="stroke-border" strokeWidth={1} x1="0" x2="100%" y1="7" y2="7" />
      {breaking !== null ? (
        <line className="stroke-bad" strokeWidth={1} strokeDasharray="2 2" x1={pct(safe ?? 0, max)} x2={pct(breaking, max)} y1="7" y2="7" />
      ) : null}
      {safe !== null ? <rect className="fill-bar" x="0" y="4" width={pct(safe, max)} height="6" rx="1.5" /> : null}
      {breaking !== null ? <rect className="fill-bad" x={pct(breaking, max)} y="1" width="2.5" height="12" rx="1" transform="translate(-1.25 0)" /> : null}
    </svg>
  );
}
