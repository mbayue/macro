import { describe, expect, test } from 'bun:test';
import fc from 'fast-check';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import type { ConfigResponse, PlanResponse, RunSnapshot, StageView, VerifyStartResponse } from '../src/api-types.ts';
import { buildReport } from '../src/report/build.ts';
import type { Comparison } from '../src/report/compare.ts';
import type { StageMetrics, TestPlan } from '../src/types.ts';
import { CapacityGauge, gaugeScale } from '../web/landing/src/app/components/compare/CapacityGauge.tsx';
import { LoadDeck } from '../web/landing/src/app/components/deck/LoadDeck.tsx';
import { leadRouteOf, thinTicks } from '../web/landing/src/app/components/run/LatencyLineChart.tsx';
import { AiSection } from '../web/landing/src/app/components/run/Report.tsx';
import { fitLabel } from '../web/landing/src/app/components/run/RouteEndLabels.tsx';
import { RouteLegend } from '../web/landing/src/app/components/run/RouteEndLabels.tsx';
import { RunStrip, runTicks, stripBands } from '../web/landing/src/app/components/run/RunStrip.tsx';
import { parentCrumb, showsNextTarget } from '../web/landing/src/app/components/shell/shell-view.ts';
import { GateSidebar } from '../web/landing/src/app/components/studio/GateSidebar.tsx';
import { ProofSteps } from '../web/landing/src/app/components/VerifyPanel.tsx';
import { AppContext, type AppContextValue } from '../web/landing/src/app/context.tsx';
import { compareVerdict, comparisonDeck } from '../web/landing/src/app/lib/compare-view.ts';
import { applyEvent, modelFromSnapshot } from '../web/landing/src/app/lib/run-view.ts';
import {
  blockUnit,
  type DeckStage,
  deckStagesFromPlan,
  deckStagesFromRun,
  layoutDeck,
  loadSecondsLeft,
  overLimitWords,
  safeStagePosition,
  settleDeck,
} from '../web/landing/src/app/lib/deck.ts';
import { AI_SUGGESTION_REMOVED_NOTE, AI_WITHHELD_NOTE, aiModel } from '../web/landing/src/app/lib/report-view.ts';

const PLAN: TestPlan = {
  name: 'Weekend sale',
  target: 'https://yue.macro.my.id',
  stages: [
    { vus: 50, durationSec: 60 },
    { vus: 200, durationSec: 60 },
    { vus: 400, durationSec: 90 },
  ],
  journey: [{ route: 'store_home', probability: 100, thinkMs: 500 }],
  stopThresholds: { p95Ms: 1500, errorRatePct: 2 },
};

function metrics(p95: number, errorRatePct = 0): StageMetrics {
  const m = { requests: 1000, rps: 20, errorRatePct, http429: 0, p50: p95 / 3, p95, p99: p95 * 1.5 };
  return { overall: m, routes: { store_home: m } };
}

function stage(index: number, over: Partial<StageView> = {}): StageView {
  const p = PLAN.stages[index]!;
  return {
    index,
    vus: p.vus,
    durationSec: p.durationSec,
    status: 'done',
    errorReason: null,
    verdict: 'pass',
    metrics: metrics(300),
    startedAt: 1000,
    endedAt: 61_000,
    ...over,
  };
}

const deckStage = (over: Partial<DeckStage>): DeckStage => ({
  position: 1,
  vus: 100,
  durationSec: 60,
  state: 'pass',
  p95Ms: 200,
  errorRatePct: 0,
  ...over,
});

const LIMITS = { p95Ms: 1500, errorRatePct: 2 };

