import { AlertCircleIcon, MoonIcon, SearchIcon, SunIcon, UserIcon } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import { cn } from '@/lib/utils';
import type { QuotaResponse } from '../../../../../../src/api-types.ts';
import { useShell } from './ShellContext.tsx';
import { formatQuotaReadout, formatRouteBreadcrumb, parentCrumb, showsNextTarget } from './shell-view.ts';

const CONTROL_CLASS =
  'h-[34px] rounded-md border-[var(--ap-line-strong)] bg-surface font-sans text-[0.8125rem] font-medium text-foreground hover:bg-secondary';

function quotaTone(remaining: number): string {
  return remaining === 0 ? 'text-bad' : remaining <= 2 ? 'text-warn' : 'text-foreground';
}

/** What is left of the allowance, short enough to never push the screen name out; the full wording is in the tooltip. */
function QuotaReadout({ quota }: { quota: QuotaResponse }) {
  const full = formatQuotaReadout(quota)!;
  const words = `Plans left ${full.planning} this hour, runs left ${full.dailyRuns} today (UTC)${full.scopeLabel === null ? '' : `, counted ${full.scopeLabel}`}`;
  return (
    <p className="m-0 hidden px-1 font-mono text-xs whitespace-nowrap text-muted-foreground tabular-nums min-[1100px]:block" title={words}>
      <span className="sr-only">{words}</span>
      <span aria-hidden="true">
        <span className={quotaTone(quota.planning.remaining)}>{quota.planning.remaining}</span> plans,{' '}
        <span className={quotaTone(quota.dailyRuns.remaining)}>{quota.dailyRuns.remaining}</span> runs left
      </span>
    </p>
  );
}

/**
 * Sticky workspace bar beside the desktop rail: where you are, the target the next test will use, what is
 * left of the quota, Quick Jump, theme and account. The screen name never gives up its width, so below
 * 1100 px the quota steps out and the account name gets less room. Phones do not
 * show it: the header above, the menu and each screen already hold the same facts.
 */
export function TopContextBar() {
  const { state, actions, meta } = useShell();
  const title = formatRouteBreadcrumb(state.route).split(' / ').pop()!;
  const parent = parentCrumb(state.route);
  const pendingHost = state.route.view === 'domains' ? null : state.target.pendingHost;

  return (
    <section
      data-slot="shell-context-bar"
      aria-label="Workspace status"
      className="shell-glass-bar hidden min-h-[var(--topbar)] items-center justify-between gap-4 border-b border-border px-10 py-2.5 min-[861px]:sticky min-[861px]:top-0 min-[861px]:z-20 min-[861px]:flex print:hidden"
    >
      <div className="flex min-w-0 items-center gap-3">
        <p className="m-0 flex shrink-0 items-center gap-2 font-mono text-[0.9375rem] whitespace-nowrap">
          {parent !== null ? (
            <>
              <a
                href={parent.href}
                className="rounded-sm py-1 text-muted-foreground no-underline hover:text-foreground hover:underline focus-visible:outline-[3px] focus-visible:outline-offset-[2px] focus-visible:outline-ring"
              >
                {parent.label}
              </a>
              <span className="text-muted-foreground" aria-hidden="true">
                /
              </span>
            </>
          ) : null}
          <span className="text-foreground">{title}</span>
        </p>

        {showsNextTarget(state.route) ? (
          <div className={cn('hidden min-w-0 items-center gap-2', pendingHost === null ? 'min-[1100px]:flex' : 'min-[1440px]:flex')}>
            <span
              className="min-w-0 truncate rounded-sm border border-[var(--ap-line-strong)] bg-surface px-2 py-[3px] font-mono text-xs leading-[1.2] text-foreground"
              title={`The next test runs against ${state.target.host ?? 'the demo shop'}`}
              translate="no"
            >
              {state.target.host ?? 'Demo shop'}
            </span>
            <Badge variant={state.target.kind === 'verified' ? 'ok' : 'outline'} className="shrink-0 px-2 py-[3px] font-mono text-xs leading-[1.2]">
              {state.target.badgeLabel}
            </Badge>
          </div>
        ) : null}

        {pendingHost !== null ? (
          <a
            href="#/domains"
            title={`Finish verifying ${pendingHost}`}
            className="inline-flex min-w-0 items-center gap-1.5 rounded-sm px-1 py-1 text-xs font-medium text-warn underline underline-offset-4 hover:opacity-85 focus-visible:outline-[3px] focus-visible:outline-offset-[2px] focus-visible:outline-ring"
          >
            <AlertCircleIcon className="size-3.5 shrink-0" aria-hidden="true" />
            <span className="truncate">
              Finish verifying<span className="hidden font-mono min-[1280px]:inline"> {pendingHost}</span>
            </span>
          </a>
        ) : null}
      </div>

      <div className="flex shrink-0 items-center gap-2.5">
        {state.quota !== null ? (
          <QuotaReadout quota={state.quota} />
        ) : state.quotaLoading ? (
          <span className="hidden px-1 font-mono text-xs text-muted-foreground min-[1100px]:inline">Loading limits…</span>
        ) : null}

        <Button type="button" variant="outline" size="sm" onClick={actions.openQuickJump} className={CONTROL_CLASS}>
          <SearchIcon data-icon="inline-start" aria-hidden="true" />
          <span className="sr-only min-[1180px]:not-sr-only">Quick Jump </span>
          <kbd className="font-mono text-xs font-normal text-muted-foreground">{meta.shortcutHint}</kbd>
        </Button>

        <Tooltip>
          <TooltipTrigger
            render={
              <Button
                type="button"
                variant="outline"
                size="icon-sm"
                onClick={actions.toggleTheme}
                aria-label={state.theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'}
                aria-pressed={state.theme === 'dark'}
                className={cn(CONTROL_CLASS, 'w-[34px]')}
              />
            }
          >
            {state.theme === 'dark' ? <SunIcon aria-hidden="true" /> : <MoonIcon aria-hidden="true" />}
          </TooltipTrigger>
          <TooltipContent side="bottom">
            {state.theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'}
          </TooltipContent>
        </Tooltip>

        <Button
          render={<a href={state.me !== null ? '#/account' : '#/sign-in'} />}
          nativeButton={false}
          variant="outline"
          size="sm"
          className={cn(CONTROL_CLASS, 'max-w-[120px] min-[1100px]:max-w-[200px]')}
          title={state.identityLabel ?? undefined}
        >
          <UserIcon data-icon="inline-start" aria-hidden="true" />
          <span className="truncate">{state.identityLabel ?? 'Sign in'}</span>
        </Button>
      </div>
    </section>
  );
}
