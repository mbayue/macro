import { type ReactNode, useEffect, useRef, useState } from 'react';
import type { PlanResponse } from '../../../../../../src/api-types.ts';
import type { TestPlan } from '../../../../../../src/types.ts';
import { Badge } from '@/components/ui/badge';
import { Button, buttonVariants } from '@/components/ui/button';
import { cn, reducedMotion } from '@/lib/utils';
import { useApp } from '../../context.tsx';
import { type ApiError, postApprove, VERIFICATION_ERROR } from '../../lib/api.ts';
import { GateRules } from '../GateRules.tsx';
import { fmtGrouped } from '../../lib/format.ts';
import { formatDuration } from '../../lib/run-view.ts';
import { TurnstileBox, useTurnstile } from '../Turnstile.tsx';
import { AlertRegion, Busy, ConfirmButton } from '../ui.tsx';
import {
  isApprovable,
  planSize,
  resolveGateStatus,
  type StudioBusy,
  type TargetMode,
} from './studio-view.ts';
import { DitherBanner, TelemetryPanel } from './TelemetryFrame.tsx';

const fmt = fmtGrouped;
const TAG_CLASS = 'px-2 py-[3px] font-mono text-xs leading-[1.2]';

export interface GateSidebarProps {
  review: PlanResponse | null;
  /** True when the Traffic Description or the target changed after this plan was drafted. */
  stale?: boolean | undefined;
  activeOrigin: string;
  targetMode: TargetMode;
  verifiedOrigin: { origin: string; host: string } | null;
  busy: StudioBusy;
  reviewSeq: number;
  pendingRouteIds: string[] | null;
  alive: React.RefObject<boolean>;
  startFromBar: React.RefObject<(() => void) | null>;
  onBusyChange: (b: StudioBusy) => void;
  onCancelPlan: () => void;
  onRevisePlan: (routeIds: string[]) => void;
  onStarted: (runId: string) => void;
  onInViewChange: (inView: boolean) => void;
  /** Shown under the rules until a plan is drafted. */
  children?: ReactNode;
}

/**
 * Sticky right column (>= 1180px) stacking last below 1180px:
 * the rules a plan must pass, then, once one is drafted, the verdict with what will run and Approve & Run.
 */
export function GateSidebar({
  review,
  stale = false,
  activeOrigin,
  targetMode,
  verifiedOrigin,
  busy,
  reviewSeq,
  pendingRouteIds,
  alive,
  startFromBar,
  onBusyChange,
  onCancelPlan,
  onRevisePlan,
  onStarted,
  onInViewChange,
  children,
}: GateSidebarProps) {
  const approvable = review !== null && isApprovable(review);
  const gateStatus = resolveGateStatus(review);
  const verdictTone = gateStatus.tone === 'ok' ? 'ok' : gateStatus.tone === 'bad' ? 'destructive' : 'outline';

  return (
    <aside
      className={cn('flex min-w-0 flex-col gap-4', review !== null && 'min-[1180px]:sticky min-[1180px]:top-20')}
      aria-label={approvable && !stale && review?.plan ? 'Review the plan and Approve & Run' : 'Main limits for a plan'}
    >
      {review !== null ? (
        <VerdictAndApprovePanel
          key={reviewSeq}
          review={review}
          stale={stale}
          approvable={approvable}
          gateStatus={gateStatus}
          verdictTone={verdictTone}
          targetMode={targetMode}
          {...(targetMode === 'own' && verifiedOrigin !== null ? { targetOrigin: verifiedOrigin.origin } : {})}
          busy={busy}
          setBusy={onBusyChange}
          onCancel={onCancelPlan}
          onRevise={onRevisePlan}
          onStarted={onStarted}
          onInView={onInViewChange}
          startFromBar={startFromBar}
          alive={alive}
          pendingRouteIds={pendingRouteIds}
        />
      ) : (
        <>
          <GateRules
            targetOrigin={activeOrigin}
            unverified={targetMode === 'own' && verifiedOrigin === null}
            banner={<DitherBanner src="/landing/img/dither/sanok-span.webp" label="Policy Gate" meta="Fixed code, not AI" />}
          />
          {children}
        </>
      )}
    </aside>
  );
}