describe('Load Deck geometry', () => {
  test('a stage is drawn below the stop limit exactly when its p95 is over it', () => {
    fc.assert(
      fc.property(
        fc.array(fc.integer({ min: 0, max: 20_000 }), { minLength: 1, maxLength: 6 }),
        fc.integer({ min: 100, max: 5000 }),
        fc.integer({ min: 260, max: 1400 }),
        (p95s, limitMs, width) => {
          const deck = layoutDeck({ stages: p95s.map((p95Ms, i) => deckStage({ position: i + 1, p95Ms })), limitMs, width });
          for (const bay of deck.bays) {
            const p95 = bay.stage.p95Ms!;
            // Readings within 2% of the limit fall inside one rounded pixel of the line.
            if (p95 > limitMs * 1.02) expect(bay.deckY).toBeGreaterThan(deck.limitY!);
            if (p95 < limitMs * 0.98) expect(bay.deckY).toBeLessThan(deck.limitY!);
            expect(bay.deckY).toBeLessThanOrEqual(deck.floorY);
          }
          expect(deck.deckPath).not.toContain('NaN');
        },
      ),
    );
  });

  test('a deeper reading never draws a shallower deck, and only measured stages bend it', () => {
    const deck = layoutDeck({
      stages: [
        deckStage({ position: 1, p95Ms: 100 }),
        deckStage({ position: 2, p95Ms: 900 }),
        deckStage({ position: 3, state: 'planned', p95Ms: null }),
      ],
      limitMs: 1500,
      width: 900,
    });
    expect(deck.bays[1]!.deckY).toBeGreaterThan(deck.bays[0]!.deckY);
    expect(deck.bays[2]!.deckY).toBe(deck.restY);

    const planned = layoutDeck({ stages: deckStagesFromPlan(PLAN), limitMs: 1500, width: 900 });
    expect(planned.bays.every((b) => b.deckY === planned.restY)).toBe(true);
    expect(planned.limitY!).toBeGreaterThan(planned.restY);
  });

  test('stack height follows the user count, in round blocks and at most 12 rows', () => {
    expect([10, 100, 200, 250, 400, 500].map(blockUnit)).toEqual([1, 10, 20, 25, 50, 50]);
    fc.assert(
      fc.property(fc.integer({ min: 1, max: 500 }), (vus) => {
        const deck = layoutDeck({ stages: [deckStage({ vus })], limitMs: 1500, width: 900 });
        expect(deck.bays[0]!.blocks.length).toBe(Math.ceil(vus / deck.unit));
        expect(deck.bays[0]!.blocks.length).toBeLessThanOrEqual(12);
      }),
    );
    const two = layoutDeck({ stages: [deckStage({ vus: 100 }), deckStage({ position: 2, vus: 200 })], limitMs: 1500, width: 900 });
    expect(two.bays[1]!.blocks.length).toBe(two.bays[0]!.blocks.length * 2);
  });

  test('user counts stand in one row above every stack, however far a heavy load sank', () => {
    const stages = [
      deckStage({ vus: 300, p95Ms: 1180 }),
      deckStage({ position: 2, vus: 400, p95Ms: 2410, state: 'fail' }),
    ];
    const settled = layoutDeck({ stages, limitMs: 1500, width: 900 });
    for (const b of settled.bays) expect(settled.labelY).toBeLessThan(b.topY);
    // The row stays put and inside the crop while the stacks are still sinking to their readings.
    for (const settle of [[0, 0], [1, 0.4], [1, 1]]) {
      const deck = layoutDeck({ stages, limitMs: 1500, width: 900, settle });
      expect(deck.labelY).toBe(settled.labelY);
      expect(deck.labelY - 12).toBeGreaterThanOrEqual(deck.top);
    }
  });

  test('marks a reading that is deeper than the drawing, and keeps one size while the deck settles', () => {
    const stages = [deckStage({ p95Ms: 90_000, state: 'fail' })];
    const settled = layoutDeck({ stages, limitMs: 1500, width: 900 });
    expect(settled.bays[0]!.clipped).toBe(true);
    const start = layoutDeck({ stages, limitMs: 1500, width: 900, settle: [0] });
    expect(start.bays[0]!.deckY).toBe(start.restY);
    expect([start.top, start.height]).toEqual([settled.top, settled.height]);
  });

  test('a live run keeps one height from the first stage to the last reading, whatever it measures', () => {
    fc.assert(
      fc.property(
        fc.array(fc.integer({ min: 0, max: 20_000 }), { minLength: 1, maxLength: 6 }),
        fc.integer({ min: 260, max: 1400 }),
        (p95s, width) => {
          const sizes = Array.from({ length: p95s.length + 1 }, (_, done) => {
            const stages = p95s.map((p95Ms, i) =>
              deckStage({ position: i + 1, vus: (i + 1) * 80, ...(i < done ? { p95Ms } : { p95Ms: null, state: 'planned' as const }) }),
            );
            const deck = layoutDeck({ stages, limitMs: 1500, width, live: true });
            return `${deck.top} ${deck.height}`;
          });
          expect(new Set(sizes).size).toBe(1);
        },
      ),
    );
  });

  test('a new reading sinks from 0 ms without a jump, an overshoot or a false crossing of the limit', () => {
    const limitMs = 1500;
    const width = 900;
    const reading = fc.integer({ min: 0, max: 6000 });
    fc.assert(
      fc.property(fc.array(reading, { minLength: 1, maxLength: 4 }), reading, (earlier, next) => {
        const at = (p95s: readonly (number | null)[]) => {
          const stages = p95s.map((p95Ms, i) => deckStage({ position: i + 1, p95Ms }));
          const input = { stages, limitMs, width, live: true };
          return { input, to: { readings: p95s, view: layoutDeck(input).restView, width } };
        };
        const before = at([...earlier, null]);
        const after = at([...earlier, next]);
        const resting = settleDeck(null, before.to).at(Number.POSITIVE_INFINITY);
        const settle = settleDeck(resting, after.to);
        const drawn = (ms: number) => {
          const { settle: depth, view } = settle.at(ms);
          return layoutDeck({ ...after.input, settle: depth, view });
        };

        // The first frame is the picture that was already on the screen.
        const first = drawn(0);
        const shown = layoutDeck(before.input);
        expect(first.limitY).toBe(shown.limitY);
        expect(first.bays.map((b) => b.deckY)).toEqual(shown.bays.map((b) => b.deckY));

        let last = first.restY;
        for (let ms = 0; ms <= settle.totalMs; ms += 40) {
          const deck = drawn(ms);
          const sunk = deck.bays.at(-1)!.deckY;
          expect(sunk).toBeGreaterThanOrEqual(last);
          last = sunk;
          for (const bay of deck.bays) {
            expect(bay.deckY).toBeLessThanOrEqual(deck.floorY);
            // One tenth of a unit is the rounding of both lines.
            if (bay.stage.p95Ms! <= limitMs) expect(bay.deckY).toBeLessThanOrEqual(deck.limitY! + 0.1);
          }
        }
        expect(drawn(settle.totalMs).deckPath).toBe(layoutDeck(after.input).deckPath);
      }),
    );
  });

  test('a deck that is still moving carries on from where it is, and one at rest does not move', () => {
    const view = { scaleMs: 1740, top: 0 };
    const half = settleDeck(null, { readings: [400, null], view, width: 900 }).at(200);
    expect(half.settle[0]!).toBeGreaterThan(0);
    expect(half.settle[0]!).toBeLessThan(1);
    const next = settleDeck(half, { readings: [400, 900], view: { scaleMs: 2000, top: 40 }, width: 900 });
    expect(next.at(0)).toMatchObject({ settle: [half.settle[0]!, 0], view });
    const rest = next.at(next.totalMs);
    expect(rest).toMatchObject({ settle: [1, 1], view: { scaleMs: 2000, top: 40 } });
    expect(settleDeck(rest, { readings: [400, 900], view: rest.view, width: 900 }).totalMs).toBe(0);
    // A new width is a new drawing, so its scale and crop do not glide.
    expect(settleDeck(rest, { readings: [400, 900], view, width: 358 })).toMatchObject({ totalMs: 0 });
  });

  test('survives no stages and no known limit', () => {
    const empty = layoutDeck({ stages: [], limitMs: null, width: 300 });
    expect(empty.limitY).toBeNull();
    expect(empty.deckPath).not.toContain('NaN');
  });
});

