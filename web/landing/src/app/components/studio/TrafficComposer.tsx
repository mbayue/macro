import { type RefObject, useState } from 'react';
import { ArrowRightIcon, SparklesIcon } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import { useHybridPrompt } from '../../hooks/useHybridPrompt.ts';
import type { ApiError } from '../../lib/api.ts';
import { buildScenarioPrompt } from '../../lib/hybrid-ai.ts';
import { HybridStatusBadge } from '../HybridBadge.tsx';
import { useOptionalShell } from '../shell/ShellContext.tsx';
import { ScenarioAssistant } from '../ScenarioAssistant.tsx';
import { AlertRegion, Busy } from '../ui.tsx';
import { type StudioBusy, trafficSubmitProblem } from './studio-view.ts';
import { TelemetryPanel } from './TelemetryFrame.tsx';
import { fmtGrouped as fmt } from '../../lib/format.ts';

export interface TrafficComposerProps {
  text: string;
  min: number;
  max: number;
  count: number;
  inRange: boolean;
  problem: string;
  busy: StudioBusy;
  hasReview: boolean;
  editing: boolean;
  showRetry: boolean;
  ownNeedsVerify: boolean;
  examples: readonly { label: string; text: string }[];
  assistantRoutes: readonly string[];
  planError: ApiError | null;
  textareaRef: RefObject<HTMLTextAreaElement | null>;
  onTextChange: (next: string) => void;
  onBlurSync: () => void;
  onSubmitDraft: () => void;
  onKeepPlan: () => void;
  onRetry: () => void;
  onApplyAssistant: (nextDraft: string) => void;
}