function VerdictAndApprovePanel({
  review,
  stale,
  approvable,
  gateStatus,
  verdictTone,
  targetMode,
  targetOrigin,
  busy,
  setBusy,
  onCancel,
  onRevise,
  onStarted,
  onInView,
  startFromBar,
  alive,
  pendingRouteIds,
}: {
  review: PlanResponse;
  stale: boolean;
  approvable: boolean;
  gateStatus: ReturnType<typeof resolveGateStatus>;
  verdictTone: 'ok' | 'destructive' | 'outline';
  targetMode: TargetMode;
  targetOrigin?: string;
  busy: StudioBusy;
  setBusy: (b: StudioBusy) => void;
  onCancel: () => void;
  onRevise: (routeIds: string[]) => void;
  onStarted: (runId: string) => void;
  onInView: (inView: boolean) => void;
  startFromBar: React.RefObject<(() => void) | null>;
  alive: React.RefObject<boolean>;
  pendingRouteIds: string[] | null;
}) {
  const { announce } = useApp();
  const turnstile = useTurnstile();
  const section = useRef<HTMLElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const [error, setError] = useState<ApiError | null>(null);
  const plan = review.plan;
  const planText = review.planText;
  const idle = busy === null;
  const canApprove = approvable && plan !== null && planText !== null;
  const readyToApprove = canApprove && !stale;
  const needsRevise = pendingRouteIds !== null;

  const rejectedCount = review.gate?.status === 'rejected' ? review.gate.violations.length : 0;
  const verdict = readyToApprove
    ? {
        heading: 'Ready for your approval',
        badge: 'Passed',
        variant: verdictTone,
        summary: 'The policy gate checked every rule and this plan passed. Nothing has been sent yet: the load starts when you approve.',
      }
    : canApprove
      ? {
          heading: 'Draft again or keep this plan',
          badge: 'Out of date',
          variant: 'warn' as const,
          summary: 'You changed the description or the site after this plan was drafted. Draft again to update it, or keep the current plan before approving.',
        }
      : {
          heading: 'This plan cannot run yet',
          badge: rejectedCount > 0 ? 'Rejected' : gateStatus.label,
          variant: verdictTone,
          summary:
            rejectedCount > 0
              ? `The plan breaks ${rejectedCount} fixed ${rejectedCount === 1 ? 'rule' : 'rules'}, so it cannot be approved. Change the description and draft again.`
              : gateStatus.summary,
        };

  async function approve() {
    if (!readyToApprove || !idle || needsRevise) return;
    setBusy('approving');
    setError(null);
    announce('Starting the run.');
    let result: Awaited<ReturnType<typeof postApprove>>;
    try {
      const token = await turnstile.token();
      result = await postApprove({
        planText,
        turnstileToken: token,
        targetMode,
        ...(targetOrigin !== undefined ? { targetOrigin } : {}),
        ...(targetMode === 'own' ? { draftId: review.draftId } : {}),
      });
    } catch {
      result = { ok: false, error: VERIFICATION_ERROR };
    } finally {
      turnstile.reset();
    }
    if (!alive.current) return;
    if (result.ok) {
      // Stay busy: no second submission while the page changes.
      onStarted(result.data.runId);
      return;
    }
    setBusy(null);
    setError(result.error);
    announce(result.error.message);
  }

  // The bottom bar starts the same approval here, after bringing this panel into view, so a
  // verification challenge, the busy line and any error are on screen.
  useEffect(() => {
    if (!readyToApprove) {
      startFromBar.current = null;
      return;
    }
    startFromBar.current = () => {
      section.current?.scrollIntoView({ block: 'center', behavior: reducedMotion() ? 'auto' : 'smooth' });
      heading.current?.focus({ preventScroll: true });
      void approve();
    };
    return () => {
      startFromBar.current = null;
    };
  });

  // The bottom bar only shows while this panel is off screen.
  useEffect(() => {
    const el = section.current;
    if (!el || !readyToApprove || typeof IntersectionObserver === 'undefined') return;
    const io = new IntersectionObserver(([entry]) => onInView(entry?.isIntersecting ?? true), { threshold: 0.25 });
    io.observe(el);
    return () => {
      io.disconnect();
      onInView(true);
    };
  }, [readyToApprove, onInView]);

  return (
    <TelemetryPanel
      ref={section}
      ticks={gateStatus.tone === 'bad' ? 'bad' : 'bar'}
      tone={gateStatus.tone === 'bad' ? 'bad' : 'default'}
      aria-labelledby="sidebar-gate-verdict"
      className="gap-4"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2
          id="sidebar-gate-verdict"
          ref={heading}
          tabIndex={-1}
          className="m-0 font-display text-[1.125rem] font-semibold tracking-[-0.025em] text-foreground"
        >
          {verdict.heading}
        </h2>
        <Badge variant={verdict.variant} className={TAG_CLASS}>
          {verdict.badge}
        </Badge>
      </div>

      <p className="m-0 text-sm text-muted-foreground">{verdict.summary}</p>

      {canApprove ? <WhatWillRun plan={plan} /> : null}

      {canApprove ? (
        <>
          {readyToApprove ? <TurnstileBox boxRef={turnstile.box} /> : null}

          <div className="flex flex-col gap-2">
            {readyToApprove ? (
              needsRevise ? (
                <Button
                  type="button"
                  variant="ink"
                  disabled={!idle}
                  onClick={() => onRevise(pendingRouteIds)}
                  className="w-full"
                >
                  {busy === 'planning' ? 'Revising plan…' : 'Revise the plan'}
                </Button>
              ) : (
                <Button
                  type="button"
                  variant="default"
                  disabled={!idle}
                  onClick={() => void approve()}
                  className="w-full"
                >
                  Approve &amp; Run
                </Button>
              )
            ) : null}

            <ConfirmButton
              label="Cancel"
              confirmLabel="Discard plan"
              cancelLabel="Keep"
              className={cn(buttonVariants({ variant: 'outline', size: 'sm' }), 'h-[34px] w-full border-[var(--ap-line-strong)] bg-surface text-[0.8125rem] text-foreground hover:bg-secondary')}
              confirmClassName={cn(buttonVariants({ variant: 'destructive', size: 'sm' }), 'h-[34px] flex-1 text-[0.8125rem]')}
              cancelClassName={cn(buttonVariants({ variant: 'outline', size: 'sm' }), 'h-[34px] flex-1 border-[var(--ap-line-strong)] bg-surface text-[0.8125rem]')}
              groupClassName="flex w-full gap-2"
              disabled={!idle}
              onConfirm={onCancel}
            />

            {busy === 'approving' ? <Busy>Starting the run…</Busy> : null}
            {busy === 'planning' ? <Busy>Revising the plan…</Busy> : null}
          </div>

          <AlertRegion error={error} />
        </>
      ) : null}

      <div className={cn(!canApprove && 'border-t border-border pt-3.5')}>
        <h3 className="m-0 font-sans text-xs font-medium tracking-normal text-muted-foreground">Main limits for a plan</h3>
        <ul className="m-0 mt-3 flex list-none flex-col gap-2 p-0 font-mono text-xs">
          <li className="flex flex-wrap items-center justify-between gap-2 border-b border-border pb-2">
            <span className="font-sans text-muted-foreground">Stages</span>
            <span className="rounded-sm border border-[var(--ap-line-strong)] bg-background px-2 py-0.5 text-foreground">
              1 to 6, each with more users
            </span>
          </li>
          <li className="flex flex-wrap items-center justify-between gap-2 border-b border-border pb-2">
            <span className="font-sans text-muted-foreground">Users per stage</span>
            <span className="rounded-sm border border-[var(--ap-line-strong)] bg-background px-2 py-0.5 text-foreground tabular-nums">
              1 to 500
            </span>
          </li>
          <li className="flex flex-wrap items-center justify-between gap-2">
            <span className="font-sans text-muted-foreground">Stage length</span>
            <span className="rounded-sm border border-[var(--ap-line-strong)] bg-background px-2 py-0.5 text-foreground tabular-nums">
              30 to 180 s, max 600 s in total
            </span>
          </li>
        </ul>
      </div>
    </TelemetryPanel>
  );
}

