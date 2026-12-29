/**
 * Beat 1: the hero (static HTML). A real bridge load test, Bayer-dithered like the rest of the page,
 * is the whole argument: the copy sits in the sky and the trucks stay clear of it. Light and dark plates
 * switch in CSS, so neither theme flashes. Only the theme toggle is hydrated.
 */
import { Island } from '../islands.tsx';
import { SANOK_AUTHOR, SANOK_LICENCE, SANOK_PHOTOS, sanokDitherSrc, TRUCKS_DARK_SRC } from '../sanok.ts';

const TRUCKS = SANOK_PHOTOS.find((p) => p.name === 'trucks')!;

export function Hero() {
  return (
    <section className="lp-hero">
      <img className="lp-hero-plate lp-atmo-bg-light" src={sanokDitherSrc('trucks')} width={1280} height={853} fetchPriority="high" alt={TRUCKS.alt} />
      <img className="lp-hero-plate lp-atmo-bg-dark" src={TRUCKS_DARK_SRC} width={1280} height={853} fetchPriority="high" alt={TRUCKS.alt} />
      <div className="lp-hero-sky" aria-hidden="true" />

      <header className="lp-container lp-hero-nav" aria-label="Site">
        <a className="lp-brand" href="#top">
          <img className="lp-mark-svg" src="/landing/img/datum-m.svg" width={28} height={28} alt="" aria-hidden="true" />
          <span>Macro</span>
        </a>
        <nav className="lp-nav-links" aria-label="Primary">
          <a href="#vd-pipeline">How it works</a>
          <a href="#vd-proof">Proof</a>
          <a href="#vd-limits">Limits</a>
          <a href="#vd-faq">FAQ</a>
        </nav>
        <div className="lp-row">
          <Island name="theme" />
          <a className="lp-btn lp-btn-ink lp-btn-compact" href="/app/">
            Open Test Studio
          </a>
        </div>
      </header>

      <div className="lp-container lp-hero-copy" id="hero-content" tabIndex={-1}>
        <h1 className="lp-hero-title">Test the load before launch day</h1>
        <div className="lp-hero-side">
          <p className="lp-hero-lead">
            Engineers parked loaded trucks on this new bridge to test it. Macro does the same for your site: describe the crowd you expect, and see how many people it can take.
          </p>
          <div className="lp-hero-actions">
            <a className="lp-btn lp-btn-primary" href="/app/">Try the demo shop</a>
            <a className="lp-hero-own" href="/app/#/domains">Test your own site</a>
          </div>
        </div>
      </div>

      <div className="lp-hero-caption">
        <div className="lp-container">
          <span>Load test of the new bridge in Sanok, Poland</span>
          <span>
            <a href={TRUCKS.source} target="_blank" rel="noopener noreferrer">Photo</a> by {SANOK_AUTHOR},{' '}
            <a href={SANOK_LICENCE.url} target="_blank" rel="noopener noreferrer">{SANOK_LICENCE.name}</a>
          </span>
        </div>
      </div>
    </section>
  );
}
