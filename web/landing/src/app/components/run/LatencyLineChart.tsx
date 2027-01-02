import type { ReactNode } from 'react';
import { cn } from '@/lib/utils';
import { useWidth } from '../../hooks/useWidth.ts';
import { layoutRouteEndLabels, niceScale, routeDash } from '../../lib/chart.ts';
import { RouteEndLabels, RouteLegend } from './RouteEndLabels.tsx';
import { fmtMs } from '../../lib/format.ts';

const MIN_W = 320;

export interface LatencySeriesPoint {
  x: number;
  y: number;
  /** Starts a new line segment here, for a pause in the measurements. */
  gap?: boolean;
}

export interface LatencySeries {
  route: string;
  points: readonly LatencySeriesPoint[];
}

export interface LatencyXTick {
  value: number;
  label: string;
  compactLabel?: string;
}

export interface LatencyChartMargin {
  top: number;
  right: number;
  bottom: number;
  left: number;
}

export interface LatencyChartLayout {
  width: number;
  height: number;
  compact: boolean;
  margin: LatencyChartMargin;
  plotWidth: number;
  plotHeight: number;
  x: (value: number) => number;
  y: (value: number) => number;
}

export interface LatencyPointRenderArgs {
  series: LatencySeries;
  isLead: boolean;
  layout: LatencyChartLayout;
}

export interface LatencyLineChartProps {
  series: readonly LatencySeries[];
  height: number;
  topMargin?: number;
  yFloor?: number;
  xPosition: (value: number, plotWidth: number, marginLeft: number) => number;
  xTicks: readonly LatencyXTick[];
  xAxisLabel?: string;
  routes?: readonly { id: string; path: string }[];
  titleId: string;
  descId: string;
  title: string;
  desc: string;
  emptyText: string;
  /** Route drawn as the strong solid line; green is kept for what held. Defaults to the one with the highest latest reading. */
  leadRoute?: string | undefined;
  /** Leave room on the right for route names; without it, or on a narrow chart, they go in a legend below. */
  endLabels?: boolean;
  beforePaths?: (layout: LatencyChartLayout) => ReactNode;
  afterPaths?: (layout: LatencyChartLayout) => ReactNode;
  renderPoints?: (args: LatencyPointRenderArgs) => ReactNode;
}

/** The route with the highest latest reading, so every chart of a run stresses the same line. */
export function leadRouteOf(series: readonly LatencySeries[]): string | undefined {
  let top: { route: string; y: number } | null = null;
  for (const s of series) {
    const y = s.points.reduce((last, p) => (p.x >= last.x ? p : last), { x: -Infinity, y: 0 }).y;
    if (top === null || y > top.y) top = { route: s.route, y };
  }
  return top?.route;
}

/** Drops tick labels that would touch the one before them; the last one kept always fits. */
export function thinTicks<T extends { value: number }>(ticks: readonly T[], x: (value: number) => number, minGap: number): T[] {
  const out: T[] = [];
  for (const t of ticks) {
    const prev = out[out.length - 1];
    if (prev === undefined || x(t.value) - x(prev.value) >= minGap) out.push(t);
  }
  return out;
}

/** Group raw latency samples into route series sorted by ascending X value. */
export function groupLatencySeries<T>(
  items: readonly T[],
  extract: (item: T) => { route: string; x: number; y: number; gap?: boolean } | null,
): LatencySeries[] {
  const byRoute = new Map<string, { route: string; points: LatencySeriesPoint[] }>();
  for (const item of items) {
    const pt = extract(item);
    if (pt === null) continue;
    const entry = byRoute.get(pt.route) ?? { route: pt.route, points: [] };
    entry.points.push({ x: pt.x, y: pt.y, ...(pt.gap ? { gap: true } : {}) });
    byRoute.set(pt.route, entry);
  }
  return [...byRoute.values()].map((s) => ({
    route: s.route,
    points: [...s.points].sort((a, b) => a.x - b.x),
  }));
}

/**
 * Shared responsive SVG latency line chart primitive for Run charts.
 * Owns width measurement, layout margins, niceScale Y-axis gridlines and ticks,
 * lead vs quiet series partitioning, dashed strokes, end labels, a11y metadata, and empty state.
 */
