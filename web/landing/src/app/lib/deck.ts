/**
 * Load Deck geometry (pure, no DOM). In a bridge load test engineers park known loads on the deck and
 * read how far it sinks at each step, against the deflection the design allows. A Macro run is the same
 * test: each stage's virtual users are blocks standing on the deck, and the deck sinks under them by the
 * p95 latency that stage measured, towards the plan's stop limit.
 *
 * Only measured values bend the deck. A stage with no reading leaves it straight.
 */
import type { TestPlan } from '../../../../../src/types.ts';
import { roundHalfAway } from '../../../../../src/run/format.ts';
import type { RunModel } from './run-view.ts';

export type DeckStageState = 'planned' | 'running' | 'pass' | 'fail' | 'error' | 'skipped';

export interface DeckStage {
  /** 1-based stage number. */
  position: number;
  vus: number;
  durationSec: number;
  state: DeckStageState;
  /** p95 of all routes together, in whole ms as the tables show it; null until measured. */
  p95Ms: number | null;
  errorRatePct: number | null;
  /** 0..1 through a running stage. */
  progress?: number;
  /** The other run's stage behind this one errored, so its missing reading is not "not run". */
  ghostError?: boolean;
}

/** The stages of a plan nobody has run yet: loads on a straight deck. */
export function deckStagesFromPlan(plan: Pick<TestPlan, 'stages'>): DeckStage[] {
  return plan.stages.map((s, i) => ({
    position: i + 1,
    vus: s.vus,
    durationSec: s.durationSec,
    state: 'planned',
    p95Ms: null,
    errorRatePct: null,
  }));
}

/** Every planned stage of a run with what is known about it now, including stages that never started. */
export function deckStagesFromRun(model: Pick<RunModel, 'plan' | 'run' | 'stages'>, now: number): DeckStage[] {
  const planned = model.plan?.stages ?? [];
  const count = Math.max(planned.length, ...model.stages.map((s) => s.index + 1), 0);
  const waiting = model.run.status === 'running' || model.run.status === 'queued';
  return Array.from({ length: count }, (_, i) => {
    const s = model.stages.find((x) => x.index === i);
    const p = planned[i];
    const base = {
      position: i + 1,
      vus: s?.vus ?? p?.vus ?? 0,
      durationSec: s?.durationSec ?? p?.durationSec ?? 0,
      p95Ms: null,
      errorRatePct: null,
    };
    if (!s) return { ...base, state: waiting ? 'planned' : 'skipped' };
    if (s.status === 'running') {
      const progress =
        s.startedAt !== null && base.durationSec > 0
          ? Math.min(1, Math.max(0, (now - s.startedAt) / (base.durationSec * 1000)))
          : 0;
      return { ...base, state: 'running', progress };
    }
    if (s.status === 'error' || s.metrics === null) return { ...base, state: 'error' };
    return {
      ...base,
      state: s.verdict === 'fail' ? 'fail' : 'pass',
      p95Ms: roundHalfAway(s.metrics.overall.p95, 0),
      errorRatePct: roundHalfAway(s.metrics.overall.errorRatePct, 1),
    };
  });
}

/** The stage that holds the Safe Capacity: the heaviest one that passed. Null while stages are still to come. */
export function safeStagePosition(stages: readonly DeckStage[]): number | null {
  if (stages.some((s) => s.state === 'running' || s.state === 'planned')) return null;
  let best: DeckStage | null = null;
  for (const s of stages) if (s.state === 'pass' && (best === null || s.vus >= best.vus)) best = s;
  return best?.position ?? null;
}

/** Seconds of load still to come if every remaining stage runs. Sandbox setup between stages is not included. */
export function loadSecondsLeft(stages: readonly DeckStage[]): number {
  let left = 0;
  for (const s of stages) {
    if (s.state === 'planned') left += s.durationSec;
    else if (s.state === 'running') left += s.durationSec * (1 - (s.progress ?? 0));
  }
  return Math.round(left);
}

const BLOCK_UNITS = [1, 2, 5, 10, 20, 25, 50, 100, 200, 500] as const;
const MAX_ROWS = 12;

/** Virtual users per block: the smallest round unit that keeps the tallest stack at 12 rows or fewer. */
export function blockUnit(maxVus: number): number {
  for (const u of BLOCK_UNITS) if (maxVus / u <= MAX_ROWS) return u;
  return Math.ceil(maxVus / MAX_ROWS);
}

/** Readings past this many stop limits are drawn at this depth and marked; the printed number stays exact. */
export const MAX_LIMIT_RATIO = 3;

export interface DeckBlock {
  y: number;
  height: number;
  /** 0..1 of this block filled; only a running stage has partly filled blocks. */
  fill: number;
}

