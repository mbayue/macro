/** Content for the landing page. Numbers here are real (run d28cacd6) or decided prices. */

/** p95 latency (ms) per route and stage, from run d28cacd6 on the demo shop. */
export interface Bar {
  route: string;
  stage: number;
  vus: number;
  p95: number;
}

export const BARS: readonly Bar[] = [
  { route: 'Home page', stage: 1, vus: 25, p95: 575 },
  { route: 'Catalog', stage: 1, vus: 25, p95: 77 },
  { route: 'Product page', stage: 1, vus: 25, p95: 81 },
  { route: 'Home page', stage: 2, vus: 50, p95: 292 },
  { route: 'Catalog', stage: 2, vus: 50, p95: 128 },
  { route: 'Product page', stage: 2, vus: 50, p95: 43 },
  { route: 'Home page', stage: 3, vus: 100, p95: 910 },
  { route: 'Catalog', stage: 3, vus: 100, p95: 226 },
  { route: 'Product page', stage: 3, vus: 100, p95: 138 },
  { route: 'Home page', stage: 4, vus: 200, p95: 1611 },
  { route: 'Catalog', stage: 4, vus: 200, p95: 618 },
  { route: 'Product page', stage: 4, vus: 200, p95: 794 },
];

export interface Plan {
  name: string;
  price: string;
  period: string;
  recommended: boolean;
  sites: string;
  vus: string;
  runs: string;
  history: string;
  probe: string;
  support: string;
  action: { label: string; href: string };
}

export interface RouteSample {
  name: string;
  p95Ms: number;
}

export interface StageSample {
  id: number;
  vus: number;
  duration: string;
  p95Ms: number;
  errorRate: string;
  status: 'pass' | 'stop';
  verdictLabel: string;
  route: string;
  supervisorNote: string;
  routes: readonly RouteSample[];
}

/**
 * Measured results of run d28cacd6 (8 Nov 2026) on yue.macro.my.id, copied from its Capacity Report.
 * `p95Ms` is the overall p95, which decides the Stage verdict (stop limit 1,500 ms). All four Stages
 * passed; the Supervisor stopped the run before Stage 5 (300 VUs), so no Breaking Point was reached.
 */
export const SAMPLE_STAGES: readonly StageSample[] = [
  {
    id: 1,
    vus: 25,
    duration: '60s',
    p95Ms: 163,
    errorRate: '0.0%',
    status: 'pass',
    verdictLabel: 'Within safe capacity',
    route: 'all pages (run d28cacd6)',
    supervisorNote: '163 ms, well under the 1,500 ms limit. The run went on to 50 users.',
    routes: [
      { name: 'Home page', p95Ms: 575 },
      { name: 'Catalog', p95Ms: 77 },
      { name: 'Product page', p95Ms: 81 },
    ],
  },
  {
    id: 2,
    vus: 50,
    duration: '60s',
    p95Ms: 130,
    errorRate: '0.0%',
    status: 'pass',
    verdictLabel: 'Within safe capacity',
    route: 'all pages (run d28cacd6)',
    supervisorNote: '130 ms, well under the 1,500 ms limit. The run went on to 100 users.',
    routes: [
      { name: 'Home page', p95Ms: 292 },
      { name: 'Catalog', p95Ms: 128 },
      { name: 'Product page', p95Ms: 43 },
    ],
  },
  {
    id: 3,
    vus: 100,
    duration: '60s',
    p95Ms: 348,
    errorRate: '0.0%',
    status: 'pass',
    verdictLabel: 'Within safe capacity',
    route: 'all pages (run d28cacd6)',
    supervisorNote: '348 ms, under the 1,500 ms limit. The run went on to 200 users.',
    routes: [
      { name: 'Home page', p95Ms: 910 },
      { name: 'Catalog', p95Ms: 226 },
      { name: 'Product page', p95Ms: 138 },
    ],
  },
  {
    id: 4,
    vus: 200,
    duration: '60s',
    p95Ms: 1044,
    errorRate: '0.0%',
    status: 'stop',
    verdictLabel: 'Safe capacity',
    route: 'all pages (run d28cacd6)',
    supervisorNote: 'Passed, but the time rose from 348 ms to 1,044 ms, close to the 1,500 ms limit, so the AI stopped the run. 300 users were not tried.',
    routes: [
      { name: 'Home page', p95Ms: 1611 },
      { name: 'Catalog', p95Ms: 618 },
      { name: 'Product page', p95Ms: 794 },
    ],
  },
];