describe('Load Deck stages from a run', () => {
  const run = { id: 'r', kind: 'run', planHash: 'h', statusReason: null, runtime: 'runsc', startedAt: 0, endedAt: null, probeResult: null } as const;

  test('tells running, planned, failed, unread and never-run stages apart', () => {
    const live = deckStagesFromRun(
      { run: { ...run, status: 'running' }, plan: PLAN, stages: [stage(0), stage(1, { status: 'running', verdict: null, metrics: null, startedAt: 1000, endedAt: null })] },
      31_000,
    );
    expect(live.map((s) => s.state)).toEqual(['pass', 'running', 'planned']);
    expect(live[1]!.progress).toBe(0.5);
    expect(loadSecondsLeft(live)).toBe(30 + 90);
    // No stage is called safe while a heavier one is still to come.
    expect(safeStagePosition(live)).toBeNull();

    const ended = deckStagesFromRun(
      { run: { ...run, status: 'halted' }, plan: PLAN, stages: [stage(0), stage(1, { verdict: 'fail', metrics: metrics(2400, 4) })] },
      0,
    );
    expect(ended.map((s) => s.state)).toEqual(['pass', 'fail', 'skipped']);
    expect(ended[1]!.p95Ms).toBe(2400);
    expect(safeStagePosition(ended)).toBe(1);
    expect(loadSecondsLeft(ended)).toBe(0);

    const broken = deckStagesFromRun(
      { run: { ...run, status: 'failed' }, plan: PLAN, stages: [stage(0, { status: 'error', verdict: null, metrics: null })] },
      0,
    );
    expect(broken[0]).toMatchObject({ state: 'error', p95Ms: null });
  });

  test('names the limit a failed stage crossed, including a failure on errors alone', () => {
    expect(overLimitWords(deckStage({ state: 'fail', p95Ms: 2400, errorRatePct: 4 }), LIMITS)).toBe('both over limit');
    expect(overLimitWords(deckStage({ state: 'fail', p95Ms: 2400 }), LIMITS)).toBe('too slow');
    expect(overLimitWords(deckStage({ state: 'fail', p95Ms: 300, errorRatePct: 4 }), LIMITS)).toBe('too many errors');
    expect(overLimitWords(deckStage({}), LIMITS)).toBeNull();
  });

  test('LoadDeck renders its readings as text for assistive technology with zero style= attributes', () => {
    const html = renderToStaticMarkup(
      createElement(LoadDeck, {
        title: 'Load by stage',
        limits: LIMITS,
        stages: [deckStage({}), deckStage({ position: 2, vus: 400, state: 'fail', p95Ms: 2400, errorRatePct: 4 }), deckStage({ position: 3, state: 'skipped', p95Ms: null, errorRatePct: null })],
      }),
    );
    expect(html).toContain('role="img"');
    expect(html).toContain('Stage 2: 400 users for 60 s, response time 2,400 ms, errors 4.0%, failed');
    expect(html).toContain('Stage 3: 100 users for 60 s, not run');
    expect(html).toContain('Stop limits: response time 1,500 ms, errors 2%.');
    expect(html).toContain('both over limit');
    expect(html).not.toMatch(/\sstyle=/i);
  });

  test('a comparison stage with no duration reads "not run", never "0 s"', () => {
    // comparisonDeck uses durationSec: 0 for stages it cannot time; a baseline-only comparison has no readings.
    const html = renderToStaticMarkup(
      createElement(LoadDeck, {
        title: 'Load by stage',
        limits: LIMITS,
        stages: [
          deckStage({ position: 1, durationSec: 0, state: 'skipped', p95Ms: null, errorRatePct: null }),
          deckStage({ position: 2, durationSec: 0, state: 'skipped', p95Ms: null, errorRatePct: null }),
        ],
      }),
    );
    // Both stage labels read "not run": no invented p95 and no "0 s" duration.
    expect(html.match(/>not run</g)).toHaveLength(2);
    expect(html).not.toContain('0 s');
    expect(html).not.toContain('200 ms');
    expect(html).not.toContain('both over limit');
  });
});

