import { describe, expect, test } from 'bun:test';
import { evaluatePlan } from '../src/plan/policy.ts';
import type { TestPlan } from '../src/types.ts';
import { violationPlace, violationText } from '../web/landing/src/app/lib/policy-words.ts';
import { formatDuration } from '../web/landing/src/app/lib/run-view.ts';

const SITE = 'https://shop.example.com';

/** Every rule broken at least once, through the real gate, so a reworded rule cannot slip past the plain words. */
const broken: readonly TestPlan[] = [
  {
    name: 'x',
    target: 'https://other.example.com',
    stages: [{ vus: 750, durationSec: 10 }, { vus: 50, durationSec: 3600 }],
    journey: [
      { route: 'admin_export', probability: 0, thinkMs: 20_000 },
      { route: 'order_create', probability: 60, thinkMs: 0 },
      { route: 'order_create', probability: 10, thinkMs: 0 },
    ],
    stopThresholds: { p95Ms: 9000, errorRatePct: 50 },
  },
  { name: 'x', target: 'not a url', stages: [], journey: [], stopThresholds: { p95Ms: 1500, errorRatePct: 2 } },
  { name: 'x', target: 'https://127.0.0.1', stages: [{ vus: 1, durationSec: 30 }], journey: [{ route: 'store_home', probability: 1, thinkMs: 0 }], stopThresholds: { p95Ms: 1500, errorRatePct: 2 } },
];

describe('plan violations in plain words', () => {
  const all = broken.flatMap((plan) => {
    const gate = evaluatePlan(plan, [SITE]);
    return gate.status === 'rejected' ? gate.violations : [];
  });

  test('every rule the gate can report has its own plain sentence', () => {
    // One entry per kind of message the gate writes: the text up to its first value.
    expect([...new Set(all.map((v) => v.message.replace(/ (?:"|\d|https?:|-).*/, '')))].sort()).toEqual([
      'VU count', 'duration', 'error rate limit', 'journey length', 'only one order_create step is allowed', 'order_create probability',
      'p95 limit', 'probability', 'route', 'stage count', 'target host', 'target is not an absolute URL with an authority',
      'target origin', 'think time', 'total duration',
    ]);
    for (const v of all) {
      expect(violationText(v)).not.toBe(v.message);
      expect(violationText(v)).not.toMatch(/VU|p95|probability|Target_|Route_Catalog|undefined|NaN/);
      expect(violationPlace(v)).not.toMatch(/[[\].]/);
    }
  });

  test('says what is wrong, where, and what is allowed', () => {
    const v = { path: 'stages[1].vus', message: 'VU count 50 is not greater than the previous stage (750)' };
    expect(violationPlace(v)).toBe('Stage 2');
    expect(violationText(v)).toBe('50 users, but the stage before has 750. Each stage needs more users than the one before.');
  });

  test('shows text it does not know as it is', () => {
    expect(violationText({ message: 'a new rule' })).toBe('a new rule');
    expect(violationPlace({ path: '' })).toBe('Whole plan');
  });

  test('names the part of the plan for every path the gate uses', () => {
    expect(Object.fromEntries([...new Set(all.map((v) => v.path))].map((path) => [path, violationPlace({ path })]))).toEqual({
      target: 'Site', stages: 'Stages', journey: 'Visit',
      'stages[0].vus': 'Stage 1', 'stages[0].durationSec': 'Stage 1', 'stages[1].vus': 'Stage 2', 'stages[1].durationSec': 'Stage 2',
      'journey[0].route': 'Visit step 1', 'journey[0].probability': 'Visit step 1', 'journey[0].thinkMs': 'Visit step 1',
      'journey[1].probability': 'Visit step 2', 'journey[2].route': 'Visit step 3',
      'stopThresholds.p95Ms': 'Stop limits', 'stopThresholds.errorRatePct': 'Stop limits',
    });
  });

  test('keeps an odd route name whole', () => {
    expect(violationText({ message: 'route "a is not in b" is not in the Route_Catalog' })).toContain('visits a is not in b, which');
  });
});

test('a finished length names its units', () => {
  expect([0, 45_000, 300_000, 387_000].map(formatDuration)).toEqual(['0 s', '45 s', '5 min', '6 min 27 s']);
});