/** The facts to check before approving, beside the button, so nobody approves from memory. */
function WhatWillRun({ plan }: { plan: TestPlan }) {
  const { maxVus, totalSec } = planSize(plan);
  const rows: readonly [string, string][] = [
    ['Site', plan.target.replace(/^https?:\/\//, '')],
    ['Most users at once', `${fmt(maxVus)}`],
    ['Load time', `${formatDuration(totalSec * 1000)} in ${plan.stages.length} ${plan.stages.length === 1 ? 'stage' : 'stages'}`],
    ['Stops early if', `slower than ${fmt(plan.stopThresholds.p95Ms)} ms or over ${plan.stopThresholds.errorRatePct}% errors`],
  ];
  return (
    <dl className="m-0 grid gap-2 border-y border-border py-3.5 text-xs">
      {rows.map(([term, value]) => (
        <div key={term} className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-0.5">
          <dt className="text-muted-foreground">{term}</dt>
          <dd className="m-0 min-w-0 text-right font-mono break-words text-foreground tabular-nums">{value}</dd>
        </div>
      ))}
    </dl>
  );
}

/** Narrow screens (< 1180px): the approve action stays in reach while the plan scrolls by. */
export function ApproveBar({
  plan,
  hidden,
  disabled,
  needsRevise,
  onApprove,
  onRevise,
}: {
  plan: TestPlan;
  hidden: boolean;
  disabled: boolean;
  needsRevise: boolean;
  onApprove: () => void;
  onRevise: () => void;
}) {
  if (hidden) return null;
  const { maxVus, totalSec } = planSize(plan);

  return (
    <div
      className="fixed inset-x-0 bottom-0 z-20 flex flex-wrap items-center justify-between gap-3 border-t border-primary-foreground/20 bg-primary px-4 py-3 text-primary-foreground min-[861px]:left-[var(--rail)] min-[861px]:px-10 min-[1180px]:hidden"
      role="region"
      aria-label={needsRevise ? 'Revise the plan' : 'Approve & Run'}
    >
      <p className="m-0 text-sm text-primary-foreground">
        Up to <span className="font-mono tabular-nums">{fmt(maxVus)}</span> users for{' '}
        <span className="font-mono tabular-nums">{formatDuration(totalSec * 1000)}</span>
      </p>
      <Button
        type="button"
        variant="ink"
        disabled={disabled}
        onClick={needsRevise ? onRevise : onApprove}
        className="flex-1 sm:flex-none"
      >
        {needsRevise ? 'Revise the plan' : 'Approve & Run'}
      </Button>
    </div>
  );
}