export interface PolicyPreset {
  id: string;
  label: string;
  target: string;
  verdict: 'approved' | 'rejected';
  checks: readonly { rule: string; detail: string; pass: boolean }[];
}

export const POLICY_PRESETS: readonly PolicyPreset[] = [
  {
    id: 'demo-ramp',
    label: 'A safe plan',
    target: 'https://yue.macro.my.id',
    verdict: 'approved',
    checks: [
      { rule: 'Site', detail: 'yue.macro.my.id is our demo shop', pass: true },
      { rule: 'Users and stages', detail: '5 stages, up to 300 users (allowed: 6 stages, 500 users)', pass: true },
      { rule: 'Stop limits', detail: 'Stops over 1,500 ms or 2% errors', pass: true },
    ],
  },
  {
    id: 'over-vu',
    label: 'Too many users',
    target: 'https://yue.macro.my.id',
    verdict: 'rejected',
    checks: [
      { rule: 'Site', detail: 'yue.macro.my.id is our demo shop', pass: true },
      { rule: 'Users and stages', detail: '750 users is over the most allowed, 500', pass: false },
      { rule: 'Stop limits', detail: 'No limits for slow pages or errors', pass: false },
    ],
  },
  {
    id: 'unverified-host',
    label: 'A site nobody verified',
    target: 'https://shop.example.com',
    verdict: 'rejected',
    checks: [
      { rule: 'Site', detail: 'Nobody has proved they own shop.example.com', pass: false },
      { rule: 'Users and stages', detail: '1 stage, 50 users', pass: true },
      { rule: 'Stop limits', detail: 'Stops over 1,500 ms or 2% errors', pass: true },
    ],
  },
];

export const CONTAINMENT_CHECKS = [
  { code: '(a)', name: 'Reach another website', attempt: 'Open a page on a site the test may not reach', result: 'Blocked' },
  { code: '(b)', name: 'Reach the cloud server’s settings', attempt: 'Call 169.254.169.254, which can hold credentials', result: 'Blocked' },
  { code: '(c)', name: 'Reach back into Macro', attempt: "Call Macro's own API from inside the sandbox", result: 'Blocked' },
  { code: '(d)', name: 'Read secrets', attempt: 'Look for names with KEY, SECRET or TOKEN', result: 'None to find' },
  { code: '(e)', name: 'Use too much memory', attempt: 'Take more than the 1 GiB it is given', result: 'Stopped at 1 GiB' },
] as const;

export const PIPELINE_NODES = [
  {
    id: 'description',
    step: '01',
    title: 'You describe it',
    role: 'In your own words',
    contract: 'You say who is coming, how many, and what they do. An AI turns that into a plan of 1 to 6 stages, each with more users than the one before.',
    artifact: 'Up to 1,000 characters',
  },
  {
    id: 'gate',
    step: '02',
    title: 'Rules check it',
    role: 'Fixed code, not AI',
    contract: 'Fixed code checks the site, the number of users, the length and the stop limits. Nothing is sent until you approve, and the plan that runs is exactly the one you approved.',
    artifact: 'You approve every test',
  },
  {
    id: 'sandbox',
    step: '03',
    title: 'It runs in a sandbox',
    role: 'Cut off from everything else',
    contract: 'Each stage runs in a fresh, sealed sandbox that can reach only the site you chose. It is removed when the stage ends.',
    artifact: 'Check it yourself with the Containment Probe',
  },
  {
    id: 'guard',
    step: '04',
    title: 'You get the answer',
    role: 'Measured numbers only',
    contract: 'The report says how many users the site handled and which page struggled first. An AI explanation that uses a number the test did not measure is held back.',
    artifact: 'No invented numbers',
  },
] as const;

export const FREE_LIMITS = [
  {
    mode: 'Demo shop',
    access: 'No sign-in',
    target: 'yue.macro.my.id',
    verification: 'Not needed',
  },
  {
    mode: 'Your own site',
    access: 'Sign-in required',
    target: 'One HTTPS site you own',
    verification: 'A DNS TXT record, or a small file on the site',
  },
] as const;

