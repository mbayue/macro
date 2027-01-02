/**
 * Beat 2: Interactive 3-Tab Macro Workbench (hydrated island): the Capacity Report of run d28cacd6,
 * the Policy Gate and the Containment Probe.
 */
import { useRef, useState } from 'react';
import { CONTAINMENT_CHECKS, getPolicyPreset, getStage, POLICY_PRESETS, SAMPLE_STAGES } from '../data.ts';
import { sanokDitherSrc } from '../sanok.ts';

type WorkbenchTab = 'report' | 'gate' | 'probe';
const WORKBENCH_TABS: readonly { id: WorkbenchTab; label: string }[] = [
  { id: 'report', label: 'Capacity Report' },
  { id: 'gate', label: 'Test Studio' },
  { id: 'probe', label: 'Containment Probe' },
];

/**
 * The run as the app's Load Deck: a block is 25 VUs, so the Stages stand 1 : 2 : 4 : 8 high, and the deck
 * sinks by overall p95 towards the 1,500 ms stop limit. Flat under each load, a smooth step between them.
 * The planned fifth Stage (300 VUs) never ran, so its bay stays level and empty.
 */
const DECK_REST = 98;
const DECK = SAMPLE_STAGES.map((s, i) => ({
  x: 52 + 104 * i,
  y: Math.round(DECK_REST + (s.p95Ms / 1500) * 52),
  rows: s.vus / 25,
}));
const BAYS = [...DECK, { x: 468, y: DECK_REST }];
const DECK_LINE = [...BAYS, { x: 554, y: DECK_REST }].reduce(
  (d, b, i) => {
    const y0 = BAYS[i - 1]?.y ?? DECK_REST;
    const x0 = i === 0 ? 4 : BAYS[i - 1]!.x + 38;
    const mid = (x0 + b.x - 38) / 2;
    return `${d}C${mid} ${y0} ${mid} ${b.y} ${b.x - 38} ${b.y}${i < BAYS.length ? `h76` : ''}`;
  },
  `M4 ${DECK_REST}`,
);

const DEMO_SITE = 'https://yue.macro.my.id';

/** The real page each tab is an example of. */
const REAL_PAGE: Record<WorkbenchTab, { href: string; label: string }> = {
  report: { href: '/app/#/run/d28cacd6-a637-4306-8484-3413df15e47c', label: 'Open run d28cacd6' },
  gate: { href: '/app/', label: 'Open Test Studio' },
  probe: { href: '/app/#/probe', label: 'Run the real probe' },
};