describe('a stage event keeps the per-second samples', () => {
  test('stage_end without samples does not wipe what the snapshot brought', () => {
    const samples = [{ second: 0, route: 'store_home', requests: 5, errors: 0, avgMs: 20, maxMs: 40 }];
    const snap: RunSnapshot = {
      run: { id: 'r1', kind: 'run', planHash: 'h', status: 'running', statusReason: null, runtime: 'runsc', startedAt: 1, endedAt: null, visibility: 'public', probeResult: null },
      plan: PLAN,
      stages: [stage(0, { status: 'running', verdict: null, metrics: null, startedAt: 1, endedAt: null, samples })],
      decisions: [],
      events: [],
      report: null,
      modelCalls: [],
      routes: [],
    };
    const model = modelFromSnapshot(snap);
    const payload = { index: 0, vus: 50, durationSec: 60, status: 'done', errorReason: null, verdict: 'pass', metrics: metrics(31), startedAt: 1, endedAt: 61_000 };
    const result = applyEvent(model, { id: 7, type: 'stage_end', runId: 'r1', stageIdx: 0, ts: 61_000, payload });
    expect(result.applied).toBe(true);
    expect(model.stages[0]?.status).toBe('done');
    expect(model.stages[0]?.samples).toEqual(samples);
  });
});

