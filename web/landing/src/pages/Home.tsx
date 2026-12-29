import { Close } from '../components/Close.tsx';
import { Hero } from '../components/Hero.tsx';
import { LimitsFaq } from '../components/LimitsFaq.tsx';
import { SiteFooter } from '../components/SiteFooter.tsx';
import { Island } from '../islands.tsx';

/**
 * The home page, prerendered at build time. Workbench, Pipeline and SanokProof
 * hydrate as islands (islands.tsx); Hero, LimitsFaq, Close and SiteFooter stay static HTML.
 */
export function Home() {
  return (
    <>
      <a className="skip-link" href="#hero-content">
        Skip to content
      </a>
      <main id="top">
        <Hero />
        <Island name="workbench" />
        <Island name="pipeline" />
        <Island name="proof" />
        <LimitsFaq />
        <Close />
      </main>
      <SiteFooter />
    </>
  );
}
