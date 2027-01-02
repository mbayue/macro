/**
 * Layout and accessibility check of the built site, offline.
 *
 *   bun run build:web && bun run test:ui
 *
 * Serves web/dist with fixture API responses (requests to other hosts are blocked, nothing is started), opens every
 * screen in headless Chrome at 1440 and 390 px in both themes and at 870 px (just above the phone layout), and fails when:
 *   - the expected screen did not load,
 *   - axe-core reports a violation (WCAG A/AA and best practices),
 *   - content is cut off at the side of the screen or the page scrolls sideways,
 *   - the two halves of the Top Context Bar overlap,
 *   - the console logs an error.
 *
 * Fixtures live in scripts/ui/: snapshots, reports and comparisons are built with the app's
 * own report and compare code. Set CHROME_PATH if Chrome or Chromium is not on the default list.
 */
import { existsSync, readFileSync } from 'node:fs';
import { join, normalize } from 'node:path';
import { launchCdp } from './lib/cdp.ts';
import { CONFIG } from './ui/config.ts';
import * as f from './ui/fixtures.ts';

const ROOT = join(import.meta.dir, '..');
const DIST = join(ROOT, 'web', 'dist');
if (!existsSync(join(DIST, 'index.html'))) {
  console.error('Run `bun run build:web` first.');
  process.exit(2);
}
const axeSrc = readFileSync(join(ROOT, 'node_modules', 'axe-core', 'axe.min.js'), 'utf8');
const CSP =
  "default-src 'self'; script-src 'self' https://challenges.cloudflare.com; style-src 'self'; img-src 'self' data:; font-src 'self'; connect-src 'self' https://challenges.cloudflare.com https://*.googleapis.com; frame-src https://challenges.cloudflare.com; object-src 'none'; base-uri 'none'";

const G = (id: string) => `GET /api/runs/${id}`;
const PR = `GET /api/plans/${f.HASH}/runs`;
const now = Date.now();
const broke = f.snapshot(f.IDS.broke, { status: 'halted', count: 5, reason: 'Stage 5 failed the Stop_Thresholds.' });
const later = f.snapshot(f.IDS.later, {
  status: 'completed',
  count: 5,
  reads: [[28, 0], [81, 0], [240, 0], [610, 0.1], [1140, 0.4]],
  started: broke.run.startedAt + 86_400_000,
});
const live = f.snapshot(f.IDS.live, { status: 'running', count: 4, running: true, now });
const failed = f.snapshot(f.IDS.failed, { status: 'failed', count: 1, reads: [[31, 0]], reason: 'The sandbox could not start.' });
const planRuns = {
  planHash: f.HASH,
  runs: [later, broke].map((s) => ({
    runId: s.run.id,
    kind: 'run',
    startedAt: s.run.startedAt,
    status: s.run.status,
    safeCapacity: s.report?.headline.safeCapacity ?? null,
    breakingPoint: s.report?.headline.breakingPoint ?? null,
  })),
};
const review = (r: unknown) => ({
  'macro.draftReview.v1': JSON.stringify({ ownerUserId: null, review: r, lastSubmitted: f.TEXT, editing: false, targetMode: 'demo' }),
});
const signed = (m: unknown, extra: Record<string, unknown> = {}) => ({
  'GET /api/me': m,
  'GET /api/account/runs': f.accountRuns,
  'GET /api/draft': { __status: 404, body: { error: { code: 'not_found', message: 'No draft.' } } },
  'POST /api/auth/claim': { claimed: 0 },
  ...extra,
});

/** What the server answers unless a scene overrides it. Signed out, with the demo fixtures. */
const base: Record<string, unknown> = {
  'GET /api/config': CONFIG,
  'GET /api/me': { __status: 401, body: { error: { code: 'unauthenticated', message: 'Sign in to continue.' } } },
  'GET /api/quota': { scope: 'ip', planning: { used: 0, limit: 10, remaining: 10 }, dailyRuns: { used: 0, limit: 10, remaining: 10 } },
  'GET /api/trends/demo': { available: false, windowDays: 30, routes: [] },
  'GET /api/draft': { __status: 404, body: { error: { code: 'not_found', message: 'No draft.' } } },
  [G(f.IDS.broke)]: broke,
  [G(f.IDS.later)]: later,
  [G(f.IDS.live)]: live,
  [G(f.IDS.failed)]: failed,
  [G(f.IDS.probe)]: f.probe(f.IDS.probe, 'passed'),
  [PR]: planRuns,
};

interface Scene {
  name: string;
  path: string;
  /** Words only the finished screen shows, so an error page or a blank one cannot pass. */
  sees: string;
  set?: Record<string, unknown>;
  sess?: Record<string, string>;
}