describe('Run Compare answer', () => {
  type Ok = Extract<Comparison, { kind: 'ok' }>;
  const value = (baseline: string, later: string, percentChange: string | null) => ({ baseline, later, difference: null, percentChange });
  function comparison(a: number | null, b: number | null, stages: [number, string, string, string | null][], breaking: number | null = null): Ok {
    const summary = (safe: number | null, brk: number | null) => ({
      runId: 'r',
      startedAt: 0,
      safeCapacity: safe,
      breakingPoint: brk,
      firstDegradedRoute: null,
      safeCapacityDisplay: '',
      breakingPointDisplay: '',
      firstDegradedRouteDisplay: '',
    });
    return {
      kind: 'ok',
      baseline: summary(a, null),
      later: summary(b, breaking),
      headline: { safeCapacity: { baseline: '', later: '' }, breakingPoint: { baseline: '', later: '' }, firstDegradedRoute: { baseline: '', later: '' } },
      stages: stages.map(([vus, x, y, pct], i) => ({
        index: i,
        displayIndex: i + 1,
        vus,
        overall: { p95Ms: value(x, y, pct), errorRatePct: value('0.0%', '0.4%', null), rps: value('1.0', '1.0', null) },
        routes: [],
      })),
      routes: [],
    };
  }

  test('says which run held more and compares the heaviest stage both ran', () => {
    expect(compareVerdict(comparison(300, 400, [[300, '1180', '610', '-48.3%'], [400, '2410', '1140', '-52.7%']]))).toBe(
      'The site now handles 400 users at once, up from 300. At 400 users it got faster: 1,140 ms instead of 2,410 ms.',
    );
    expect(compareVerdict(comparison(300, 200, [[200, '400', '900', '+125.0%'], [300, '900', 'not run', null]]))).toBe(
      'The site now handles 200 users at once, down from 300. At 200 users it got slower: 900 ms instead of 400 ms.',
    );
    expect(compareVerdict(comparison(200, 200, [[200, '400', '400', '0.0%']]))).toBe('The site handled 200 users at once in both runs. At 200 users it answered just as fast, in 400 ms.');
    expect(compareVerdict(comparison(null, null, [[100, '2410', '2410', '0.0%']]))).toBe(
      'No stage stayed within the limits in either run. At 100 users it answered just as fast, in 2,410 ms.',
    );
    expect(compareVerdict(comparison(null, 100, [[100, '2410', '900', '-62.7%']]))).toContain('In the earlier one no stage stayed within the limits.');
    expect(compareVerdict(comparison(null, null, [[50, 'no reading', 'no reading', null], [100, 'not run', 'not run', null]]))).toBe(
      'No stage was measured in either run.',
    );
    expect(compareVerdict(comparison(null, 100, [[50, 'no reading', '31', null]]))).toBe(
      'In the later run the site handled 100 users at once. In the earlier one no stage was measured.',
    );
    expect(compareVerdict(comparison(100, null, [[50, '31', 'no reading', null]]))).toBe(
      'In the later run no stage was measured. In the earlier one the site handled 100 users at once.',
    );
  });

  test('draws the later run with the baseline behind it, and no reading where a run did not go', () => {
    const deck = comparisonDeck(comparison(300, 200, [[200, '400', '900', '+125.0%'], [300, '900', '1600', '+77.8%'], [400, '1200', 'not run', null]], 300));
    expect(deck.stages.map((s) => [s.state, s.p95Ms, s.errorRatePct])).toEqual([
      ['pass', 900, 0.4],
      ['fail', 1600, 0.4],
      ['skipped', null, 0.4],
    ]);
    expect(deck.ghostP95).toEqual([400, 900, 1200]);
  });
});