export interface DeckBay {
  stage: DeckStage;
  /** Centre of the bay. */
  cx: number;
  /** Left edge and width of the stack. */
  x: number;
  width: number;
  /** y of the deck under this stage. */
  deckY: number;
  /** y of the stack's top edge. */
  topY: number;
  blocks: DeckBlock[];
  /** The reading is deeper than the drawing goes. */
  clipped: boolean;
}

/** The scale and the crop of a drawing: the two things a new reading can change for the whole deck. */
export interface DeckView {
  /** Latency at the bottom of the drawing. */
  scaleMs: number;
  /** Top of the drawn area. Sunk stacks leave room above them, which is cut off. */
  top: number;
}

export interface DeckLayout {
  width: number;
  /** Top of the drawn area as drawn now. */
  top: number;
  /** Bottom of the drawn area. */
  height: number;
  compact: boolean;
  left: number;
  right: number;
  /** y of the unloaded deck: 0 ms. */
  restY: number;
  /** y of the stop limit, or null when the limit is not known. */
  limitY: number | null;
  floorY: number;
  unit: number;
  bays: DeckBay[];
  /**
   * Baseline of the user counts: one row above the highest stack at rest, so a heavy load that sank far never
   * reads as a lighter one. It is tied to the crop, so it stays in view while the stacks settle.
   */
  labelY: number;
  /** The deck from support to support. */
  deckPath: string;
  /** The same deck for a second run of the plan, when given. */
  ghostPath: string | null;
  /** The scale and crop this deck comes to rest at. */
  restView: DeckView;
}

export interface DeckLayoutInput {
  stages: readonly DeckStage[];
  limitMs: number | null;
  width: number;
  /** Depth per stage as drawn now, 0..1 of each reading; the settling animation passes less than 1. */
  settle?: readonly number[];
  /** Scale and crop as drawn now, while they move; the resting ones when omitted. */
  view?: DeckView;
  /** p95 per stage of another run of the same plan. */
  ghostP95?: readonly (number | null)[];
  /** A run without its report yet: the drawing keeps one height while readings come in. */
  live?: boolean;
}

const COMPACT_BELOW = 560;
const STACK_AREA = 104;
/** Room above the tallest stack for its label. */
const LABEL_AREA = 26;
const BLOCK_GAP = 2;
const r1 = (n: number): number => Math.round(n * 10) / 10;

/** Flat under each load, a smooth step between loads, anchored at both supports. */
function deckLine(left: number, right: number, restY: number, bays: readonly { cx: number; half: number; y: number }[]): string {
  let d = `M${r1(left)} ${r1(restY)}`;
  let x = left;
  let y = restY;
  const stepTo = (nx: number, ny: number) => {
    const mid = (x + nx) / 2;
    d += ` C${r1(mid)} ${r1(y)} ${r1(mid)} ${r1(ny)} ${r1(nx)} ${r1(ny)}`;
  };
  for (const b of bays) {
    stepTo(b.cx - b.half, b.y);
    d += ` H${r1(b.cx + b.half)}`;
    x = b.cx + b.half;
    y = b.y;
  }
  stepTo(right, restY);
  return d;
}

