/** Fixture data for scripts/ui-check.ts: built with the same report and compare code as the app. No real tests. */
import { buildReport } from '../../src/report/build.ts';
import * as cmp from '../../src/report/compare.ts';

export const SAMPLE = '736fe185-c8aa-4e86-bcd9-fcdaacb0378c';
const T0 = Date.UTC(2026, 11, 30, 9, 12, 4);
const ROUTES = ['store_home', 'catalog_list', 'product_detail', 'order_create'] as const;
export const HASH = '9f2c61d0a7b34e58c1d2e3f405162738495a6b7c8d9eafb0c1d2e3f4a5b6c7d8';

export const plan = {
  name: 'Weekend sale ramp to 400 shoppers',
  target: 'https://yue.macro.my.id',
  stages: [
    { vus: 50, durationSec: 60 },
    { vus: 120, durationSec: 60 },
    { vus: 200, durationSec: 90 },
    { vus: 300, durationSec: 90 },
    { vus: 400, durationSec: 60 },
  ],
  journey: [
    { route: 'store_home', probability: 100, thinkMs: 800 },
    { route: 'catalog_list', probability: 90, thinkMs: 1200 },
    { route: 'product_detail', probability: 70, thinkMs: 1500 },
    { route: 'order_create', probability: 5, thinkMs: 2000 },
  ],
  stopThresholds: { p95Ms: 1500, errorRatePct: 2 },
} as any;

function metrics(vus: number, p95: number, err: number, home = 1.6) {
  const rps = vus * 1.12;
  const mk = (mult: number, share: number) => ({ requests: Math.round(rps * 60 * share), rps: rps * share, errorRatePct: err, http429: 0, p50: p95 * mult * 0.18, p95: p95 * mult, p99: p95 * mult * 1.7 });
  return { overall: mk(1, 1), routes: { store_home: mk(home, 0.38), catalog_list: mk(0.8, 0.33), product_detail: mk(0.55, 0.26), order_create: mk(0.95, 0.03) } } as any;
}
/** Deterministic per-second samples shaped like the live ones: a warm-up bump, then quiet, then spikes. */
function samples(vus: number, dur: number, p95: number) {
  const out: any[] = [];
  for (let s = 0; s < dur; s++) ROUTES.slice(0, 3).forEach((route, r) => {
    const warm = Math.exp(-s / 4) * p95 * 1.1; const spike = s % 37 === 21 ? p95 * 0.9 : s % 37 === 22 ? p95 * 0.5 : 0;
    const base = p95 * 0.12 * (1 + 0.3 * Math.sin(s * 1.7 + r)); const k = [1.4, 0.8, 0.5][r]!;
    out.push({ second: s, route, requests: Math.round(vus / 3), errors: p95 > 1500 && s % 11 === 5 ? 3 : 0, avgMs: (base + warm + spike) * k, maxMs: (base + warm + spike) * k * 2 });
  });
  return out;
}
const READ = [[31, 0], [96, 0], [412, 0.1], [1180, 0.6], [2410, 4.2]] as const;
export function stagesFor(p: any, reads: readonly (readonly [number, number])[], count: number, running = false, now = 0) {
  let t = T0; const out: any[] = [];
  for (let i = 0; i < count; i++) {
    const s = p.stages[i]; const last = running && i === count - 1; const start = last ? now - 34_000 : t;
    const [p95, err] = reads[i]!; const verdict = p95 > p.stopThresholds.p95Ms || err > p.stopThresholds.errorRatePct ? 'fail' : 'pass';
    out.push({ index: i, vus: s.vus, durationSec: s.durationSec, status: last ? 'running' : 'done', errorReason: null, verdict: last ? null : verdict, metrics: last ? null : metrics(s.vus, p95, err), startedAt: start, endedAt: last ? null : start + s.durationSec * 1000 + 3000, ...(last ? {} : { samples: samples(s.vus, s.durationSec, p95) }) });
    t = start + s.durationSec * 1000 + 6000;
  }
  return out;
}
const decisions = (n: number, stopAt = -1) => Array.from({ length: n }, (_, i) => ({ stageIdx: i, decision: i === stopAt ? 'stop' : 'continue', source: i === stopAt ? 'fallback' : 'agent', reason: i === stopAt ? 'p95 2410 ms is over the 1500 ms limit and the error rate is over 2%, so the run stops here.' : 'p95 latency and errors are well inside the limits, so the next stage can start.', reasonWithheld: false }));
const events = (id: string, stages: any[]) => stages.flatMap((s, i) => [
  { id: 100 + i * 3, type: 'containment', runId: id, stageIdx: i, payload: { type: 'sandbox_created' }, ts: s.startedAt - 900 },
  ...(s.endedAt ? [{ id: 101 + i * 3, type: 'containment', runId: id, stageIdx: i, payload: { type: 'sandbox_removed' }, ts: s.endedAt + 400 }] : []),
]);
const calls = (n: number) => Array.from({ length: n }, (_, i) => ({ agent: i === n - 1 ? 'reporter' : 'supervisor', model: 'minimax-m3.1-flash', outcome: 'success', latencyMs: 600 + i * 90, promptTokens: 820 + i * 60, completionTokens: 90 + i * 11 }));