export function Workbench() {
  const [activeTab, setActiveTab] = useState<WorkbenchTab>('report');
  const [stageIdx, setStageIdx] = useState(3);
  const [presetIdx, setPresetIdx] = useState(0);
  const tabRefs = useRef<(HTMLButtonElement | null)[]>([]);

  const stage = getStage(stageIdx);
  const preset = getPolicyPreset(presetIdx);
  const onDemo = activeTab !== 'gate' || preset.target === DEMO_SITE;

  /** Approving swaps the panel, so move focus (and a phone's view) to the top of the report it opens. */
  function showReport() {
    setActiveTab('report');
    tabRefs.current[0]?.focus();
  }

  function handleTabKeyDown(e: React.KeyboardEvent<HTMLButtonElement>, idx: number) {
    let nextIdx: number | null = null;
    if (e.key === 'ArrowRight') nextIdx = (idx + 1) % WORKBENCH_TABS.length;
    else if (e.key === 'ArrowLeft') nextIdx = (idx - 1 + WORKBENCH_TABS.length) % WORKBENCH_TABS.length;
    else if (e.key === 'Home') nextIdx = 0;
    else if (e.key === 'End') nextIdx = WORKBENCH_TABS.length - 1;
    if (nextIdx === null) return;
    e.preventDefault();
    setActiveTab(WORKBENCH_TABS[nextIdx]!.id);
    tabRefs.current[nextIdx]?.focus();
  }

  return (
    <section className="lp-sec" id="vd-workbench">
      <div className="lp-container">
        <div className="mb-7" data-reveal>
          <h2 className="lp-h2">See what a finished test tells you</h2>
          <p className="lp-lead mt-3">
            The Capacity Report is from a real run on the demo shop. The other two tabs are examples of how Macro checks a plan and keeps the load contained.
          </p>
        </div>

        <div className="lp-window" aria-label="Example of a finished test">
          <aside className="lp-rail" aria-label="Example sections">
            <img className="lp-mark-svg" src="/landing/img/datum-m.svg" width={28} height={28} alt="" aria-hidden="true" />
            <a
              className="lp-rail-btn lp-rail-new"
              href="/app/"
              aria-label="New test"
              title="New test"
            >
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" aria-hidden="true">
                <path d="M12 5v14M5 12h14" />
              </svg>
            </a>
            <button
              type="button"
              className={`lp-rail-btn ${activeTab === 'gate' ? 'lp-rail-btn-active' : ''}`}
              aria-label="Test Studio"
              aria-pressed={activeTab === 'gate'}
              onClick={() => setActiveTab('gate')}
            >
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
                <path d="M4 6h16M4 12h16M4 18h16" />
                <circle cx="9" cy="6" r="2" fill="currentColor" />
                <circle cx="15" cy="12" r="2" fill="currentColor" />
                <circle cx="11" cy="18" r="2" fill="currentColor" />
              </svg>
            </button>
            <button
              type="button"
              className={`lp-rail-btn ${activeTab === 'report' ? 'lp-rail-btn-active' : ''}`}
              aria-label="Capacity Report"
              aria-pressed={activeTab === 'report'}
              onClick={() => setActiveTab('report')}
            >
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
                <rect x="3" y="4" width="18" height="16" rx="2" />
                <path d="M3 10h18M9 10v10" />
              </svg>
            </button>
            <button
              type="button"
              className={`lp-rail-btn ${activeTab === 'probe' ? 'lp-rail-btn-active' : ''}`}
              aria-label="Containment Probe"
              aria-pressed={activeTab === 'probe'}
              onClick={() => setActiveTab('probe')}
            >
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
                <path d="M12 3l7 4v5c0 5-3.5 8-7 9-3.5-1-7-4-7-9V7l7-4z" />
                <path d="M9 12l2 2 4-4" />
              </svg>
            </button>
          </aside>

          <div className="lp-window-body">
            <div className="lp-window-bar">
              <div className="lp-tabs" role="tablist" aria-label="Example views">
                {WORKBENCH_TABS.map((tab, idx) => (
                  <button
                    key={tab.id}
                    ref={(el) => {
                      tabRefs.current[idx] = el;
                    }}
                    id={`wb-tab-${tab.id}`}
                    type="button"
                    role="tab"
                    aria-selected={activeTab === tab.id}
                    aria-controls={`wb-panel-${tab.id}`}
                    tabIndex={activeTab === tab.id ? 0 : -1}
                    className="lp-tab"
                    onClick={() => setActiveTab(tab.id)}
                    onKeyDown={(e) => handleTabKeyDown(e, idx)}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>
              <div className="lp-row">
                <span className="lp-tag">{new URL(onDemo ? DEMO_SITE : preset.target).host}</span>
                {onDemo ? <span className="lp-tag">Demo</span> : null}
                <a className="lp-tag lp-tag-ok" href={REAL_PAGE[activeTab].href}>
                  {REAL_PAGE[activeTab].label}
                </a>
              </div>
            </div>

            {activeTab === 'report' && (
              <div role="tabpanel" id="wb-panel-report" aria-labelledby="wb-tab-report" className="flex flex-col gap-3.5">
                <div className="lp-kpi-row">
                  <div className="lp-kpi lp-kpi-live">
                    <div className="lp-kpi-label">Safe capacity</div>
                    <div className="lp-kpi-val">200 users</div>
                    <div className="lp-kpi-note">Stage 4 · response time 1,044 ms</div>
                  </div>
                  <div className="lp-kpi">
                    <div className="lp-kpi-label">Breaking point</div>
                    <div className="lp-kpi-val">Not reached</div>
                    <div className="lp-kpi-note">Overall, stayed under 1,500 ms</div>
                  </div>
                  <div className="lp-kpi lp-kpi-warn">
                    <div className="lp-kpi-label">First route over a limit</div>
                    <div className="lp-kpi-val">Home page</div>
                    <div className="lp-kpi-note">Stage 4 · 1,611 ms</div>
                  </div>
                  <div className="lp-kpi">
                    <div className="lp-kpi-label">Tested up to</div>
                    <div className="lp-kpi-val">200 users</div>
                    <div className="lp-kpi-note">4 of 5 stages · 4 min 28 s</div>
                  </div>
                </div>
                <div className="lp-window-split">
                  <div className="lp-subpanel">
                    <div className="lp-subpanel-head">
                      <span>Stage {stage.id}: {stage.vus} users, {stage.p95Ms.toLocaleString('en-US')} ms</span>
                      <span className={`lp-tag ${stage.status === 'pass' ? 'lp-tag-ok' : ''}`}>
                        {stage.status === 'pass' ? 'Continue' : 'Stop here'}
                      </span>
                    </div>
                    <div className="lp-deck mt-auto">
                      <svg viewBox="0 46 520 108" aria-hidden="true">
                        <path className="lp-deck-limit" d="M4 150H516" />
                        {DECK.map((b, idx) => (
                          <path
                            key={b.x}
                            className="lp-deck-load"
                            data-on={idx === stageIdx}
                            d={Array.from({ length: b.rows }, (_, r) => `M${b.x - 32} ${b.y - 4 - 10 * r}h64v-8h-64z`).join('')}
                          />
                        ))}
                        <path d={DECK_LINE} />
                      </svg>
                      <div className="lp-deck-stages">
                        {SAMPLE_STAGES.map((s, idx) => (
                          <button key={s.id} type="button" className="lp-mono" aria-pressed={idx === stageIdx} onClick={() => setStageIdx(idx)}>
                            {s.vus} users
                          </button>
                        ))}
                        <span className="lp-mono">300 not{'\u00a0'}run</span>
                      </div>
                    </div>
                    <p className="lp-mono m-0 text-[0.72rem] text-muted">
                      Each block is 25 users. The slower the site answers, the deeper the deck sinks. Dashed: the 1,500 ms limit. Response time is what 95% of requests stayed under.
                    </p>
                    <p className="lp-mono m-0 text-[0.72rem] text-muted">{stage.supervisorNote}</p>
                  </div>

                  <div className="lp-subpanel">
                    <div className="lp-subpanel-head">
                      <span>What happened</span>
                      <span className="lp-mono text-xs text-muted">Newest first</span>
                    </div>
                    <ul className="lp-event-list">
                      <li>
                        <div className="lp-event-row">
                          <strong>Stop after stage 4</strong>
                          <span className="lp-tag">stop</span>
                        </div>
                        <span className="lp-event-detail">Response time rose from 348 ms to 1,044 ms, close to the 1,500 ms limit.</span>
                      </li>
                      <li>
                        <div className="lp-event-row">
                          <strong>Stage 4 of 5 finished</strong>
                          <span className="lp-tag lp-tag-ok">pass</span>
                        </div>
                        <span className="lp-event-detail">200 users · 1,044 ms · no errors.</span>
                      </li>
                      <li>
                        <div className="lp-event-row">
                          <strong>Sandbox removed</strong>
                          <span className="lp-tag">Containment</span>
                        </div>
                        <span className="lp-event-detail">Each stage runs in its own sandbox, removed when it ends.</span>
                      </li>
                    </ul>
                  </div>
                </div>
              </div>
            )}

            {activeTab === 'gate' && (
              <div role="tabpanel" id="wb-panel-gate" aria-labelledby="wb-tab-gate" className="lp-window-split">
                <div className="lp-subpanel flex flex-col gap-3">
                  <div className="lp-subpanel-head">
                    <span>Describe the traffic</span>
                    <span className="lp-tag lp-tag-ok">AI drafts the plan</span>
                  </div>
                  <div className="lp-row" role="group" aria-label="Example plans">
                    {POLICY_PRESETS.map((p, idx) => (
                      <button
                        key={p.id}
                        type="button"
                        className={`lp-tab ${idx === presetIdx ? 'lp-tab-pressed' : ''}`}
                        aria-selected={idx === presetIdx}
                        aria-pressed={idx === presetIdx}
                        onClick={() => setPresetIdx(idx)}
                      >
                        {p.label}
                      </button>
                    ))}
                  </div>
                  <p className="lp-wb-prompt">
                    {preset.id === 'demo-ramp'
                      ? 'Build up from 25 to 300 shoppers in five steps of one minute. They open the home page, the catalog, a product and recent orders, and about 5% place an order. Stop if the site takes longer than 1,500 ms.'
                      : preset.id === 'over-vu'
                        ? 'Send 750 shoppers at once, straight away.'
                        : 'Send 50 users to shop.example.com. I have not proved that the site is mine.'}
                  </p>
                  <div className="lp-subpanel-head mt-auto">
                    <span className="lp-mono text-xs text-muted">Try another example</span>
                    <button
                      type="button"
                      className="lp-btn lp-btn-ink lp-btn-compact"
                      onClick={() => setPresetIdx((presetIdx + 1) % POLICY_PRESETS.length)}
                    >
                      Next example
                    </button>
                  </div>
                </div>

                <div className="lp-subpanel flex flex-col gap-3">
                  <div className="lp-wb-banner">
                    <img src={sanokDitherSrc('span')} width={1920} height={1280} loading="lazy" alt="" aria-hidden="true" />
                    <div className="lp-wb-banner-cap">
                      <span>Plan check</span>
                      <strong>{preset.verdict === 'approved' ? 'Passed' : 'Rejected'}</strong>
                    </div>
                  </div>
                  <div className="lp-subpanel-head">
                    <span className="lp-mono">{preset.target}</span>
                    <span className={`lp-tag ${preset.verdict === 'approved' ? 'lp-tag-ok' : 'lp-tag-bad'}`}>
                      {preset.verdict === 'approved' ? 'Ready for your approval' : 'Cannot run yet'}
                    </span>
                  </div>
                  <div>
                    {preset.checks.map((c) => (
                      <div key={c.rule} className="lp-rule-row">
                        <strong>{c.rule}</strong>
                        <span className="lp-rule-detail">{c.detail}</span>
                        <span className={`lp-tag ${c.pass ? 'lp-tag-ok' : 'lp-tag-bad'}`}>{c.pass ? 'OK' : 'Not allowed'}</span>
                      </div>
                    ))}
                  </div>
                  {preset.verdict === 'approved' ? (
                    <div className="mt-auto flex flex-col gap-2">
                      <button type="button" className="lp-btn lp-btn-primary lp-btn-compact w-full" onClick={showReport}>
                        Approve &amp; Run
                      </button>
                      <p className="m-0 text-center text-xs text-muted">Nothing is sent from this page. It shows the finished run.</p>
                    </div>
                  ) : null}
                </div>
              </div>
            )}

            {activeTab === 'probe' && (
              <div role="tabpanel" id="wb-panel-probe" aria-labelledby="wb-tab-probe" className="lp-subpanel flex flex-col gap-3">
                <div className="lp-wb-banner">
                  <img src={sanokDitherSrc('workers')} width={1920} height={1280} loading="lazy" alt="" aria-hidden="true" />
                  <div className="lp-wb-banner-cap">
                    <span>Five attempts to break out of the sandbox</span>
                    <strong>All 5 contained</strong>
                  </div>
                </div>
                <div className="lp-subpanel-head">
                  <div className="lp-row">
                    <span className="lp-tag">Sandbox: gVisor</span>
                    <span className="lp-tag">Ends after 60 s</span>
                    <span className="lp-tag">1 GiB of memory</span>
                    <span className="lp-tag">Can reach only the demo shop</span>
                  </div>
                  <span className="lp-tag lp-tag-ok">Passed</span>
                </div>
                <div>
                  {CONTAINMENT_CHECKS.map((row) => (
                    <div key={row.code} className="lp-rule-row">
                      <span className="lp-mono">{row.name}</span>
                      <span className="lp-rule-detail lp-mono">{row.attempt}</span>
                      <span className="lp-tag lp-tag-ok">{row.result}</span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}
