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
  { id: 'gate', label: 'Policy Gate' },
  { id: 'probe', label: 'Containment 5/5' },
];

/**
 * The run as the app's Load Deck: a block is 25 VUs, so the Stages stand 1 : 2 : 4 : 8 high, and the deck
 * sinks by overall p95 towards the 1,500 ms stop limit. Flat under each load, a smooth step between them.
 */
const DECK_REST = 98;
const DECK = SAMPLE_STAGES.map((s, i) => ({
  x: 65 + 130 * i,
  y: Math.round(DECK_REST + (s.p95Ms / 1500) * 52),
  rows: s.vus / 25,
}));
const DECK_LINE = [...DECK, { x: 554, y: DECK_REST }].reduce(
  (d, b, i) => {
    const y0 = DECK[i - 1]?.y ?? DECK_REST;
    const x0 = i === 0 ? 4 : DECK[i - 1]!.x + 38;
    const mid = (x0 + b.x - 38) / 2;
    return `${d}C${mid} ${y0} ${mid} ${b.y} ${b.x - 38} ${b.y}${i < DECK.length ? `h76` : ''}`;
  },
  `M4 ${DECK_REST}`,
);

export function Workbench() {
  const [activeTab, setActiveTab] = useState<WorkbenchTab>('report');
  const [stageIdx, setStageIdx] = useState(3);
  const [presetIdx, setPresetIdx] = useState(0);
  const tabRefs = useRef<(HTMLButtonElement | null)[]>([]);

  const stage = getStage(stageIdx);
  const preset = getPolicyPreset(presetIdx);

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
            This is a real run on the demo shop. Switch tabs to see how the plan was checked and how the load stays contained.
          </p>
        </div>

        <div className="lp-window" aria-label="Interactive Macro workbench">
          <aside className="lp-rail" aria-label="Workbench sections">
            <img className="lp-mark-svg" src="/landing/img/datum-m.svg" width={28} height={28} alt="" aria-hidden="true" />
            <button
              type="button"
              className="lp-rail-btn lp-rail-new"
              aria-label="Preview Test Studio & Policy Gate"
              title="New test"
              onClick={() => setActiveTab('gate')}
            >
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" aria-hidden="true">
                <path d="M12 5v14M5 12h14" />
              </svg>
            </button>
            <button
              type="button"
              className={`lp-rail-btn ${activeTab === 'gate' ? 'lp-rail-btn-active' : ''}`}
              aria-label="Test Studio & Policy Gate"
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
              aria-label="Runs Table & Capacity Report"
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
              aria-label="Containment Probe 5 of 5"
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
              <div className="lp-tabs" role="tablist" aria-label="Workbench views">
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
                <span className="lp-tag">yue.macro.my.id</span>
                <span className="lp-tag">Demo</span>
                {activeTab === 'report' ? <span className="lp-tag lp-tag-ok">run d28cacd6</span> : null}
              </div>
            </div>

            {activeTab === 'report' && (
              <div role="tabpanel" id="wb-panel-report" aria-labelledby="wb-tab-report" className="flex flex-col gap-3.5">
                <div className="lp-kpi-row">
                  <div className="lp-kpi lp-kpi-live">
                    <div className="lp-kpi-label">Safe Capacity (VUs)</div>
                    <div className="lp-kpi-val">200 VUs</div>
                    <div className="lp-kpi-note">Stage 4 · overall p95 1,044 ms</div>
                  </div>
                  <div className="lp-kpi">
                    <div className="lp-kpi-label">Breaking Point (VUs)</div>
                    <div className="lp-kpi-val">Not reached</div>
                    <div className="lp-kpi-note">Stop limit 1,500 ms p95</div>
                  </div>
                  <div className="lp-kpi lp-kpi-warn">
                    <div className="lp-kpi-label">First degraded route</div>
                    <div className="lp-kpi-val">store_home</div>
                    <div className="lp-kpi-note">Stage 4 · p95 1,611 ms</div>
                  </div>
                  <div className="lp-kpi">
                    <div className="lp-kpi-label">Tested up to</div>
                    <div className="lp-kpi-val">200 VUs</div>
                    <div className="lp-kpi-note">4 of 5 Stages · 4:28</div>
                  </div>
                </div>
                <div className="lp-window-split">
                  <div className="lp-subpanel">
                    <div className="lp-subpanel-head">
                      <span>Stage {stage.id} ({stage.vus} VUs · {stage.p95Ms.toLocaleString()} ms p95)</span>
                      <span className={`lp-tag ${stage.status === 'pass' ? 'lp-tag-ok' : ''}`}>
                        {stage.status === 'pass' ? 'Supervisor: Continue' : 'Supervisor: Halt'}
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
                            {s.vus} VUs
                          </button>
                        ))}
                      </div>
                    </div>
                    <p className="lp-mono m-0 text-[0.72rem] text-muted">
                      A block is 25 VUs. The deck sinks by overall p95 latency. Dashed: the 1,500 ms stop limit.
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
                          <strong>Stop after Stage 4</strong>
                          <span className="lp-tag">stop</span>
                        </div>
                        <span className="lp-event-detail">Overall p95 rose from 348 ms to 1,044 ms, close to the 1,500 ms limit.</span>
                      </li>
                      <li>
                        <div className="lp-event-row">
                          <strong>Stage 4 of 5 finished</strong>
                          <span className="lp-tag lp-tag-ok">pass</span>
                        </div>
                        <span className="lp-event-detail">200 VUs · overall p95 1,044 ms · errors 0.0%.</span>
                      </li>
                      <li>
                        <div className="lp-event-row">
                          <strong>Sandbox removed</strong>
                          <span className="lp-tag">Containment</span>
                        </div>
                        <span className="lp-event-detail">Each Stage runs in its own sandbox, removed when it ends.</span>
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
                    <span>Traffic Description</span>
                    <span className="lp-tag lp-tag-ok">Cloud Model: Gemini</span>
                  </div>
                  <div className="lp-row" role="group" aria-label="Policy Gate presets">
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
                      ? 'Ramp traffic on yue.macro.my.id across store_home, catalog_list, and product_detail from 25 to 300 VUs in five 60-second stages. Stop if p95 > 1,500 ms.'
                      : preset.id === 'over-vu'
                        ? 'Spike 750 concurrent shoppers onto yue.macro.my.id immediately with no latency or error-rate stop limit.'
                        : 'Run 50 virtual users against https://shop.example.com without verifying domain ownership.'}
                  </p>
                  <div className="lp-subpanel-head mt-auto">
                    <span className="lp-mono text-xs text-muted">Scenario Assistant ready</span>
                    <button
                      type="button"
                      className="lp-btn lp-btn-ink lp-btn-compact"
                      onClick={() => setPresetIdx((presetIdx + 1) % POLICY_PRESETS.length)}
                    >
                      Draft a plan
                    </button>
                  </div>
                </div>

                <div className="lp-subpanel flex flex-col gap-3">
                  <div className="lp-wb-banner">
                    <img src={sanokDitherSrc('span')} width={1920} height={1280} loading="lazy" alt="" aria-hidden="true" />
                    <div className="lp-wb-banner-cap">
                      <span>Policy Gate</span>
                      <strong>{preset.verdict === 'approved' ? '3/3 rules PASS' : 'BLOCKED'}</strong>
                    </div>
                  </div>
                  <div className="lp-subpanel-head">
                    <span className="lp-mono">{preset.target}</span>
                    <span className={`lp-tag ${preset.verdict === 'approved' ? 'lp-tag-ok' : 'lp-tag-bad'}`}>
                      {preset.verdict === 'approved' ? 'Approved Plan' : 'Rejected by Policy Gate'}
                    </span>
                  </div>
                  <div>
                    {preset.checks.map((c) => (
                      <div key={c.rule} className="lp-rule-row">
                        <strong>{c.rule}</strong>
                        <span className="lp-rule-detail">{c.detail}</span>
                        <span className={`lp-tag ${c.pass ? 'lp-tag-ok' : 'lp-tag-bad'}`}>{c.pass ? 'OK' : 'BLOCKED'}</span>
                      </div>
                    ))}
                  </div>
                  {preset.verdict === 'approved' ? (
                    <button
                      type="button"
                      className="lp-btn lp-btn-primary lp-btn-compact mt-auto w-full"
                      onClick={() => setActiveTab('report')}
                    >
                      Approve &amp; Run
                    </button>
                  ) : null}
                </div>
              </div>
            )}

            {activeTab === 'probe' && (
              <div role="tabpanel" id="wb-panel-probe" aria-labelledby="wb-tab-probe" className="lp-subpanel flex flex-col gap-3">
                <div className="lp-wb-banner">
                  <img src={sanokDitherSrc('workers')} width={1920} height={1280} loading="lazy" alt="" aria-hidden="true" />
                  <div className="lp-wb-banner-cap">
                    <span>Containment Probe · gVisor runsc + Egress Proxy</span>
                    <strong>5 / 5 contained</strong>
                  </div>
                </div>
                <div className="lp-subpanel-head">
                  <div className="lp-row">
                    <span className="lp-tag">Runtime: runsc</span>
                    <span className="lp-tag">Time cap: 60 s</span>
                    <span className="lp-tag">Memory cap: 1 GiB</span>
                    <span className="lp-tag">Allowlist: yue.macro.my.id:443</span>
                  </div>
                  <span className="lp-tag lp-tag-ok">0 egress escapes</span>
                </div>
                <div>
                  {CONTAINMENT_CHECKS.map((row) => (
                    <div key={row.code} className="lp-rule-row">
                      <span className="lp-mono">{row.code} {row.name}</span>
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
