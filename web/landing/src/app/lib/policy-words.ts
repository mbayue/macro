/**
 * Policy gate violations in plain words. The server keeps exact rule text because the planner reads it
 * back when it retries; people get what is wrong, where, and what is allowed. Unknown text is shown as is.
 */
import type { PolicyViolationView } from '../../../../../src/api-types.ts';
import { fmtGrouped } from './format.ts';

const count = (text: string): string => {
  const n = Number(text);
  return Number.isInteger(n) ? fmtGrouped(n) : text;
};

const RULES: readonly (readonly [RegExp, (...m: string[]) => string])[] = [
  [/^stage count (\S+) is outside/, (n) => `The plan has ${count(n!)} stages. It can have 1 to 6.`],
  [/^VU count (\S+) is not a whole number/, (n) => `${count(n!)} users. A stage can have 1 to 500.`],
  [/^VU count (\S+) is not greater than the previous stage \((\S+)\)/, (n, prev) =>
    `${count(n!)} users, but the stage before has ${count(prev!)}. Each stage needs more users than the one before.`],
  [/^duration (\S+) is not a whole number/, (s) => `Lasts ${count(s!)} seconds. A stage can last 30 to 180.`],
  [/^total duration (\S+) s is above/, (s) => `All stages together last ${count(s!)} seconds. The most is 600.`],
  [/^journey length (\S+) is outside/, (n) => `A visit has ${count(n!)} steps. It can have 1 to 8.`],
  [/^probability (\S+) is not a whole number/, (p) => `The chance is ${p}%. It must be a whole number from 1 to 100.`],
  [/^think time (\S+) is not a whole number/, (ms) => `The pause is ${count(ms!)} ms. It can be 0 to 10,000.`],
  [/^only one order_create step/, () => 'Only one step of a visit may place an order.'],
  [/^order_create probability (\S+) is above/, (p) => `${p}% of visits place an order. The most is 25%.`],
  [/^p95 limit (\S+) ms is outside/, (ms) => `The response time limit is ${count(ms!)} ms. It can be 100 to 5,000.`],
  [/^error rate limit (\S+)% is outside/, (p) => `The error limit is ${p}%. It can be 0.1% to 20%.`],
  [/^target origin (\S+) is not in/, (o) => `The plan aims at ${o}, which is not the site this test may reach.`],
  [/^target host (\S+) is on/, (h) => `The plan aims at ${h}, which Macro never tests.`],
  [/^target /, () => 'The site address is not valid. It must look like https://shop.example.com.'],
  [/^route "(.*)" is not in the (?:Route_Catalog|discovered routes)$/, (r) => `The plan visits ${r}, which is not a page this test may use.`],
];

/** What is wrong with the plan and what is allowed instead. */
export function violationText(v: Pick<PolicyViolationView, 'message'>): string {
  for (const [pattern, say] of RULES) {
    const m = pattern.exec(v.message);
    if (m) return say(...m.slice(1));
  }
  return v.message;
}

/** The part of the plan a violation is about: `stages[1].vus` is stage 2. */
export function violationPlace(v: Pick<PolicyViolationView, 'path'>): string {
  const at = /^(stages|journey)\[(\d+)\]/.exec(v.path);
  if (at) return `${at[1] === 'stages' ? 'Stage' : 'Visit step'} ${Number(at[2]) + 1}`;
  if (v.path === 'target') return 'Site';
  if (v.path === 'stages') return 'Stages';
  if (v.path === 'journey') return 'Visit';
  if (v.path.startsWith('stopThresholds')) return 'Stop limits';
  return 'Whole plan';
}
