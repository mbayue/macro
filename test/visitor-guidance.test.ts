import { describe, expect, test } from 'bun:test';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import type { ConfigResponse, MeResponse } from '../src/api-types.ts';
import type { CapacityReport } from '../src/report/build.ts';
import { ReportNext } from '../web/landing/src/app/components/run/ReportNext.tsx';
import { AppContext } from '../web/landing/src/app/context.tsx';
import { feedbackHref, ownSiteStep, queueWaitText } from '../web/landing/src/app/lib/visitor-guidance.ts';

const webOrigin = 'https://yue.macro.my.id';
const site = { origin: 'https://shop.example.org', host: 'shop.example.org' };

function account(part: Partial<MeResponse> = {}): MeResponse {
  return {
    user: { id: 'u1', email: 'a@example.com', githubLogin: null },
    verifiedOrigin: null,
    pendingVerification: null,
    ...part,
  };
}

describe('ownSiteStep', () => {
  const step = (me: MeResponse | null, target = webOrigin) => ownSiteStep({ target, webOrigin, me });

  test('sends each visitor to the next thing they still need to do', () => {
    expect(step(null)?.href).toBe('#/sign-in');
    expect(step(account())?.href).toBe('#/domains');

    const pending = step(account({ pendingVerification: site }));
    expect(pending?.href).toBe('#/domains');
    expect(pending?.text).toContain(site.host);

    const verified = step(account({ verifiedOrigin: site, pendingVerification: site }));
    expect(verified?.href).toBe('#/');
    expect(verified?.text).toContain(site.host);
  });

  test('treats any URL on the demo origin as the Demo Target', () => {
    for (const target of [`${webOrigin}/`, `${webOrigin}/store`, 'https://YUE.macro.my.id:443']) {
      expect(step(null, target)?.href).toBe('#/sign-in');
    }
    expect(step(null, 'not a url')).toBeNull();
  });

  test('is absent when the report already covers an Own Site', () => {
    expect(step(account({ verifiedOrigin: site }), site.origin)).toBeNull();
  });
});

test('feedbackHref encodes the subject and includes the run ID only when given', () => {
  expect(feedbackHref()).toBe('mailto:hello@macro.my.id?subject=Macro%20feedback');
  expect(feedbackHref('a&b')).toBe('mailto:hello@macro.my.id?subject=Macro%20feedback%20(run%20a%26b)');
});

test('queueWaitText counts the active run and every queued run ahead', () => {
  expect(queueWaitText(1)).toContain('about 7 minutes behind typical runs, or up to about 11 minutes');
  expect(queueWaitText(4)).toContain('about 28 minutes behind typical runs, or up to about 44 minutes');
});

describe('ReportNext', () => {
  const render = (target: string, me: MeResponse | null): string =>
    renderToStaticMarkup(
      createElement(
        AppContext.Provider,
        {
          value: {
            config: { webOrigin } as ConfigResponse,
            me,
            refreshMe: async () => {},
            navigate: () => {},
            announce: () => {},
          },
        },
        createElement(ReportNext, { report: { target, runId: 'run_1' } as CapacityReport }),
      ),
    );

  test('a Demo Target report offers the own-site step and feedback', () => {
    const html = render(webOrigin, null);
    expect(html).toContain('Now test your own site');
    expect(html).toContain('href="#/sign-in"');
    expect(html).toContain('Send feedback');
    expect(html).not.toMatch(/\sstyle=/i);
  });

  test('an Own Site report offers feedback only', () => {
    const html = render(site.origin, account({ verifiedOrigin: site }));
    expect(html).not.toContain('Now test your own site');
    expect(html).toContain('Send feedback');
  });
});