export function LatencyLineChart({
  series,
  height,
  topMargin = 24,
  yFloor = 1,
  xPosition,
  xTicks,
  xAxisLabel,
  routes = [],
  titleId,
  descId,
  title,
  desc,
  emptyText,
  leadRoute,
  endLabels = true,
  beforePaths,
  afterPaths,
  renderPoints,
}: LatencyLineChartProps) {
  const [box, measured] = useWidth<HTMLDivElement>(720);
  const width = Math.max(MIN_W, measured);
  const compact = width < 520;
  const labelled = endLabels && !compact;
  const margin: LatencyChartMargin = {
    top: topMargin,
    right: labelled ? 156 : 14,
    bottom: 44,
    left: compact ? 44 : 56,
  };

  const sortedSeries: LatencySeries[] = series.map((s) => ({
    route: s.route,
    points: [...s.points].sort((a, b) => a.x - b.x),
  }));
  // The run-wide lead stays the strong line across charts, but a stage without that route falls back to its own.
  const leadId = leadRoute !== undefined && sortedSeries.some((s) => s.route === leadRoute) ? leadRoute : leadRouteOf(sortedSeries);
  const lead = sortedSeries.find((s) => s.route === leadId) ?? null;
  const quietSeries = sortedSeries.filter((s) => s !== lead);

  const maxY = niceScale(
    Math.max(yFloor, ...sortedSeries.flatMap((s) => s.points.map((p) => p.y))) * 1.08,
    5,
  );
  const plotWidth = width - margin.left - margin.right;
  const plotHeight = height - margin.top - margin.bottom;
  const x = (value: number) => xPosition(value, plotWidth, margin.left);
  const y = (value: number) => margin.top + plotHeight - (value / maxY.max) * plotHeight;
  const layout: LatencyChartLayout = {
    width,
    height,
    compact,
    margin,
    plotWidth,
    plotHeight,
    x,
    y,
  };

  const labels = layoutRouteEndLabels(
    sortedSeries.map((s) => {
      const tip = s.points[s.points.length - 1] ?? { x: 0, y: 0 };
      return {
        route: s.route,
        x: x(tip.x),
        at: y(tip.y),
        lead: s === lead,
        dash: routeDash(quietSeries.indexOf(s), s === lead),
      };
    }),
    margin.top + plotHeight - 4,
  );

  return (
    <div ref={box} className="min-w-0">
      <svg
        className="block h-auto w-full font-sans"
        viewBox={`0 0 ${width} ${height}`}
        role="img"
        aria-labelledby={`${titleId} ${descId}`}
      >
        <title id={titleId}>{title}</title>
        <desc id={descId}>{desc}</desc>
        {maxY.ticks.map((t) => (
          <g key={t}>
            <line
              className={cn(t === 0 ? 'stroke-bar' : 'stroke-border')}
              strokeWidth={1}
              x1={margin.left}
              x2={margin.left + plotWidth}
              y1={y(t)}
              y2={y(t)}
            />
            <text
              className="fill-muted-foreground font-mono text-[11px] tabular-nums"
              x={margin.left - 10}
              y={y(t) + 4}
              textAnchor="end"
            >
              {fmtMs(t)}
            </text>
          </g>
        ))}
        {thinTicks(xTicks, x, compact ? 34 : 40).map((tick) => (
          <text
            key={tick.value}
            className="fill-muted-foreground font-mono text-[11px] tabular-nums"
            x={x(tick.value)}
            y={height - margin.bottom + 22}
            textAnchor={x(tick.value) > width - 24 ? 'end' : 'middle'}
          >
            {compact && tick.compactLabel !== undefined ? tick.compactLabel : tick.label}
          </text>
        ))}
        {compact && xAxisLabel ? (
          <text
            className="fill-muted-foreground font-mono text-[11px]"
            x={margin.left + plotWidth / 2}
            y={height - 4}
            textAnchor="middle"
          >
            {xAxisLabel}
          </text>
        ) : null}
        {beforePaths?.(layout)}
        {quietSeries.concat(lead ? [lead] : []).map((s) => {
          const d = s.points.map((p, i) => `${i === 0 || p.gap ? 'M' : 'L'}${x(p.x).toFixed(1)} ${y(p.y).toFixed(1)}`).join(' ');
          const isLead = s === lead;
          const dash = routeDash(quietSeries.indexOf(s), isLead);
          return (
            <g key={s.route}>
              <path
                className={cn('fill-none', isLead ? 'stroke-foreground' : 'stroke-bar')}
                strokeWidth={isLead ? 2.5 : 1.75}
                strokeLinejoin="round"
                d={d}
                strokeDasharray={dash}
              />
              {renderPoints?.({ series: s, isLead, layout })}
            </g>
          );
        })}
        {afterPaths?.(layout)}
        {labelled ? <RouteEndLabels labels={labels} routes={routes} /> : null}
        {sortedSeries.length === 0 ? (
          <text
            className="fill-muted-foreground font-sans text-sm"
            x={margin.left + plotWidth / 2}
            y={margin.top + plotHeight / 2}
            textAnchor="middle"
          >
            {emptyText}
          </text>
        ) : null}
      </svg>
      {!labelled && sortedSeries.length > 0 ? (
        <RouteLegend
          routes={routes}
          items={(lead ? [lead] : []).concat(quietSeries).map((s) => ({
            route: s.route,
            lead: s === lead,
            dash: routeDash(quietSeries.indexOf(s), s === lead),
          }))}
        />
      ) : null}
    </div>
  );
}