const scenes: Scene[] = [
  { name: 'studio', path: '/app/#/', sees: 'Traffic Description' },
  {
    name: 'studio-sample',
    path: '/app/#/',
    sees: 'View sample report',
    set: { 'GET /api/config': { ...CONFIG, sampleRunId: f.SAMPLE }, [G(f.SAMPLE)]: f.snapshot(f.SAMPLE, { status: 'halted', count: 5 }) },
  },
  { name: 'studio-plan', path: '/app/#/', sees: 'Ready for your approval', sess: review(f.review) },
  { name: 'studio-rejected', path: '/app/#/', sees: 'A stage can have 1 to 500.', sess: review(f.rejected) },
  { name: 'runs', path: '/app/#/runs', sees: '12 of 12 runs', set: signed(f.me.verified) },
  { name: 'run-report', path: `/app/#/run/${f.IDS.broke}`, sees: 'How the site took the load' },
  { name: 'run-stages', path: `/app/#/run/${f.IDS.broke}?tab=stages`, sees: 'Second by second' },
  { name: 'run-completed', path: `/app/#/run/${f.IDS.later}`, sees: 'the most this run tested' },
  { name: 'run-failed', path: `/app/#/run/${f.IDS.failed}`, sees: 'There is no capacity report for it.' },
  { name: 'run-live', path: `/app/#/run/${f.IDS.live}`, sees: 'Load on the site' },
  { name: 'compare', path: `/app/#/compare/${f.IDS.broke}/${f.IDS.later}`, sees: 'Same load, both runs', set: { 'GET /api/compare': f.comparison(broke, later) } },
  { name: 'probe', path: '/app/#/probe', sees: 'Escape attempt' },
  { name: 'domains', path: '/app/#/domains', sees: 'Verify your site', set: signed(f.me.pending, { 'GET /api/verify/pending': f.verify.cloudflare }) },
  { name: 'sign-in', path: '/app/#/sign-in', sees: 'With a link by email' },
  { name: 'account', path: '/app/#/account', sees: 'You are signed in', set: signed(f.me.verified) },
  { name: 'not-found', path: '/app/#/zzz', sees: 'Page not found' },
  { name: 'home', path: '/', sees: 'See what a finished test tells you' },
];

const setups = [
  { w: 1440, h: 900, theme: 'dark' },
  { w: 390, h: 844, theme: 'dark' },
  { w: 870, h: 900, theme: 'dark' },
  { w: 1440, h: 900, theme: 'light' },
  { w: 390, h: 844, theme: 'light' },
] as const;

let over: Record<string, unknown> = {};
const server = Bun.serve({
  port: 0,
  hostname: '127.0.0.1',
  idleTimeout: 30,
  async fetch(req) {
    const u = new URL(req.url);
    if (u.pathname.startsWith('/api/')) {
      const key = `${req.method} ${u.pathname}`;
      const hit = Object.hasOwn(over, key) ? over[key] : Object.hasOwn(base, key) ? base[key] : undefined;
      if (hit !== undefined) {
        const v = hit as { __status?: number; body?: unknown };
        return Response.json(v?.__status ? v.body : v, { status: v?.__status ?? 200 });
      }
      if (u.pathname.endsWith('/events')) return new Response(': ui-check\n\n', { headers: { 'content-type': 'text/event-stream' } });
      if (req.method !== 'GET') return Response.json({ error: { code: 'ui-check', message: 'Read only.' } }, { status: 503 });
      return Response.json({ error: { code: 'not_found', message: 'No fixture for this request.' } }, { status: 404 });
    }
    let p = decodeURIComponent(u.pathname);
    if (p === '/app') return new Response(null, { status: 302, headers: { location: '/app/' } });
    if (p.endsWith('/')) p += 'index.html';
    else if (!p.includes('.', p.lastIndexOf('/'))) p += '.html';
    let file = Bun.file(join(DIST, normalize(p)));
    let status = 200;
    if (!(await file.exists())) {
      file = Bun.file(join(DIST, '404.html'));
      status = 404;
    }
    return new Response(file, { status, headers: { 'content-security-policy': CSP } });
  },
});
const BASE = `http://127.0.0.1:${server.port}`;

const cdp = await launchCdp(Number(process.env['UI_CHECK_CDP_PORT'] ?? 9410), 'macro-ui');
const send = cdp.send;
const ev = async (expression: string): Promise<any> => {
  const r = await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true });
  if (r?.exceptionDetails) return { __err: r.exceptionDetails.exception?.description ?? 'error' };
  return r?.result?.value;
};
await send('Runtime.enable');
await send('Page.enable');
await send('Network.enable');
await send('Network.setBlockedURLs', { urls: ['https://*'] });

