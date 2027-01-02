/**
 * What the policy gate allows, stated from the fixed rules in src/plan/policy.ts, plus the
 * routes a plan may use (from /api/config). Shown beside the Test Studio form so people write
 * descriptions that can pass.
 */
import type { ReactNode } from 'react';
import { Separator } from '@/components/ui/separator';
import { cn } from '@/lib/utils';
import { useApp } from '../context.tsx';
import { routeName } from '../lib/route-names.ts';
import { TelemetryPanel } from './studio/TelemetryFrame.tsx';

const TITLE = 'Main limits for a plan';
const NOTE = 'The policy gate is fixed code that checks every plan before you can approve it. The AI cannot change its rules.';

function Rules({ targetOrigin, unverified }: { targetOrigin?: string | null | undefined; unverified: boolean }) {
  const { config } = useApp();
  const target = unverified ? 'your site, once verified' : (targetOrigin ?? config.webOrigin);
  const isOwn = target !== config.webOrigin;

  const bounds: readonly { label: string; value: string; mono: boolean; breakAll?: boolean }[] = [
    { label: 'Site', value: target, mono: true, breakAll: true },
    { label: 'Stages', value: '1 to 6, each with more users than the one before', mono: false },
    { label: 'Users per stage', value: '1 to 500', mono: true },
    { label: 'Stage length', value: '30 to 180\u00A0s, at most 600\u00A0s in total', mono: true },
  ];

  return (
    <div className="flex flex-col gap-3.5">
      <ul className="m-0 flex list-none flex-col gap-2 p-0 font-mono text-xs">
        {bounds.map((row) => (
          <li
            key={row.label}
            className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 border-b border-border pb-2 last:border-b-0 last:pb-0"
          >
            <span className="text-muted-foreground">{row.label}</span>
            <span
              className={cn(
                'rounded-sm border border-[var(--ap-line-strong)] bg-background/70 px-2 py-0.5 text-foreground',
                row.mono && 'tabular-nums',
                row.breakAll && 'break-all',
              )}
            >
              {row.value}
            </span>
          </li>
        ))}
      </ul>

      <Separator />

      <div className="flex flex-col gap-2">
        <h3 className="m-0 font-sans text-[0.8125rem] font-medium text-muted-foreground">
          Routes a plan can use
        </h3>
        {isOwn ? (
          <p className="text-[0.8125rem] text-muted-foreground">
            {unverified ? (
              'Found on your site when you draft a plan.'
            ) : (
              <>
                Found on <span className="font-mono break-all text-foreground">{target}</span> when you draft a plan.
              </>
            )}
          </p>
        ) : (
          <ul className="m-0 grid list-none divide-y divide-border p-0 text-[0.8125rem]">
            {config.catalog.map((r) => (
              <li key={r.id} className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1 py-2 first:pt-0 last:pb-0">
                <span className="text-foreground">{routeName(r.id)}</span>
                <span className="font-mono text-xs text-muted-foreground tabular-nums">
                  <span className="text-foreground">{r.method}</span> {r.path}
                </span>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}

export function GateRules({
  targetOrigin,
  unverified = false,
  banner,
}: {
  targetOrigin?: string | null | undefined;
  /** Own Site is chosen but not verified, so there is no target or route list to show yet. */
  unverified?: boolean;
  banner?: ReactNode | undefined;
}) {
  return (
    <TelemetryPanel ticks="bar" aria-labelledby="gate-rules-heading">
      {banner}
      <div className="flex flex-col gap-1.5">
        <h2 id="gate-rules-heading" className="m-0 font-display text-[1.125rem] font-semibold tracking-[-0.025em] text-foreground">
          {TITLE}
        </h2>
        <p className="text-sm text-muted-foreground">{NOTE}</p>
      </div>
      <Rules targetOrigin={targetOrigin} unverified={unverified} />
    </TelemetryPanel>
  );
}