export function layoutDeck({ stages, limitMs, width, settle, view, ghostP95, live = false }: DeckLayoutInput): DeckLayout {
  const compact = width < COMPACT_BELOW;
  const left = compact ? 10 : 24;
  const right = width - left;
  const restY = LABEL_AREA + STACK_AREA;
  const readings = [...stages.map((s) => s.p95Ms), ...(ghostP95 ?? [])].filter((v): v is number => v !== null);
  // A plan has nothing to sink, so its depth only has to show that there is a limit.
  const depth = readings.length === 0 && !live ? 60 : compact ? 84 : 96;
  const floorY = restY + depth;
  const deepest = Math.max(0, ...readings);
  // With a limit the scale always reaches a little past it, so "how far from the limit" is what the eye reads.
  const cap = limitMs === null ? Number.POSITIVE_INFINITY : limitMs * MAX_LIMIT_RATIO;
  const restScaleMs = Math.max(limitMs === null ? 1 : limitMs * 1.16, Math.min(deepest, cap) * 1.04);
  const yAt = (ms: number, scaleMs: number): number => restY + (Math.min(ms, cap) / scaleMs) * depth;

  const maxVus = Math.max(1, ...stages.map((s) => s.vus));
  const unit = blockUnit(maxVus);
  const pitch = Math.min(15, STACK_AREA / (maxVus / unit));

  const highest = Math.min(
    restY,
    ...stages.map((s) => (s.p95Ms === null ? restY : yAt(s.p95Ms, restScaleMs)) - 3 - (s.vus / unit) * pitch),
  );
  const restView: DeckView = { scaleMs: restScaleMs, top: live ? 0 : Math.floor(Math.max(0, highest - LABEL_AREA)) };
  const { scaleMs, top } = view ?? restView;
  const toY = (ms: number): number => yAt(ms, scaleMs);

  const bayWidth = stages.length === 0 ? 0 : (right - left) / stages.length;
  const stackWidth = Math.min(compact ? 40 : 104, bayWidth * 0.62);

  const bays: DeckBay[] = stages.map((stage, i) => {
    const cx = left + bayWidth * (i + 0.5);
    const sunk = stage.p95Ms === null ? 0 : (toY(stage.p95Ms) - restY) * (settle?.[i] ?? 1);
    const deckY = restY + sunk;
    const rows = stage.vus / unit;
    const lit = stage.state === 'running' ? rows * (stage.progress ?? 0) : rows;
    const blocks: DeckBlock[] = [];
    for (let row = 0; row < rows; row++) {
      const share = Math.min(1, rows - row);
      const height = Math.max(1.5, pitch * share - BLOCK_GAP);
      blocks.push({
        y: r1(deckY - 3 - row * pitch - height),
        height: r1(height),
        fill: Math.min(1, Math.max(0, (lit - row) / share)),
      });
    }
    return {
      stage,
      cx: r1(cx),
      x: r1(cx - stackWidth / 2),
      width: r1(stackWidth),
      deckY: r1(deckY),
      topY: blocks[blocks.length - 1]?.y ?? r1(deckY - 3),
      blocks,
      clipped: stage.p95Ms !== null && stage.p95Ms > cap,
    };
  });

  const half = stackWidth / 2 + Math.min(8, bayWidth * 0.06);
  return {
    width,
    top: r1(top),
    height: floorY + (compact ? 46 : 58),
    compact,
    left,
    right,
    restY,
    limitY: limitMs === null ? null : r1(toY(limitMs)),
    floorY,
    unit,
    bays,
    labelY: r1(top + LABEL_AREA - 7),
    deckPath: deckLine(left, right, restY, bays.map((b) => ({ cx: b.cx, half, y: b.deckY }))),
    ghostPath:
      ghostP95 === undefined
        ? null
        : deckLine(
            left,
            right,
            restY,
            bays.map((b, i) => {
              const ms = ghostP95[i] ?? null;
              return { cx: b.cx, half, y: ms === null ? restY : toY(ms) };
            }),
          ),
    restView,
  };
}

const SETTLE_MS = 620;
const SETTLE_STAGGER_MS = 90;

/** What is on the screen at one moment. */
export interface DeckFrame {
  readings: readonly (number | null)[];
  /** How far the deck has sunk to each reading, 0..1. */
  settle: readonly number[];
  view: DeckView;
  width: number;
}

/**
 * The way from what is on the screen (null before the first paint) to a deck at rest on `to`. New readings
 * sink from 0 ms, stage by stage, and the scale and crop stretch along with them. A deck that is still
 * moving carries on from where it is. Nothing overshoots, because a deck drawn below its reading could
 * cross the limit line when the stage did not.
 */
export function settleDeck(from: DeckFrame | null, to: Omit<DeckFrame, 'settle'>): { totalMs: number; at: (ms: number) => DeckFrame } {
  const start = to.readings.map((v, i) => (v !== null && from?.readings[i] !== v ? 0 : (from?.settle[i] ?? 1)));
  // A new width is a new drawing: its scale and crop apply at once.
  const old = from !== null && from.width === to.width ? from.view : to.view;
  const moving = start.filter((s) => s < 1).length;
  const still = moving === 0 && old.scaleMs === to.view.scaleMs && old.top === to.view.top;
  const ease = (ms: number): number => 1 - (1 - Math.min(1, Math.max(0, ms / SETTLE_MS))) ** 3;
  const mix = (a: number, b: number, k: number): number => a + (b - a) * k;
  return {
    totalMs: still ? 0 : SETTLE_MS + SETTLE_STAGGER_MS * Math.max(0, moving - 1),
    at: (ms) => {
      let turn = 0;
      return {
        ...to,
        settle: start.map((s) => (s < 1 ? mix(s, 1, ease(ms - SETTLE_STAGGER_MS * turn++)) : 1)),
        view: { scaleMs: mix(old.scaleMs, to.view.scaleMs, ease(ms)), top: mix(old.top, to.view.top, ease(ms)) },
      };
    },
  };
}

/** Which stop limit a failed stage went over, in words, for the line under its reading. */
export function overLimitWords(stage: DeckStage, limits: { p95Ms: number; errorRatePct: number }): string | null {
  if (stage.state !== 'fail') return null;
  const p95 = stage.p95Ms !== null && stage.p95Ms > limits.p95Ms;
  const err = stage.errorRatePct !== null && stage.errorRatePct > limits.errorRatePct;
  if (p95 && err) return 'both over limit';
  if (p95) return 'too slow';
  if (err) return 'too many errors';
  return 'over a limit';
}
