/**
 * Average latency per second inside one finished stage, one line per route,
 * with the seconds that saw errors marked. The only chart fed by the per-second
 * samples (SQLite stage_samples), so a stage without samples renders nothing.
 */
import { memo } from 'react';
import type { StageView } from '../../../../../../src/api-types.ts';
import { routeName } from '../../lib/route-names.ts';
import { groupLatencySeries, LatencyLineChart } from './LatencyLineChart.tsx';
import { fmtMs } from '../../lib/format.ts';

export const SecondChart = memo(function SecondChart({
  stage,
  displayIndex,
  routes = [],
  leadRoute,
}: {
  stage: StageView;
  /** 1-based stage number for the drawing and the a11y text. */
  displayIndex: number;
  routes?: readonly { id: string; path: string }[];
  /** Route drawn as the strong line, so it stays the same across the run's charts. */
  leadRoute?: string | undefined;
}) {
  const samples = stage.samples ?? [];
  const series = groupLatencySeries(samples, (s) => ({ route: s.route, x: s.second, y: s.avgMs }));

  const seconds = samples.map((s) => s.second);
  const xMax = Math.max(1, ...seconds, stage.durationSec - 1);
  const errorSeconds = [...new Set(samples.filter((s) => s.errors > 0).map((s) => s.second))].sort((a, b) => a - b);

  const desc =
    series.length === 0
      ? `Stage ${displayIndex} has no second-by-second readings.`
      : `Average response time in milliseconds for each second of stage ${displayIndex} (${stage.vus} users). ` +
        series
          .map((s) => `${routeName(s.route, routes)}: ${s.points.map((p) => `second ${p.x} ${fmtMs(p.y)} ms`).join(', ')}`)
          .join('. ') +
        (errorSeconds.length > 0
          ? `. Requests failed during these seconds: ${errorSeconds.join(', ')}.`
          : '. No request failed during the stage.') +
        '.';

  const secondTickStep = Math.max(1, Math.ceil(seconds.length > 90 ? 30 : seconds.length > 40 ? 15 : 10));
  const xTicks: { value: number; label: string }[] = [];
  for (let t = 0; t <= xMax; t += secondTickStep) xTicks.push({ value: t, label: `${t}s` });

  return (
    <LatencyLineChart
      series={series}
      height={240}
      topMargin={30}
      xPosition={(sec, pw, left) => left + (pw * sec) / xMax}
      xTicks={xTicks}
      xAxisLabel="Second of the stage"
      routes={routes}
      leadRoute={leadRoute}
      titleId={`second-chart-title-${displayIndex}`}
      descId={`second-chart-desc-${displayIndex}`}
      title={`Average response time each second, stage ${displayIndex}`}
      desc={desc}
      emptyText="No second-by-second readings were stored for this stage."
      beforePaths={({ margin, plotWidth, x }) => (
        <>
          {errorSeconds.map((sec) => (
            <g key={sec}>
              <line className="stroke-bad" strokeWidth={2} x1={x(sec)} x2={x(sec)} y1={margin.top - 8} y2={margin.top - 1} />
            </g>
          ))}
          {errorSeconds.length > 0 ? (
            <text className="fill-bad font-mono text-[11px]" x={margin.left + plotWidth} y={margin.top - 10} textAnchor="end">
              ticks: seconds with errors
            </text>
          ) : null}
        </>
      )}
    />
  );
});
