/** Pure copy and link helpers that guide a visitor onward: own-site next step, feedback, and queue wait. */
import type { MeResponse } from '../../../../../src/api-types.ts';

const FEEDBACK_EMAIL = 'hello@macro.my.id';

/** A typical 4-stage run takes about 4.5 minutes (README), rounded up. */
const TYPICAL_RUN_MIN = 5;

/** Mail link for feedback. A run ID is added only to the subject, which the sender sees before sending. */
export function feedbackHref(runId?: string): string {
  const subject = runId === undefined ? 'Macro feedback' : `Macro feedback (run ${runId})`;
  return `mailto:${FEEDBACK_EMAIL}?subject=${encodeURIComponent(subject)}`;
}

export interface OwnSiteStep {
  title: string;
  text: string;
  action: string;
  href: string;
}

/** The step after a Demo Target report, or null when the report already covers an Own Site. */
export function ownSiteStep(input: { target: string; webOrigin: string; me: MeResponse | null }): OwnSiteStep | null {
  const { target, webOrigin, me } = input;
  if (target.replace(/\/$/, '') !== webOrigin.replace(/\/$/, '')) return null;
  if (me !== null && me.verifiedOrigin !== null) {
    return {
      title: 'Now test your own site',
      text: `${me.verifiedOrigin.host} is verified. Choose Own Site in Test Studio and describe the traffic you expect.`,
      action: 'Open Test Studio',
      href: '#/',
    };
  }
  const pendingHost = me?.pendingVerification?.host ?? null;
  if (pendingHost !== null) {
    return {
      title: 'Now test your own site',
      text: `Finish verifying ${pendingHost} to run a private test against it.`,
      action: 'Continue verification',
      href: '#/domains',
    };
  }
  return {
    title: 'Now test your own site',
    text:
      me === null
        ? 'This report covers the demo shop. Sign in and verify one HTTPS site you own to get a private report for it.'
        : 'This report covers the demo shop. Verify one HTTPS site you own to get a private report for it.',
    action: me === null ? 'Sign in to verify your site' : 'Verify your site',
    href: me === null ? '#/sign-in' : '#/domains',
  };
}

/** Rough wait for a queued run: every run ahead, including the active one, at a typical length. */
export function queueWaitText(position: number): string {
  return `A typical run takes about ${TYPICAL_RUN_MIN} minutes, so expect to wait up to about ${position * TYPICAL_RUN_MIN} minutes, or more if longer plans are ahead. You can leave this page and find the run in the Runs Table.`;
}
