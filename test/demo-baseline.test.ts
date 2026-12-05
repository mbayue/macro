import { describe, expect, test } from 'bun:test';
import { demoTrendsFromAggregates, formatDemoBaselineContext } from '../src/metrics/demo-baseline.ts';
import { Store } from '../src/store/db.ts';
import type { StageSample } from '../src/types.ts';

const DAY = 24 * 60 * 60 * 1000;
const NOW = Date.UTC(2026, 11, 5);

function seed(
  store: Store,
  id: string,
  startedAt: number,
  samples: readonly StageSample[],
  opts: { visibility?: 'public' | 'private'; kind?: 'run' | 'probe'; stageStartedAt?: number | null } = {},
): void {
  store.createRun({
    id,
    kind: opts.kind ?? 'run',
    planHash: null,
    runtime: 'runsc',
    startedAt,
    visibility: opts.visibility ?? 'public',
  });
  store.startStage({ runId: id, idx: 0, vus: 10, durationSec: 30, startedAt: opts.stageStartedAt === null ? startedAt : (opts.stageStartedAt ?? startedAt) });
  if (opts.stageStartedAt === null) {
    store.db.prepare('UPDATE stages SET started_at = NULL WHERE run_id = ?').run(id);
  }
  store.storeStageSamples(id, 0, samples);
}

describe('readDemoTrends', () => {
  test('counts public in-window runs and labels health from the measured samples', () => {
    const store = new Store(':memory:');
    seed(store, 'steady', NOW - DAY, [
      { second: 0, route: 'store_home', requests: 100, errors: 1, latencySumMs: 20_000, latencyMaxMs: 400 },
    ]);
    seed(store, 'degraded', NOW - DAY, [
      { second: 0, route: 'catalog_list', requests: 50, errors: 5, latencySumMs: 5_000, latencyMaxMs: 200 },
    ]);
    seed(store, 'spiky', NOW - DAY, [
      { second: 0, route: 'product_detail', requests: 20, errors: 0, latencySumMs: 2_000, latencyMaxMs: 800 },
    ]);
    seed(store, 'empty', NOW - DAY, [
      { second: 0, route: 'health', requests: 0, errors: 0, latencySumMs: 0, latencyMaxMs: 40 },
    ]);
    seed(store, 'private', NOW - DAY, [
      { second: 0, route: 'private_only', requests: 9_000, errors: 0, latencySumMs: 1, latencyMaxMs: 1 },
    ], { visibility: 'private' });
    seed(store, 'old', NOW - 31 * DAY, [
      { second: 0, route: 'old_home', requests: 9_000, errors: 0, latencySumMs: 1, latencyMaxMs: 1 },
    ]);
    seed(store, 'probe', NOW - DAY, [
      { second: 0, route: 'probe_only', requests: 9_000, errors: 0, latencySumMs: 1, latencyMaxMs: 1 },
    ], { kind: 'probe' });
    seed(store, 'fallback', NOW - 2 * DAY, [
      { second: 0, route: 'ledger', requests: 4, errors: 0, latencySumMs: 400, latencyMaxMs: 150 },
    ], { stageStartedAt: null });

    const trends = store.readDemoTrends(NOW);
    expect(trends.available).toBe(true);
    expect(trends.windowDays).toBe(30);
    expect(trends.routes.map((r) => r.route)).toEqual(['store_home', 'catalog_list', 'product_detail', 'ledger', 'health']);
    expect(trends.routes[0]).toMatchObject({ route: 'store_home', requests: 100, errors: 1, errorRatePct: 1, avgMs: 200, maxMs: 400, status: 'steady' });
    expect(trends.routes[1]).toMatchObject({ status: 'degraded', errorRatePct: 10, avgMs: 100 });
    expect(trends.routes[2]).toMatchObject({ status: 'spiky', avgMs: 100, maxMs: 800 });
    expect(trends.routes[4]).toMatchObject({ route: 'health', avgMs: null, status: 'steady', errorRatePct: 0 });
    store.close();
  });
});

describe('formatDemoBaselineContext', () => {
  test('rounds the average and names the health label', () => {
    const trends = demoTrendsFromAggregates([
      { route: 'catalog_list', requests: 10, errors: 2, latencySumMs: 1205, maxMs: 210 },
    ]);
    expect(trends.routes[0]).toMatchObject({ errorRatePct: 20, avgMs: 120.5, status: 'degraded' });
    expect(formatDemoBaselineContext(trends)).toContain(
      'catalog_list: 121 ms avg, 210 ms max, 20.0% errors across 10 reqs (degraded)',
    );
  });

  test('returns nothing when the window is empty or the baseline is unavailable', () => {
    expect(formatDemoBaselineContext({ available: true, windowDays: 30, routes: [] })).toBeUndefined();
    expect(formatDemoBaselineContext({ available: false, windowDays: 30, routes: [] })).toBeUndefined();
  });
});
