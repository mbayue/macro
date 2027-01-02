/**
 * Beat 3: Sanok Bridge Analogy (4 Bayer-dithered plates) + Hybrid Inference, Number Guard,
 * and real per-route p95 breakdown from run d28cacd6 (hydrated island).
 */
import { useState } from 'react';
import { getStage, SAMPLE_STAGES } from '../data.ts';
import { sanokDitherSrc } from '../sanok.ts';

const SANOK_PLATES = [
  {
    name: 'trucks' as const,
    stage: '01 / Load in steps',
    title: 'Trucks on the deck',
    caption: 'Loaded test trucks parked nose to tail across the Sanok bridge span, adding weight one step at a time.',
  },
  {
    name: 'span' as const,
    stage: '02 / Plan checked first',
    title: 'Engineers under the pylon',
    caption: 'Engineers in hard hats stand under the bridge pylon during the test. Macro also checks every plan before any load is sent.',
  },
  {
    name: 'static' as const,
    stage: '03 / Measured, never invented',
    title: 'Reading the instruments',
    caption: 'Engineers read their instruments on the bridge deck beside a loaded truck. Macro also reports only what it measured.',
  },
  {
    name: 'workers' as const,
    stage: '04 / Kept at a safe distance',
    title: 'Workers by the river railing',
    caption: 'The crew stands by the riverside railing while the bridge is under load. Macro’s tests are also fenced in: they can reach only the site you chose.',
  },
] as const;

export function SanokProof() {
  const [plateIdx, setPlateIdx] = useState(2);
  const [stageIdx, setStageIdx] = useState(2);

  const activePlate = SANOK_PLATES[plateIdx] ?? SANOK_PLATES[2];
  const stage = getStage(stageIdx);

  return (
    <section className="lp-sec lp-sec-bordered" id="vd-proof">
      <div className="lp-container lp-split-5-7">
        <div data-reveal>
          <figure className="lp-plate">
            <img src={sanokDitherSrc(activePlate.name)} width={1920} height={1280} loading="lazy" alt={activePlate.caption} />
            <figcaption className="lp-mono">
              <strong>{activePlate.stage} · {activePlate.title}:</strong> {activePlate.caption}
            </figcaption>
          </figure>

          <div className="lp-photo-strip" role="group" aria-label="Sanok bridge load-test photographs">
            {SANOK_PLATES.map((p, idx) => (
              <button
                key={p.name}
                type="button"
                className="lp-photo-thumb"
                aria-pressed={idx === plateIdx}
                onClick={() => setPlateIdx(idx)}
              >
                <img src={sanokDitherSrc(p.name)} width={300} height={200} loading="lazy" alt="" aria-hidden="true" />
                <span className="lp-mono">{p.title}</span>
              </button>
            ))}
          </div>
        </div>

        <div data-reveal data-i="1">
          <h2 className="lp-h2">The AI explains. The numbers are measured.</h2>
          <p className="lp-lead mt-3">
            Every result in a report is measured by the test itself, like a gauge on the bridge. The AI drafts your plan and explains the result in words. If its explanation uses a number the test did not measure, Macro holds it back.
          </p>

          <div className="lp-quote-box mt-5">
            <p>
              In a real run, our demo shop handled <span className="lp-num-chip">200 users</span> at once: 95% of requests were answered within{' '}
              <span className="lp-num-chip">1,044 ms</span>, under the <span className="lp-num-chip">1,500 ms</span> limit. The home page struggled first, at{' '}
              <span className="lp-num-chip">1,611 ms</span>. Macro stopped before trying 300 users, so this run did not find the breaking point.
            </p>
            <div className="mt-3">
              <span className="lp-tag lp-tag-ok">Figures from run d28cacd6</span>
            </div>
          </div>

          <div className="lp-subpanel mt-5">
            <div className="lp-subpanel-head">
              <span>Response time per page at {stage.vus} users</span>
              <div className="lp-mini-stages" role="group" aria-label="Number of users">
                {SAMPLE_STAGES.map((s, idx) => (
                  <button
                    key={s.id}
                    type="button"
                    className="lp-mini-btn lp-mono"
                    aria-pressed={idx === stageIdx}
                    onClick={() => {
                      setStageIdx(idx);
                      setPlateIdx(idx);
                    }}
                  >
                    {s.vus}
                  </button>
                ))}
              </div>
            </div>
            <ul className="lp-kv-list lp-mono">
              {stage.routes.map((r) => (
                <li key={r.name}>
                  <span>{r.name}</span>
                  <strong className={r.p95Ms > 1500 ? 'text-warn' : ''}>{r.p95Ms.toLocaleString()} ms</strong>
                </li>
              ))}
            </ul>
            <p className="lp-mono text-[13px] text-muted">{stage.supervisorNote}</p>
          </div>
        </div>
      </div>
    </section>
  );
}
