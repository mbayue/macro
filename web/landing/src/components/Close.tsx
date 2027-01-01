/**
 * Beat 5: Atmospheric Closing CTA (static HTML, zero JS).
 * Uses zero-flash CSS-switched backdrops (the Sanok workers plate, one grade per theme).
 */
import { sanokDitherSrc, WORKERS_DARK_SRC } from '../sanok.ts';

export function Close() {
  return (
    <section className="lp-atmo lp-sec-tight">
      <img className="lp-atmo-bg lp-atmo-bg-light" src={sanokDitherSrc('workers')} width={1920} height={1280} loading="lazy" alt="" aria-hidden="true" />
      <img className="lp-atmo-bg lp-atmo-bg-dark" src={WORKERS_DARK_SRC} width={1280} height={853} loading="lazy" alt="" aria-hidden="true" />
      <div className="lp-scrim" aria-hidden="true" />

      <div className="lp-container lp-close-box" data-reveal>
        <div className="lp-stage-band" aria-hidden="true">
          <span /><span /><span /><span />
        </div>
        <h2 className="lp-h2">Know your limit before launch day</h2>
        <p className="lp-lead lp-hero-lead">
          Try a test on our demo shop, or verify your own site and test that.
        </p>
        <div className="lp-cta-row">
          <a className="lp-btn lp-btn-primary" href="/app/">Open Test Studio</a>
          <a className="lp-btn lp-btn-secondary" href="/app/#/probe">Run Containment Probe</a>
        </div>
      </div>
    </section>
  );
}