export function snapshot(id: string, opts: { status: string; reads?: readonly (readonly [number, number])[]; count: number; running?: boolean; now?: number; reason?: string | null; queue?: number; ai?: any; p?: any; started?: number }) {
  const p = opts.p ?? plan; const reads = opts.reads ?? READ; const now = opts.now ?? Date.now();
  const st = stagesFor(p, reads, opts.count, opts.running, now);
  const ended = !['running', 'queued'].includes(opts.status);
  const reportable = ['completed', 'halted', 'stopped', 'timed_out'].includes(opts.status);
  const stop = st.findIndex((s) => s.verdict === 'fail');
  const dec = decisions(st.filter((s) => s.status === 'done').length - (ended && stop < 0 ? 1 : 0), stop);
  const report = reportable ? { ...buildReport({ runId: id, planHash: HASH, status: opts.status as any, runtime: 'runsc', plan: p, stages: st.map((s) => ({ index: s.index, vus: s.vus, durationSec: s.durationSec, status: 'done', metrics: s.metrics, verdict: s.verdict })) as any, decisions: [], events: [], routeOrder: ROUTES }), ai: opts.ai ?? { status: 'ok', explanation: 'The site held 300 virtual users. At 400 virtual users the overall p95 went over the 1500 ms limit, and the store home page was the first route to slow down.', suggestions: ['Cache the store home page response.', 'Check the database pool size before the next run.', 'Run the same plan again after the change and compare.'], notes: [] } } : null;
  return { run: { id, kind: 'run', planHash: HASH, status: opts.status, statusReason: opts.reason ?? null, runtime: 'runsc', startedAt: opts.started ?? (opts.running ? now - 268_000 : T0), endedAt: ended ? (st.at(-1)?.endedAt ?? T0 + 20_000) : null, visibility: 'public', queuePosition: opts.queue ?? null, probeResult: null }, plan: p, stages: st, decisions: dec, events: events(id, st), report, modelCalls: calls(Math.max(1, dec.length)), routes: [] };
}

const compareFn = (Object.entries(cmp).find(([k, v]) => typeof v === 'function' && /^compare/i.test(k))?.[1]) as any;
export function comparison(a: any, b: any) {
  return { result: compareFn({ runId: a.run.id, planHash: HASH, startedAt: a.run.startedAt, report: a.report }, { runId: b.run.id, planHash: HASH, startedAt: b.run.startedAt, report: b.report }) };
}

export const review = {
  draftId: 'draft-preview', plan, planText: JSON.stringify(plan), planHash: HASH,
  rationale: 'The description mentions around 300 shoppers with a few orders. The ramp starts low, passes the expected peak in stage 4, and adds one heavier stage to look for the breaking point.',
  gate: { status: 'accepted' }, parseError: null, routes: [],
  modelCalls: [{ agent: 'planner', model: 'minimax-m3.1-flash', outcome: 'success', latencyMs: 4210, promptTokens: 1890, completionTokens: 412 }],
};
export const rejected = { ...review, plan: { ...plan, name: 'Launch day flood', stages: [{ vus: 200, durationSec: 60 }, { vus: 900, durationSec: 240 }] }, gate: { status: 'rejected', violations: [{ rule: '4.4', path: 'stages[1].vus', message: 'VU count 900 is not a whole number from 1 to 500' }, { rule: '4.4', path: 'stages[1].durationSec', message: 'duration 240 is not a whole number of seconds from 30 to 180' }] } };
export const TEXT = 'The weekend sale starts at noon. Around 300 shoppers check the catalog and several product pages in a row, then about 5% of them place an order.';

