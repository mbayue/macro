/**
 * The run as one strip chart: average latency per second for every route, stage after stage on one scale,
 * so stage 5 can be read against stage 1. Picking a stage opens that stage alone. Seconds between stages,
 * when a new sandbox is prepared and there is no load, are left out and drawn as a break.
 */
import { memo, useMemo, useState } from 'react';
import { cn } from '@/lib/utils';
import type { StageView } from '../../../../../../src/api-types.ts';
import { fmtGrouped, fmtMs } from '../../lib/format.ts';
import { routePhrase } from '../../lib/route-names.ts';
import { TelemetryPanel } from '../studio/TelemetryFrame.tsx';
import { groupLatencySeries, LatencyLineChart } from './LatencyLineChart.tsx';
import { SecondChart } from './SecondChart.tsx';

export interface StripBand {
  index: number;
  vus: number;
  /** First second of the stage on the shared time axis. */
  start: number;
  seconds: number;
}

/** Puts the stages that have samples end to end on one axis of seconds under load. */
export function stripBands(stages: readonly StageView[]): StripBand[] {
  const out: StripBand[] = [];
  let start = 0;
  for (const s of stages) {
    if ((s.samples?.length ?? 0) === 0) continue;
    const seconds = Math.max(s.durationSec, ...s.samples!.map((x) => x.second + 1));
    out.push({ index: s.index, vus: s.vus, start, seconds });
    start += seconds;
  }
  return out;
}

const TICK_STEPS = [10, 15, 30, 60, 120, 300] as const;

function clock(sec: number): string {
  return `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, '0')}`;
}

/** Time ticks for a run of `total` seconds. The last second is total - 1, so no tick lands past the plot. */
export function runTicks(total: number): { value: number; label: string }[] {
  const step = TICK_STEPS.find((t) => total / t <= 10) ?? 600;
  return Array.from({ length: Math.floor(Math.max(0, total - 1) / step) + 1 }, (_, i) => ({ value: i * step, label: clock(i * step) }));
}

function WholeRun({
  stages,
  bands,
  routes,
  leadRoute,
}: {
  stages: readonly StageView[];
  bands: readonly StripBand[];
  routes: readonly { id: string; path: string }[];
  leadRoute: string | undefined;
}) {
  const total = bands.reduce((n, b) => n + b.seconds, 0);
  const samples = bands.flatMap((b) => {
    const seen = new Set<string>();
    return [...stages.find((s) => s.index === b.index)!.samples!]
      .sort((x, y) => x.second - y.second)
      .map((s) => {
        const first = !seen.has(s.route);
        seen.add(s.route);
        return { route: s.route, x: b.start + s.second, y: s.avgMs, gap: first, errors: s.errors };
      });
  });
  const series = groupLatencySeries(samples, (s) => s);
  const errorSeconds = [...new Set(samples.filter((s) => s.errors > 0).map((s) => s.x))].sort((a, b) => a - b);
  const xTicks = runTicks(total);

  const desc =
    `Average response time in milliseconds for each second of load, ${bands.length} ${bands.length === 1 ? 'stage' : 'stages'} on one scale. ` +
    bands
      .map((b) => {
        const rows = samples.filter((s) => s.x >= b.start && s.x < b.start + b.seconds);
        const worst = rows.reduce((top, r) => (r.y > top.y ? r : top), rows[0]!);
        return `Stage ${b.index + 1}, ${b.vus} users: highest second ${fmtMs(worst.y)} ms on ${routePhrase(worst.route, routes)}`;
      })
      .join('. ') +
    (errorSeconds.length > 0 ? `. Requests failed during ${errorSeconds.length} seconds.` : '. No request failed.');

  return (
    <LatencyLineChart
      series={series}
      height={300}
      topMargin={40}
      xPosition={(sec, pw, left) => left + (pw * sec) / Math.max(1, total - 1)}
      xTicks={xTicks}
      routes={routes}
      leadRoute={leadRoute}
      endLabels={false}
      titleId="run-strip-title"
      descId="run-strip-desc"
      title="Average response time each second, whole run"
      desc={desc}
      emptyText="No second-by-second readings were stored for this run."
      beforePaths={({ margin, plotHeight, plotWidth, x, compact }) => (
        <>
          {bands.map((b, i) => {
            const x0 = x(b.start);
            const x1 = Math.min(x(b.start + b.seconds), margin.left + plotWidth);
            const label = compact ? String(b.index + 1) : `Stage ${b.index + 1} \u00B7 ${fmtGrouped(b.vus)} users`;
            return (
              <g key={b.index}>
                {i % 2 === 1 ? (
                  <rect className="fill-foreground/4" x={x0} y={margin.top - 26} width={x1 - x0} height={plotHeight + 26} />
                ) : null}
                {i > 0 ? (
                  <line className="stroke-border" strokeWidth={1} x1={x0} x2={x0} y1={margin.top - 26} y2={margin.top + plotHeight} />
                ) : null}
                <text className="fill-foreground font-mono text-[11px] tabular-nums" x={x0 + 6} y={margin.top - 12}>
                  {!compact && x1 - x0 < 118 ? `${b.index + 1}` : label}
                </text>
              </g>
            );
          })}
          {errorSeconds.map((sec) => (
            <line key={sec} className="stroke-bad" strokeWidth={1.5} x1={x(sec)} x2={x(sec)} y1={margin.top - 6} y2={margin.top} />
          ))}
        </>
      )}
    />
  );
}