const MEASURE = `(() => {
  const o = document.documentElement;
  const vis = (e) => { const r = e.getBoundingClientRect(); return r.width > 0 && r.height > 0; };
  const cut = [...document.querySelectorAll('main *, header *')]
    .filter((e) => {
      const r = e.getBoundingClientRect();
      return vis(e) && (r.right > o.clientWidth + 1 || r.left < -1) && !e.closest('.sr-only') && !e.closest('[role=region],.overflow-x-auto,svg,[data-slot=table-wrap]');
    })
    .slice(0, 4)
    .map((e) => e.tagName + '.' + String(e.className).slice(0, 44));
  const bar = document.querySelector('[data-slot=shell-context-bar]');
  const [left, right] = bar ? bar.children : [];
  const leftEnd = left ? Math.max(0, ...[...left.querySelectorAll('*')].filter(vis).map((e) => e.getBoundingClientRect().right)) : 0;
  const clash = right && vis(right) ? Math.round(leftEnd - right.getBoundingClientRect().left) : 0;
  return { clash, over: o.scrollWidth - o.clientWidth, cut };
})()`;
const AXE = `axe.run(document, { runOnly: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa', 'best-practice'], resultTypes: ['violations'] }).then((r) => r.violations.map((v) => v.id + ' (' + v.impact + ') x' + v.nodes.length + ': ' + v.nodes.slice(0, 2).map((n) => n.target.join(' ') + ' :: ' + String(n.any[0]?.message ?? n.failureSummary ?? '').slice(0, 120)).join(' | ')))`;

let failures = 0;
let total = 0;
try {
  for (const scene of scenes) {
    for (const setup of setups) {
      total++;
      const name = `${scene.name} ${setup.w}px ${setup.theme}`;
      over = scene.set ?? {};
      const errStart = cdp.errors.length;
      await send('Emulation.setDeviceMetricsOverride', { width: setup.w, height: setup.h, deviceScaleFactor: 1, mobile: setup.w <= 500 });
      await send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] });
      await send('Page.navigate', { url: `${BASE}/favicon.svg` });
      await Bun.sleep(100);
      const sess = Object.entries(scene.sess ?? {}).map(([k, v]) => `sessionStorage.setItem(${JSON.stringify(k)},${JSON.stringify(v)});`).join('');
      await ev(`localStorage.clear();sessionStorage.clear();localStorage.setItem('macro-theme',${JSON.stringify(setup.theme)});${sess}`);
      await send('Page.navigate', { url: BASE + scene.path });
      await Bun.sleep(scene.name === 'home' ? 1800 : 1500);

      const problems: string[] = [];
      const iw = await ev('innerWidth');
      if (setup.w > 500 && iw !== setup.w) problems.push(`viewport is ${iw}px instead of ${setup.w}px`);
      if ((await ev(`document.body.innerText.includes(${JSON.stringify(scene.sees)})`)) !== true) {
        problems.push(`the screen did not load: "${scene.sees}" is not on it`);
      }
      const m = await ev(MEASURE);
      if (m?.__err) problems.push(`measure failed: ${String(m.__err).slice(0, 160)}`);
      if (m?.over > 0) problems.push(`page scrolls sideways by ${m.over}px`);
      if (m?.clash > 0) problems.push(`top bar overlaps itself by ${m.clash}px`);
      if (m?.cut?.length) problems.push(`content cut off at the edge: ${m.cut.join(', ')}`);

      const axe = await ev(`(async () => { if (!window.axe) { ${axeSrc} } return ${AXE}; })()`);
      if (axe?.__err) problems.push(`axe failed: ${String(axe.__err).slice(0, 200)}`);
      else if (Array.isArray(axe)) for (const v of axe) problems.push(`axe ${String(v).slice(0, 260)}`);

      const errs = cdp.errors.slice(errStart);
      if (errs.length) problems.push(`console: ${[...new Set(errs)].slice(0, 3).join(' || ').slice(0, 300)}`);

      if (problems.length > 0) {
        failures++;
        console.log(`FAIL ${name}\n  - ${problems.join('\n  - ')}`);
      } else {
        console.log(`ok   ${name}`);
      }
    }
  }
} finally {
  await cdp.close();
  server.stop(true);
}
console.log(failures > 0 ? `\n${failures} of ${total} screen checks failed.` : `\nAll ${total} screen checks passed.`);
process.exit(failures > 0 ? 1 : 0);
