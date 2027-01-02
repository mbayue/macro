/**
 * The Load Deck: a run drawn as the bridge load test the product is named after. Blocks are virtual
 * users, the deck sinks by each stage's p95 latency, and the dashed line is the stop limit. The same
 * drawing carries a plan (straight deck), a live run (sinks as stages finish), a report and a comparison.
 * Geometry lives in lib/deck.ts; the numbers it draws are also in the tables, so it is one labelled image.
 */
import { memo, type ReactNode, useId, useLayoutEffect, useRef, useState } from 'react';
import { cn, reducedMotion } from '@/lib/utils';
import { useWidth } from '../../hooks/useWidth.ts';
import { blockUnit, type DeckBay, type DeckFrame, type DeckStage, layoutDeck, overLimitWords, safeStagePosition, settleDeck } from '../../lib/deck.ts';
import { fmtGrouped, fmtMs } from '../../lib/format.ts';
import { TelemetryPanel } from '../studio/TelemetryFrame.tsx';

function canAnimate(): boolean {
  return (
    typeof window !== 'undefined' &&
    typeof requestAnimationFrame === 'function' &&
    document.visibilityState === 'visible' &&
    !reducedMotion()
  );
}

/** Where the deck is while it settles on its readings (see settleDeck), or null once it rests there. */
function useSettling({ readings, view, width }: Omit<DeckFrame, 'settle'>): DeckFrame | null {
  const [moving, setMoving] = useState<DeckFrame | null>(null);
  const drawn = useRef<DeckFrame | null>(null);

  // Before paint, so a new reading is never shown at its full depth first.
  useLayoutEffect(() => {
    const { totalMs, at } = settleDeck(drawn.current, { readings, view, width });
    const show = (ms: number) => {
      drawn.current = at(ms);
      setMoving(ms < totalMs ? drawn.current : null);
    };
    if (totalMs === 0 || !canAnimate()) {
      show(Number.POSITIVE_INFINITY);
      return;
    }
    show(0);
    const start = performance.now();
    let frame = requestAnimationFrame(function step(now) {
      show(now - start);
      if (now - start < totalMs) frame = requestAnimationFrame(step);
    });
    return () => cancelAnimationFrame(frame);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [readings.join(','), view.scaleMs, view.top, width]);

  return moving;
}

const STATE_WORDS: Record<DeckStage['state'], string> = {
  planned: 'not run yet',
  running: 'running now',
  pass: 'passed',
  fail: 'failed',
  error: 'no reading',
  skipped: 'not run',
};

function describeStage(s: DeckStage): string {
  const reading =
    s.p95Ms === null
      ? ''
      : `, response time ${fmtMs(s.p95Ms)} ms${s.errorRatePct === null ? '' : `, errors ${s.errorRatePct.toFixed(1)}%`}`;
  const length = s.durationSec > 0 ? ` for ${s.durationSec} s` : '';
  return `Stage ${s.position}: ${fmtGrouped(s.vus)} users${length}${reading}, ${STATE_WORDS[s.state]}`;
}

function Stack({ bay, safe }: { bay: DeckBay; safe: boolean }) {
  const { state } = bay.stage;
  // The one live stack: spring green in both themes, like its tile, outlined so it also holds on a light page.
  const marked = state === 'running' || (safe && state === 'pass');
  const solid = state === 'fail' ? 'fill-bad' : marked ? 'fill-primary' : state === 'pass' ? 'fill-bar' : null;
  return (
    <>
      {bay.blocks.map((b, i) => {
        const filled = solid === null ? 0 : state === 'running' ? b.fill : 1;
        return (
          <g key={i}>
            {filled > 0 && solid !== null ? (
              <rect className={solid} x={bay.x} y={b.y} width={bay.width * filled} height={b.height} rx={1.5} />
            ) : null}
            {filled < 1 || marked ? (
              <rect
                className={cn(
                  marked ? 'stroke-accent-text' : 'stroke-bar',
                  state === 'planned' ? 'fill-foreground/6' : 'fill-none',
                  state === 'skipped' && 'opacity-60',
                )}
                strokeWidth={1}
                strokeDasharray={state === 'skipped' || state === 'error' ? '3 3' : undefined}
                x={bay.x + 0.5}
                y={b.y + 0.5}
                width={bay.width - 1}
                height={Math.max(0.5, b.height - 1)}
                rx={1.5}
              />
            ) : null}
          </g>
        );
      })}
    </>
  );
}

export interface LoadDeckProps {
  stages: readonly DeckStage[];
  /** The plan's stop limits; null draws the deck without a limit line. */
  limits: { p95Ms: number; errorRatePct: number } | null;
  /** p95 per stage of another run of the same plan, drawn as a dashed deck behind this one. */
  ghostP95?: readonly (number | null)[] | undefined;
  /**
   * A run without its report yet. The drawing keeps one height while readings come in, and no stack is
   * marked as the Safe Capacity.
   */
  live?: boolean | undefined;
  /** Accessible name; the stage readings follow it. */
  title: string;
}

export const LoadDeck = memo(function LoadDeck({ stages, limits, ghostP95, live = false, title }: LoadDeckProps) {
  const [box, measured] = useWidth<HTMLDivElement>(960);
  const uid = useId();
  const width = Math.max(260, measured);
  const limitMs = limits?.p95Ms ?? null;
  const input = { stages, limitMs, width, live, ...(ghostP95 ? { ghostP95 } : {}) };
  const rest = layoutDeck(input);
  const moving = useSettling({ readings: stages.map((s) => s.p95Ms), view: rest.restView, width });
  const deck = moving === null ? rest : layoutDeck({ ...input, settle: moving.settle, view: moving.view });
  const safe = live ? null : safeStagePosition(stages);
  const measuredAny = stages.some((s) => s.p95Ms !== null);
  const { compact, left, right, restY, limitY, floorY } = deck;

  const ghost = ghostP95?.some((v, i) => v !== null || stages[i]?.ghostError)
    ? ` Baseline response time: ${ghostP95.map((v, i) => `stage ${i + 1} ${v === null ? STATE_WORDS[stages[i]?.ghostError ? 'error' : 'skipped'] : `${fmtMs(v)} ms`}`).join(', ')}.`
    : '';
  const desc = `${stages.map(describeStage).join('. ')}.${ghost}${limits ? ` Stop limits: response time ${fmtMs(limits.p95Ms)} ms, errors ${limits.errorRatePct}%.` : ''}`;

  return (
    <div ref={box} className="min-w-0">
      <svg
        className="block h-auto w-full"
        viewBox={`0 ${deck.top} ${width} ${deck.height - deck.top}`}
        role="img"
        aria-labelledby={`${uid}-t ${uid}-d`}
      >
        <title id={`${uid}-t`}>{title}</title>
        <desc id={`${uid}-d`}>{desc}</desc>
        {limitY !== null ? (
          <defs>
            <clipPath id={`${uid}-under`}>
              <rect x={0} y={0} width={width} height={limitY} />
            </clipPath>
            <clipPath id={`${uid}-over`}>
              <rect x={0} y={limitY} width={width} height={Math.max(0, deck.height - limitY)} />
            </clipPath>
          </defs>
        ) : null}

        {/* How far the deck sank from where it rests at 0 ms. */}
        <path className="fill-foreground/7" d={`${deck.deckPath} Z`} />
        <line className="stroke-border" strokeWidth={1} x1={left} x2={right} y1={restY} y2={restY} />

        {/* Gauge stems tie each reading in the bottom row to its place on the deck. */}
        {deck.bays.map((b) =>
          b.stage.p95Ms === null ? null : (
            <line key={b.stage.position} className="stroke-border" strokeWidth={1} x1={b.cx} x2={b.cx} y1={b.deckY + 3} y2={floorY + 8} />
          ),
        )}

        {limitY !== null && limitMs !== null ? (
          <>
            <line className="stroke-bad" strokeWidth={1.5} strokeDasharray="6 5" x1={left} x2={right} y1={limitY} y2={limitY} />
            <text
              className="fill-bad stroke-surface font-mono text-[11px] tabular-nums [paint-order:stroke]"
              strokeWidth={6}
              strokeLinejoin="round"
              x={left}
              y={limitY + 15}
            >
              {compact ? 'limit' : 'stop limit'} {fmtMs(limitMs)} ms
            </text>
          </>
        ) : null}

        {deck.ghostPath !== null ? (
          <path className="fill-none stroke-bar-hover" strokeWidth={1.75} strokeDasharray="5 4" d={deck.ghostPath} />
        ) : null}

        {/* The deck itself, in the failure colour where it is below the limit. */}
        <path
          className="fill-none stroke-foreground"
          strokeWidth={3}
          strokeLinecap="round"
          d={deck.deckPath}
          clipPath={limitY !== null ? `url(#${uid}-under)` : undefined}
        />
        {limitY !== null ? (
          <path className="fill-none stroke-bad" strokeWidth={3} d={deck.deckPath} clipPath={`url(#${uid}-over)`} />
        ) : null}

        {/* Supports, as an engineer draws them: a pin at one end, a roller at the other. */}
        <path className="fill-surface stroke-bar" strokeWidth={1.5} strokeLinejoin="round" d={`M${left} ${restY + 2} l6 10 h-12 Z`} />
        <circle className="fill-surface stroke-bar" strokeWidth={1.5} cx={right} cy={restY + 7.5} r={5} />

        {deck.bays.map((b) => {
          const s = b.stage;
          const over = limits === null ? null : overLimitWords(s, limits);
          const quiet = s.state === 'planned' || s.state === 'skipped';
          return (
            <g key={s.position}>
              <title>{describeStage(s)}</title>
              <line className="stroke-border" strokeWidth={1} x1={b.cx} x2={b.cx} y1={deck.labelY + 5} y2={Math.max(deck.labelY + 5, b.topY - 3)} />
              <Stack bay={b} safe={s.position === safe} />
              <text
                className={cn('stroke-surface font-mono text-xs tabular-nums [paint-order:stroke]', s.state === 'fail' ? 'fill-bad' : s.position === safe || s.state === 'running' ? 'fill-accent-text' : 'fill-foreground')}
                strokeWidth={6}
                strokeLinejoin="round"
                x={b.cx}
                y={deck.labelY}
                textAnchor="middle"
              >
                {fmtGrouped(s.vus)}
                {compact ? '' : ' users'}
              </text>
              <text
                className={cn('font-mono text-xs tabular-nums', s.state === 'fail' ? 'fill-bad' : s.p95Ms === null ? 'fill-muted-foreground' : 'fill-foreground')}
                x={b.cx}
                y={floorY + 22}
                textAnchor="middle"
              >
                {s.p95Ms !== null
                  ? `${fmtMs(s.p95Ms)}${compact ? '' : ' ms'}${b.clipped ? '+' : ''}`
                  : quiet && !measuredAny && s.durationSec > 0
                    ? `${s.durationSec} s`
                    : compact
                      ? '\u2013'
                      : STATE_WORDS[s.state]}
              </text>
              <text className="fill-muted-foreground font-mono text-[11px] tabular-nums" x={b.cx} y={floorY + 38} textAnchor="middle">
                {compact ? s.position : `Stage ${s.position}`}
              </text>
              {over !== null && !compact ? (
                <text className="fill-bad font-mono text-[11px]" x={b.cx} y={floorY + 53} textAnchor="middle">
                  {over}
                </text>
              ) : null}
            </g>
          );
        })}
      </svg>
    </div>
  );
});

/** The deck in its panel, with one sentence on how to read it. */
export function LoadDeckPanel({
  heading,
  headingId,
  aside,
  note,
  className,
  children,
  ...deck
}: LoadDeckProps & {
  heading: string;
  headingId: string;
  aside?: ReactNode;
  /** Replaces the default reading guide. */
  note?: ReactNode;
  className?: string | undefined;
  children?: ReactNode;
}) {
  const unit = blockUnit(Math.max(1, ...deck.stages.map((s) => s.vus)));
  const measured = deck.stages.some((s) => s.p95Ms !== null);
  return (
    <TelemetryPanel aria-labelledby={headingId} className={cn('gap-3', className)}>
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <h2 id={headingId} className="m-0 font-display text-[1.125rem] font-semibold tracking-[-0.025em] text-foreground">
          {heading}
        </h2>
        {aside ? <span className="font-mono text-xs text-muted-foreground tabular-nums">{aside}</span> : null}
      </div>
      <p className="m-0 max-w-[78ch] text-xs leading-relaxed text-muted-foreground">
        {note ??
          (measured
            ? `Each block is ${unit === 1 ? 'one user' : `${unit} users`}. The slower the site answered, the deeper the deck sinks. The reading is the time 95% of requests stayed under. A stage that sinks past the dashed stop limit fails.`
            : `Each block is ${unit === 1 ? 'one user' : `${unit} users`}. The deck is straight because nothing has been measured. As stages finish, it sinks by how slowly the site answered.`)}
      </p>
      <LoadDeck {...deck} />
      {children}
    </TelemetryPanel>
  );
}