describe('charts across a run', () => {
  const samples = (seconds: number, avgMs: number) =>
    Array.from({ length: seconds }, (_, second) => ({ second, route: 'store_home', requests: 5, errors: 0, avgMs, maxMs: avgMs }));

  test('stripBands lays stages end to end and skips the ones without samples', () => {
    const stages = [stage(0, { samples: samples(60, 20) }), stage(1), stage(2, { samples: samples(91, 40) })];
    expect(stripBands(stages)).toEqual([
      { index: 0, vus: 50, start: 0, seconds: 60 },
      { index: 2, vus: 400, start: 60, seconds: 91 },
    ]);
  });

  test('RunStrip opens on the whole run with one button per measured stage, and renders nothing without samples', () => {
    const html = renderToStaticMarkup(
      createElement(RunStrip, { stages: [stage(0, { samples: samples(60, 20) }), stage(1, { samples: samples(60, 40) })], routes: [] }),
    );
    expect(html).toContain('Average response time each second, whole run');
    expect(html).toContain('Stage 1 \u00B7 50 users');
    expect(html.match(/aria-pressed="true"/g)).toHaveLength(1);
    expect(html.match(/aria-pressed="false"/g)).toHaveLength(2);
    expect(html).not.toMatch(/\sstyle=/i);
    expect(renderToStaticMarkup(createElement(RunStrip, { stages: [stage(0)], routes: [] }))).toBe('');
  });

  test('time ticks never pass the last second of a run', () => {
    expect(runTicks(60).map((t) => t.value)).toEqual([0, 10, 20, 30, 40, 50]);
    expect(runTicks(61).map((t) => t.value)).toEqual([0, 10, 20, 30, 40, 50, 60]);
    expect(runTicks(600).map((t) => t.value)).toEqual([0, 60, 120, 180, 240, 300, 360, 420, 480, 540]);
    expect(runTicks(1).map((t) => t.value)).toEqual([0]);
  });

  test('the route legend is readable by assistive tech and names the full path on hover', () => {
    const long = '/assets/products/2026/very-long-product-image-name-blue.jpg';
    const html = renderToStaticMarkup(
      createElement(RouteLegend, {
        items: [{ route: 'r1', lead: true, dash: undefined }, { route: 'r2', lead: false, dash: '5 4' }],
        routes: [{ id: 'r1', path: long }, { id: 'r2', path: '/cart' }],
      }),
    );
    expect(html).not.toContain('aria-hidden');
    expect(html).toContain(`title="${long}"`);
    expect(html).toContain('>/cart<');
  });

  test('keeps labels apart and both ends of a long path', () => {
    const ticks = [0, 30, 60, 90, 120].map((value) => ({ value }));
    expect(thinTicks(ticks, (v) => v, 40).map((t) => t.value)).toEqual([0, 60, 120]);
    expect(fitLabel('product_detail')).toBe('product_detail');
    expect(fitLabel('/assets/index-3f2a91.js')).toHaveLength(17);
    expect(fitLabel('/assets/index-3f2a91.js')).toEndWith('3f2a91.js'.slice(-8));
  });

  test('leadRouteOf picks the slowest route at the last reading, so every chart accents the same one', () => {
    expect(
      leadRouteOf([
        { route: 'a', points: [{ x: 0, y: 900 }, { x: 1, y: 100 }] },
        { route: 'b', points: [{ x: 0, y: 50 }, { x: 1, y: 300 }] },
      ]),
    ).toBe('b');
    expect(leadRouteOf([])).toBeUndefined();
  });
});