export const RunStrip = memo(function RunStrip({
  stages,
  routes,
  leadRoute,
}: {
  stages: readonly StageView[];
  routes: readonly { id: string; path: string }[];
  leadRoute?: string | undefined;
}) {
  const bands = useMemo(() => stripBands(stages), [stages]);
  const [picked, setPicked] = useState<number | null>(null);
  if (bands.length === 0) return null;
  const open = picked === null ? null : (stages.find((s) => s.index === picked) ?? null);
  const anyErrors = stages.some((s) => s.samples?.some((x) => x.errors > 0));

  return (
    <TelemetryPanel aria-labelledby="run-strip-heading">
      <div className="flex flex-wrap items-start justify-between gap-x-6 gap-y-3">
        <div className="flex flex-col gap-1">
          <h2 id="run-strip-heading" className="m-0 font-display text-[1.125rem] font-semibold tracking-[-0.025em] text-foreground">
            Second by second
          </h2>
          <p className="m-0 max-w-[64ch] text-xs leading-relaxed text-muted-foreground">
            Average response time each second, in ms{open === null ? ', on one scale for every stage' : ''}. Time counts seconds under load;
            the pauses between stages are left out.{anyErrors ? ' Red ticks mark seconds with failed requests.' : ''}
          </p>
        </div>
        {bands.length > 1 ? (
          <div role="group" aria-label="Stage to show" className="flex flex-wrap gap-1 rounded-md border border-[var(--ap-line-strong)] p-1 print:hidden">
            {[null, ...bands.map((b) => b.index)].map((i) => (
              <button
                key={i ?? 'all'}
                type="button"
                aria-pressed={picked === i}
                aria-label={i === null ? 'Whole run' : `Stage ${i + 1}`}
                onClick={() => setPicked(i)}
                className={cn(
                  'min-h-8 min-w-8 cursor-pointer rounded-sm border px-2.5 text-xs font-medium transition-colors duration-150 focus-visible:outline-[3px] focus-visible:outline-offset-[2px] focus-visible:outline-ring motion-reduce:transition-none max-[860px]:min-h-10 max-[860px]:min-w-10',
                  picked === i
                    ? 'border-[var(--ap-line-strong)] bg-secondary text-foreground'
                    : 'border-transparent text-muted-foreground hover:text-foreground',
                )}
              >
                {i === null ? 'Whole run' : <span className="font-mono tabular-nums">{i + 1}</span>}
              </button>
            ))}
          </div>
        ) : null}
      </div>
      {open === null ? (
        <WholeRun stages={stages} bands={bands} routes={routes} leadRoute={leadRoute} />
      ) : (
        <div className="flex flex-col gap-1">
          <h3 className="m-0 font-mono text-xs font-normal tracking-normal text-muted-foreground tabular-nums">
            Stage {open.index + 1}, {fmtGrouped(open.vus)} users
          </h3>
          <SecondChart stage={open} displayIndex={open.index + 1} routes={routes} leadRoute={leadRoute} />
        </div>
      )}
    </TelemetryPanel>
  );
});