const user = { id: 'u_1', email: 'dev@example.com', githubLogin: 'mbayue' };
export const me = { verified: { user, verifiedOrigin: { origin: 'https://shop.example.com', host: 'shop.example.com' }, pendingVerification: null }, bare: { user, verifiedOrigin: null, pendingVerification: null }, pending: { user, verifiedOrigin: null, pendingVerification: { origin: 'https://shop.example.com', host: 'shop.example.com' } } };
export const verify = { cloudflare: { token: 'macro-verify=7f3a91c2d4e8b6', txtName: '_macro-verify.shop.example.com', txtValue: 'macro-verify=7f3a91c2d4e8b6', wellKnownUrl: 'https://shop.example.com/.well-known/macro-site-verification', isCloudflare: true, cloudFlareDirectUrl: 'https://dash.cloudflare.com' }, plain: { token: 'macro-verify=7f3a91c2d4e8b6', txtName: '_macro-verify.shop.example.com', txtValue: 'macro-verify=7f3a91c2d4e8b6', wellKnownUrl: 'https://shop.example.com/.well-known/macro-site-verification' }, connect: { token: 'macro-verify=7f3a91c2d4e8b6', txtName: '_macro-verify.shop.example.com', txtValue: 'macro-verify=7f3a91c2d4e8b6', wellKnownUrl: 'https://shop.example.com/.well-known/macro-site-verification', domainConnectUrl: 'https://example.com/dc', domainConnectProviderName: 'GoDaddy' } };
const uid = (n: number) => `${(0x3f0c8a52 + n * 7919).toString(16)}-7d1e-4c36-9b0a-5e2f0d1c7a${(16 + n).toString(16)}`;
export const accountRuns = { runs: [
  ['Weekend sale ramp to 400 shoppers', 'halted', 300, 400], ['Weekend sale ramp to 400 shoppers', 'halted', 200, 300], ['Campaign spike, 10% order', 'completed', 250, null], ['Containment probe', 'completed', null, null, 'probe'],
  ['Live mention burst', 'completed', 200, null], ['Checkout only, steep ramp', 'halted', null, 50], ['Product launch, homepage heavy', 'running', null, null], ['Baseline browse', 'completed', 100, null],
  ['Search and filter mix', 'stopped', 120, null], ['Midnight drop to 500', 'halted', 350, 450], ['Morning crowd', 'failed', null, null], ['Newsletter click-through', 'completed', 150, null],
].map(([title, status, s, b, kind], i) => ({ runId: uid(i), kind: kind ?? 'run', startedAt: T0 - i * 7_430_000, status, safeCapacity: s, breakingPoint: b, title })) };

const pe = (id: string) => ['sandbox_created', 'egress_blocked', 'egress_blocked', 'egress_blocked', 'memory_cap_hit', 'sandbox_removed'].map((type, i) => ({ id: i + 1, type: 'containment', runId: id, stageIdx: null, payload: { type, ...(type === 'egress_blocked' ? { host: ['example.com', '169.254.169.254', 'macro.my.id'][i - 1], port: i === 2 ? 80 : 443 } : {}) }, ts: T0 + i * 2100 }));
export const probe = (id: string, kind: 'passed' | 'failed' | 'running') => ({ run: { id, kind: 'probe', planHash: null, status: kind === 'running' ? 'running' : 'completed', statusReason: null, runtime: 'runsc', startedAt: T0, endedAt: kind === 'running' ? null : T0 + 14_000, visibility: 'public', probeResult: kind === 'running' ? null : { actions: { a: 'contained', b: 'contained', c: kind === 'failed' ? 'escaped' : 'contained', d: 'contained', e: 'contained' }, result: kind, escaped: kind === 'failed' ? ['c'] : [] } }, plan: null, stages: [], decisions: [], events: kind === 'running' ? pe(id).slice(0, 2) : pe(id), report: null, modelCalls: [], routes: [] });

export const IDS = { broke: 'c520df16-b31f-4cbc-81fc-14d8ee822d04', later: '8a41e0b7-52cd-4f19-b6d3-91c07f2ae5d8', live: '51b7c9e2-0d3a-4a68-9f1b-6c2e8d4f7a10', queued: '2d9f4c61-8e7b-4b52-a3d0-7f1c5e9b2a84', failed: 'e07a3b95-1c4d-46f8-8b2e-5d9c0f7a6e31', probe: 'b4d8e1f3-6a2c-4e97-90d5-3c7f8b1a2e46' };