describe('Runs Table gauge', () => {
  test('uses one round scale for every row and draws nothing without a result', () => {
    expect(gaugeScale([{ safeCapacity: 300, breakingPoint: 400 }, { safeCapacity: 250, breakingPoint: null }])).toBe(400);
    expect(gaugeScale([])).toBeGreaterThan(0);
    expect(renderToStaticMarkup(createElement(CapacityGauge, { safe: null, breaking: null, max: 500 }))).toBe('');
    const html = renderToStaticMarkup(createElement(CapacityGauge, { safe: 250, breaking: 400, max: 500 }));
    expect(html).toContain('width="50.00%"');
    expect(html).toContain('x="80.00%"');
    // Centered on the coordinate, not ending on it.
    expect(html).toContain('transform="translate(-1.25 0)"');
    expect(html).not.toMatch(/\sstyle=/i);
  });
});

describe('Top Context Bar', () => {
  test('leads back from a run or comparison, and never shows the next target beside a run that had its own', () => {
    expect(parentCrumb({ view: 'run', id: 'x', tab: 'overview' })).toEqual({ label: 'Runs Table', href: '#/runs' });
    expect(parentCrumb({ view: 'new' })).toBeNull();
    expect(showsNextTarget({ view: 'new' })).toBe(true);
    expect(showsNextTarget({ view: 'run', id: 'x', tab: 'overview' })).toBe(false);
    expect(showsNextTarget({ view: 'probe', id: 'x' })).toBe(false);
  });
});