/** Traffic Description composer: example chips, the text, a character count, Scenario Assistant and the draft button. */
export function TrafficComposer({
  text,
  min,
  max,
  count,
  inRange,
  problem,
  busy,
  hasReview,
  editing,
  showRetry,
  ownNeedsVerify,
  examples,
  assistantRoutes,
  planError,
  textareaRef,
  onTextChange,
  onBlurSync,
  onSubmitDraft,
  onKeepPlan,
  onRetry,
  onApplyAssistant,
}: TrafficComposerProps) {
  const idle = busy === null;
  const apple = useOptionalShell()?.meta.shortcutHint.startsWith('⌘') ?? false;
  const submitKeys = apple ? '⌘ Enter' : 'Ctrl+Enter';
  // Set when the user submits text that cannot be drafted; the error then shows even for an empty box.
  const [attempted, setAttempted] = useState(false);
  const assistant = useHybridPrompt();
  const shownProblem = problem !== '' ? problem : attempted ? trafficSubmitProblem(text, min, max) : '';
  const invalid = shownProblem !== '';

  function refineDirectly() {
    if (!idle || assistant.busy || !assistant.canRun) return;
    void assistant.run(
      buildScenarioPrompt({
        draft: text,
        instruction: assistant.remoteConfig.scenarioAssistantInstruction,
        routes: assistantRoutes,
      }),
      'Refining traffic description with Hybrid AI.',
      'Suggestion ready',
    );
  }

  function submit() {
    if (!idle) return;
    if (!inRange) {
      setAttempted(true);
      textareaRef.current?.focus();
      return;
    }
    setAttempted(false);
    onSubmitDraft();
  }

  return (
    <TelemetryPanel ticks="bar" aria-labelledby="traffic-event-label">
      <form
        className="flex flex-col gap-3.5"
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          submit();
        }}
      >
        <div className="flex flex-col gap-1.5">
          <div>
            <label id="traffic-event-label" htmlFor="traffic-event" className="font-display text-[1.125rem] font-semibold tracking-[-0.025em] text-foreground">
              Traffic Description
            </label>
          </div>
          <p id="traffic-event-hint" className="text-sm text-muted-foreground">
            Say who is coming, how many, and what they do. The AI drafts the stages from it. Nothing reaches the site until you
            approve the plan.
          </p>
        </div>

        {ownNeedsVerify ? (
          <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2.5 rounded-md border border-warn px-4 py-3">
            <p className="m-0 max-w-[46ch] text-sm text-foreground">
              Your site is not verified yet. You can write the description now, but drafting a plan needs a verified site.
            </p>
            <Button render={<a href="#/domains" />} nativeButton={false}>
              Verify your site
              <ArrowRightIcon data-icon="inline-end" />
            </Button>
          </div>
        ) : null}

        {examples.length > 0 ? (
          <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Example traffic descriptions">
            <span className="mr-0.5 text-xs text-muted-foreground max-[860px]:w-full" aria-hidden="true">
              Start from an example
            </span>
            {examples.map((ex) => {
              const active = text.trim() === ex.text.trim();
              return (
                <Button
                  key={ex.label}
                  type="button"
                  variant="ghost"
                  size="sm"
                  disabled={!idle}
                  aria-pressed={active}
                  className={cn(
                    'min-h-8 rounded-sm border px-3 text-[0.8125rem] font-medium transition-colors max-[860px]:min-h-10',
                    active
                      ? 'border-foreground bg-foreground text-background hover:bg-foreground hover:text-background'
                      : 'border-bar bg-background text-foreground hover:border-bar-hover hover:bg-secondary',
                  )}
                  onClick={() => {
                    setAttempted(false);
                    onTextChange(ex.text);
                    textareaRef.current?.focus();
                  }}
                >
                  {ex.label}
                </Button>
              );
            })}
          </div>
        ) : null}

        <textarea
          id="traffic-event"
          ref={textareaRef}
          rows={5}
          autoComplete="off"
          value={text}
          readOnly={!idle}
          aria-labelledby="traffic-event-label"
          aria-describedby="traffic-event-hint traffic-event-count traffic-event-problem"
          aria-invalid={invalid}
          placeholder="Example: a banner goes live at noon and 300 people open the shop within ten minutes. Most browse a few products, about 5% order."
          className={cn(
            'min-h-32 w-full resize-y rounded-md border bg-background px-3.5 py-3 text-[0.9375rem] leading-relaxed text-foreground placeholder:text-muted-foreground focus-visible:border-ring focus-visible:outline-[2px] focus-visible:outline-offset-[1px] focus-visible:outline-ring read-only:opacity-70',
            invalid ? 'border-bad' : 'border-bar',
          )}
          onChange={(e) => {
            setAttempted(false);
            onTextChange(e.target.value);
          }}
          onBlur={onBlurSync}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) {
              e.preventDefault();
              submit();
            }
          }}
        />

        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <span
              id="traffic-event-count"
              className={cn('font-mono tabular-nums', invalid ? 'font-medium text-bad' : 'text-muted-foreground')}
            >
              {fmt(count)} / {fmt(max)}
              <span className="sr-only"> characters</span>
              {idle && count === 0 && !attempted ? <span className="font-sans">, at least {min} to draft</span> : null}
            </span>
            <span id="traffic-event-problem" className="font-medium text-bad" role="status">
              {shownProblem}
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2 max-sm:w-full max-sm:*:flex-1">
            {hasReview && editing ? (
              <Button type="button" variant="outline" size="sm" className="h-10 rounded-md border-[var(--ap-line-strong)] bg-surface px-3.5 text-[0.8125rem]" disabled={!idle} onClick={onKeepPlan}>
                Keep the current plan
              </Button>
            ) : null}
            {showRetry ? (
              <Button type="button" variant="secondary" disabled={!idle} onClick={onRetry}>
                Retry planning
              </Button>
            ) : null}
            {assistant.available ? (
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={!idle || assistant.busy || !assistant.canRun}
                aria-busy={assistant.busy || undefined}
                className="h-10 rounded-md border-[var(--ap-line-strong)] bg-surface px-3.5 text-[0.8125rem] font-medium text-foreground hover:bg-secondary"
                onClick={refineDirectly}
                title={
                  count === 0
                    ? 'The Scenario Assistant (AI) writes a starting description for you to edit'
                    : 'The Scenario Assistant (AI) suggests a clearer version for you to accept or dismiss'
                }
              >
                <SparklesIcon data-icon="inline-start" />
                {assistant.busy ? 'Refining…' : count === 0 ? 'Write one for me' : 'Refine my text'}
              </Button>
            ) : null}
            {/* Green goes to the next step: verifying the site first, or Approve & Run once a plan waits. */}
            <Button
              type="submit"
              disabled={!idle}
              variant={hasReview || ownNeedsVerify ? 'secondary' : 'default'}
              title={submitKeys}
              aria-keyshortcuts={apple ? 'Meta+Enter' : 'Control+Enter'}
            >
              {hasReview ? 'Draft again' : 'Draft a plan'}
              <kbd className="font-mono text-[11px] font-normal opacity-80 pointer-coarse:hidden max-[860px]:hidden" aria-hidden="true">
                {submitKeys}
              </kbd>
            </Button>
          </div>
        </div>

        {busy === 'planning' ? (
          <Busy>Drafting a plan. This can take up to a minute.</Busy>
        ) : null}

        {assistant.available && busy === null ? (
          <p className="m-0 flex flex-wrap items-center gap-2 border-t border-border pt-3 text-xs text-muted-foreground">
            <span>{count === 0 ? 'Write one for me' : 'Refine my text'} uses</span>
            <HybridStatusBadge
              reply={assistant.reply}
              availability={assistant.availability}
              cloudModel={assistant.remoteConfig.cloudModel}
            />
          </p>
        ) : null}

        {assistant.available ? (
          <ScenarioAssistant
            disabled={!idle}
            prompt={assistant}
            onApply={onApplyAssistant}
          />
        ) : null}

        <AlertRegion error={planError} />
      </form>
    </TelemetryPanel>
  );
}
