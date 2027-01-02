import { useEffect, useRef, useState } from 'react';
import { CheckIcon, CopyIcon, LinkIcon } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import { useApp } from '../context.tsx';

const SHOWN_MS = 1500;

/** Copies text and says so, on the button and in the live region. Icon-only unless `label` is given. */
export function CopyButton({
  text,
  what,
  label,
  className,
}: {
  text: string | (() => string);
  /** What gets copied, for the accessible name: "Copy run ID". */
  what: string;
  label?: string;
  className?: string | undefined;
}) {
  const { announce } = useApp();
  const [copied, setCopied] = useState(false);
  const timer = useRef<number | undefined>(undefined);
  useEffect(() => () => window.clearTimeout(timer.current), []);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(typeof text === 'function' ? text() : text);
    } catch {
      announce(`Could not copy the ${what}.`);
      return;
    }
    setCopied(true);
    announce(`Copied the ${what}.`);
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => setCopied(false), SHOWN_MS);
  };

  const Icon = copied ? CheckIcon : label === undefined ? CopyIcon : LinkIcon;
  return (
    <Button
      type="button"
      variant="outline"
      size={label === undefined ? 'icon-xs' : 'default'}
      className={cn('shrink-0 border-bar-hover bg-background', className)}
      onClick={() => void copy()}
      title={label === undefined ? `Copy ${what}` : undefined}
      aria-label={label === undefined ? `Copy ${what}` : undefined}
    >
      <Icon data-icon={label === undefined ? undefined : 'inline-start'} aria-hidden="true" />
      {label === undefined ? null : (
        // Both words share one cell, so the button keeps the wider width and its neighbour does not move.
        <span className="inline-grid">
          <span className="invisible col-start-1 row-start-1" aria-hidden="true">
            {label}
          </span>
          <span className="col-start-1 row-start-1">{copied ? 'Copied' : label}</span>
        </span>
      )}
    </Button>
  );
}