describe('text that must not overclaim', () => {
  const app = (value: Partial<ConfigResponse> = {}): AppContextValue =>
    ({
      config: { webOrigin: 'https://yue.macro.my.id', catalog: [], examples: [], ...value },
      me: null,
      refreshMe: async () => {},
      navigate: () => {},
      announce: () => {},
    }) as unknown as AppContextValue;

  function report(ai: NonNullable<ReturnType<typeof buildReport>['ai']>) {
    return {
      ...buildReport({
        runId: 'r',
        planHash: 'h',
        status: 'completed',
        runtime: 'runsc',
        plan: PLAN,
        stages: [{ index: 0, vus: 50, durationSec: 60, status: 'done', metrics: metrics(200), verdict: 'pass' }],
        decisions: [],
        events: [],
        routeOrder: ['store_home'],
      }),
      ai,
    };
  }

  test('a withheld explanation is shown as fixed-code text, never as the AI explanation', () => {
    const r = report({ status: 'withheld', explanation: 'Safe capacity: 50 virtual users.', suggestions: ['Cache the home page.'], notes: [AI_WITHHELD_NOTE] });
    expect(aiModel(r)).toMatchObject({ withheld: true, notes: [] });
    const html = renderToStaticMarkup(createElement(AiSection, { report: r }));
    expect(html).toContain('The AI explanation was held back');
    expect(html).toContain('Summary from the measured values');
    expect(html).not.toContain('>Explanation<');
  });

  test('the same server note on a published explanation means a suggestion was removed', () => {
    const r = report({ status: 'ok', explanation: 'It held.', suggestions: [], notes: [AI_WITHHELD_NOTE] });
    expect(aiModel(r)).toMatchObject({ withheld: false, notes: [AI_SUGGESTION_REMOVED_NOTE] });
    expect(renderToStaticMarkup(createElement(AiSection, { report: r }))).toContain('>Explanation<');
  });

  test('when both the explanation and a suggestion fail Number Guard, both are said', () => {
    const r = report({
      status: 'withheld',
      explanation: 'Safe capacity: 50 virtual users.',
      suggestions: [],
      notes: [AI_WITHHELD_NOTE, 'AI suggestion removed: unverified number'],
    });
    expect(aiModel(r)).toMatchObject({ withheld: true, notes: [AI_SUGGESTION_REMOVED_NOTE] });
    const html = renderToStaticMarkup(createElement(AiSection, { report: r }));
    expect(html).toContain('The AI explanation was held back');
    expect(html).toContain(AI_SUGGESTION_REMOVED_NOTE);
  });

  test('the approval panel states what will run and no invented rule count', () => {
    const review: PlanResponse = {
      draftId: 'd',
      plan: PLAN,
      planText: '{}',
      planHash: 'h',
      rationale: null,
      gate: { status: 'accepted' },
      parseError: null,
      modelCalls: [],
      routes: [],
    };
    const html = renderToStaticMarkup(
      createElement(
        AppContext.Provider,
        { value: app() },
        createElement(GateSidebar, {
          review,
          activeOrigin: PLAN.target,
          targetMode: 'demo',
          verifiedOrigin: null,
          busy: null,
          reviewSeq: 1,
          pendingRouteIds: null,
          alive: { current: true },
          startFromBar: { current: null },
          onBusyChange: () => {},
          onCancelPlan: () => {},
          onRevisePlan: () => {},
          onStarted: () => {},
          onInViewChange: () => {},
        }),
      ),
    );
    expect(html).toContain('yue.macro.my.id');
    expect(html).toMatch(/Most users at once<\/dt><dd[^>]*>400<\/dd>/);
    expect(html).toContain('3 min 30 s in 3 stages');
    expect(html).toContain('slower than 1,500 ms or over 2% errors');
    expect(html).toContain('Approve &amp; Run');
    expect(html).not.toContain('Approved Plan');
    expect(html).not.toMatch(/\d\/\d rules/);

    const staleHtml = renderToStaticMarkup(
      createElement(
        AppContext.Provider,
        { value: app() },
        createElement(GateSidebar, {
          review,
          stale: true,
          activeOrigin: PLAN.target,
          targetMode: 'demo',
          verifiedOrigin: null,
          busy: null,
          reviewSeq: 1,
          pendingRouteIds: null,
          alive: { current: true },
          startFromBar: { current: null },
          onBusyChange: () => {},
          onCancelPlan: () => {},
          onRevisePlan: () => {},
          onStarted: () => {},
          onInViewChange: () => {},
        }),
      ),
    );
    expect(staleHtml).toContain('Draft again or keep this plan');
    expect(staleHtml).toContain('Out of date');
    expect(staleHtml).not.toContain('Ready for your approval');
    expect(staleHtml).not.toContain('Approve &amp; Run');
  });

  test('verification shows one method at a time, so nobody publishes both', () => {
    const pending: VerifyStartResponse = {
      token: 'tok-123',
      txtName: '_macro-verify.shop.example.com',
      txtValue: 'macro-verify=tok-123',
      wellKnownUrl: 'https://shop.example.com/.well-known/macro-site-verification',
    };
    const html = renderToStaticMarkup(createElement(AppContext.Provider, { value: app() }, createElement(ProofSteps, { pending })));
    expect(html).toContain('Choose one way to prove it');
    expect(html).toContain('_macro-verify.shop.example.com');
    expect(html).not.toContain('.well-known/macro-site-verification');
  });
});

describe('app stylesheet', () => {
  test('breakpoints are px, so sm: and lg: sort below the min-[861px] and min-[1180px] rules they share elements with', () => {
    const css = readFileSync(join(import.meta.dir, '../web/landing/src/app/tailwind.css'), 'utf8');
    for (const [name, px] of [['sm', 640], ['md', 768], ['lg', 1024], ['xl', 1280], ['2xl', 1536]] as const) {
      expect(css).toContain(`--breakpoint-${name}: ${px}px;`);
    }
  });

  test('the card layout for text tables is for screens only, so a printed page keeps real table headers', () => {
    const css = readFileSync(join(import.meta.dir, '../web/landing/src/app/tailwind.css'), 'utf8');
    expect(css).toContain('@media screen and (max-width: 860px) {');
    expect(css).not.toContain('@media (max-width: 860px) {\n    .data-table--stack');
    const landing = readFileSync(join(import.meta.dir, '../web/landing/src/landing.css'), 'utf8');
    // Phones lay the limits table out as blocks; its header is hidden visually, not from screen readers.
    expect(landing).not.toContain('.lp-table thead { display: none; }');
    expect(landing).toContain('.lp-table thead { position: absolute;');
  });
});