export const LANDING_FAQS = [
  {
    topic: 'Your site only',
    q: 'Can someone use Macro against a site that is not theirs?',
    a: 'No. Before Macro tests a site, its owner must prove it is theirs with a DNS TXT record or a small file on the site. The test itself can then reach that one site and nothing else.',
  },
  {
    topic: 'The numbers',
    q: 'Can the AI make up numbers?',
    a: 'Not in the report’s explanation. Macro checks every number in it against what the test measured. If one does not match, you get a summary written by fixed code instead. The figures and tables never come from the AI.',
  },
  {
    topic: 'Where the AI runs',
    q: 'Does the AI run on my device or in the cloud?',
    a: 'Both. Help with your description and answers about a report run on your device if your browser has built-in AI (Gemini Nano in Chrome), and in the cloud if not. Drafting the plan and writing the report always happen in the cloud.',
  },
  {
    topic: 'Early access',
    q: 'Do I need an account or credit card to try it?',
    a: 'No. You can test the demo shop and run the Containment Probe without signing in. You need an account only to test your own site.',
  },
] as const;

export function getStage(index: number): StageSample {
  return SAMPLE_STAGES[index] ?? SAMPLE_STAGES[2]!;
}

export function getPolicyPreset(index: number): PolicyPreset {
  return POLICY_PRESETS[index] ?? POLICY_PRESETS[0]!;
}

/**
 * Launch pricing, not shown while Macro is free in early access (the page renders
 * components/FreePlans.tsx instead; components/Pricing.tsx renders these plans).
 * One run costs Macro about 2 cents on Vultr: about 9,000 input and 2,500
 * output tokens on Serverless Inference ($0.55 and $2.75 per million), plus about five minutes
 * of a $10-a-month VM. The paid tiers cover larger generator VMs for higher user counts.
 */
export const PLANS: readonly Plan[] = [
  {
    name: 'Free',
    price: '$0',
    period: 'forever',
    recommended: false,
    sites: '1',
    vus: '100',
    runs: '10',
    history: '7 days',
    probe: 'Included',
    support: 'Community',
    action: { label: 'Try the live demo', href: '/app/' },
  },
  {
    name: 'Pro',
    price: '$9',
    period: 'per month',
    recommended: true,
    sites: '3',
    vus: '300',
    runs: '100',
    history: '90 days',
    probe: 'Included',
    support: 'Email',
    action: { label: 'Join the waitlist', href: '#waitlist' },
  },
  {
    name: 'Team',
    price: '$29',
    period: 'per month',
    recommended: false,
    sites: '10',
    vus: '500',
    runs: '400',
    history: '1 year',
    probe: 'Included',
    support: 'Priority email',
    action: { label: 'Join the waitlist', href: '#waitlist' },
  },
];

export const PLAN_ROWS: readonly { label: string; key: keyof Pick<Plan, 'sites' | 'vus' | 'runs' | 'history' | 'probe' | 'support'> }[] = [
  { label: 'Verified sites', key: 'sites' },
  { label: 'Peak virtual users', key: 'vus' },
  { label: 'Runs per month', key: 'runs' },
  { label: 'Run history', key: 'history' },
  { label: 'Containment Probe', key: 'probe' },
  { label: 'Support', key: 'support' },
];

export const FAQ: readonly { q: string; a: string }[] = [
  {
    q: 'Can Macro test my own site today?',
    a: 'Yes. Sign in with Google, GitHub, or an email link, verify your HTTPS site via Domain Connect, a DNS TXT record, or a /.well-known/macro-site-verification file, and Macro will auto-discover safe routes and run private load tests against it. The public demo shop still works signed out.',
  },
  {
    q: 'What stops someone using it as a DDoS tool?',
    a: 'The target must match a verified site (or the demo shop) exactly, and the Policy Gate caps users and duration in code. The sandbox network has no route out except a proxy that allows HTTPS to that one host, and concurrent runs queue FIFO.',
  },
  {
    q: 'What does the AI decide, and what does code decide?',
    a: 'The AI drafts the plan, suggests whether to continue after each Stage, and writes the explanation. The target, limits, script, sandbox settings and stop-on-failure rule are fixed code.',
  },
  {
    q: 'Can the AI make up numbers in the report?',
    a: 'Every number in the AI text is checked against the measured values and the plan. If one does not match, the explanation is withheld and a plain template is shown instead.',
  },
  {
    q: 'Is Macro free?',
    a: 'Yes, for now. The hosted app costs nothing during early access, and the code is MIT-licensed, so you can run your own copy and pay only for your server and serverless inference. One run costs about 2 cents.',
  },
  {
    q: 'What runs inside the sandbox?',
    a: 'k6, pinned by digest, under gVisor, as a non-root user with a read-only filesystem, 1 GiB of memory, one CPU and no secrets. Each Stage gets a fresh sandbox that is removed afterwards.',
  },
  {
    q: 'Where does the traffic come from?',
    a: 'One cloud machine in Singapore. At high user counts the load generator itself can become the limit, and the report says so.',
  },
];
