import type { DemoRouteHealth, DemoTrendRoute, DemoTrendsResponse } from '../api-types.ts';

export const DEMO_TREND_WINDOW_DAYS = 30 as const;
export const DEMO_TREND_WINDOW_MS = DEMO_TREND_WINDOW_DAYS * 24 * 60 * 60 * 1000;

/** One route's summed samples over the demo window, before health labels. */
export interface DemoTrendAggregate {
  route: string;
  requests: number;
  errors: number;
  latencySumMs: number;
  maxMs: number;
}

function routeHealth(errorRatePct: number, avgMs: number | null, maxMs: number): DemoRouteHealth {
  if (errorRatePct >= 5) return 'degraded';
  if (avgMs !== null && avgMs > 0 && maxMs / avgMs >= 5) return 'spiky';
  return 'steady';
}

/** Turns store aggregates into the `GET /api/trends/demo` body. An empty window is an empty route list. */
export function demoTrendsFromAggregates(rows: readonly DemoTrendAggregate[]): DemoTrendsResponse {
  const routes: DemoTrendRoute[] = rows.map((row) => {
    const requests = row.requests;
    const errors = row.errors;
    const avgMs = requests > 0 ? Math.round((row.latencySumMs / requests) * 10) / 10 : null;
    const errorRatePct = requests > 0 ? Math.round((errors / requests) * 1000) / 10 : 0;
    return {
      route: row.route,
      requests,
      errors,
      errorRatePct,
      avgMs,
      maxMs: row.maxMs,
      status: routeHealth(errorRatePct, avgMs, row.maxMs),
    };
  });
  return { available: true, windowDays: DEMO_TREND_WINDOW_DAYS, routes };
}

/** Compact multi-line summary of the 30-day demo baseline for AI prompts. */
export function formatDemoBaselineContext(trends: DemoTrendsResponse): string | undefined {
  if (!trends.available || trends.routes.length === 0) return undefined;
  return trends.routes
    .slice(0, 6)
    .map((r) => {
      const avg = r.avgMs !== null ? `${Math.round(r.avgMs)} ms avg` : 'n/a avg';
      return `- ${r.route}: ${avg}, ${Math.round(r.maxMs)} ms max, ${r.errorRatePct.toFixed(1)}% errors across ${r.requests} reqs (${r.status})`;
    })
    .join('\n');
}
