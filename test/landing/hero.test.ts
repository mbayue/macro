import { describe, expect, test } from 'bun:test';
import { home, href, select } from './helpers.ts';

describe('home page hero & workbench', () => {
  test('renders the site header with section links, theme toggle, and Open Test Studio', async () => {
    const header = await select(home, 'header[aria-label="Site"]');
    expect(header.length).toBe(1);
    const navAnchors = (await select(home, 'header nav[aria-label="Primary"] a')).map((a) => [a.text, href(a)]);
    expect(navAnchors).toEqual([
      ['How it works', '#vd-pipeline'],
      ['Proof', '#vd-proof'],
      ['Limits', '#vd-limits'],
      ['FAQ', '#vd-faq'],
    ]);
    expect((await select(home, 'header button[aria-label="Dark mode"][data-theme-toggle]')).length).toBe(1);
    const studio = (await select(home, 'header a')).find((a) => href(a) === '/app/');
    expect(studio?.text).toBe('Open Test Studio');
  });

  test('renders the H1 with the demo and own-site actions', async () => {
    const h1 = await select(home, 'h1');
    expect(h1.map((h) => h.text)).toEqual(['Test the load before launch day']);
    const actions = (await select(home, '#hero-content a')).map((a) => [a.text, href(a)]);
    expect(actions).toEqual([
      ['Try the demo shop', '/app/'],
      ['Test your own site', '/app/#/domains'],
    ]);
  });

  test('renders the dithered trucks plate for both themes, described and credited in place', async () => {
    for (const [theme, src] of [
      ['light', '/landing/img/dither/sanok-trucks.webp'],
      ['dark', '/landing/img/dither/sanok-trucks-dark.webp'],
    ] as const) {
      const plate = await select(home, `.lp-hero img.lp-atmo-bg-${theme}`);
      expect(plate.map((i) => i.attrs.get('src'))).toEqual([src]);
      expect(plate[0]?.attrs.get('alt')).toContain('bridge in Sanok');
    }
    const caption = await select(home, '.lp-hero-caption');
    expect(caption[0]?.text).toContain('Marsilar');
    const links = (await select(home, '.lp-hero-caption a')).map(href);
    expect(links).toContain('https://commons.wikimedia.org/w/index.php?curid=192922595');
    expect(links).toContain('https://creativecommons.org/licenses/by-sa/4.0/');
  });

  test('renders the 3-tab workbench with clickable rail buttons and real d28cacd6 Safe Capacity data', async () => {
    const tabs = (await select(home, '[role="tablist"] [role="tab"]')).map((t) => [
      t.text,
      t.attrs.get('aria-selected'),
      t.attrs.get('aria-controls'),
    ]);
    expect(tabs).toEqual([
      ['Capacity Report', 'true', 'wb-panel-report'],
      ['Test Studio', 'false', 'wb-panel-gate'],
      ['Containment Probe', 'false', 'wb-panel-probe'],
    ]);
    const panel = await select(home, '[role="tabpanel"]#wb-panel-report[aria-labelledby="wb-tab-report"]');
    expect(panel.length).toBe(1);
    const railButtons = await select(home, 'aside[aria-label="Example sections"] button[aria-pressed]');
    expect((await select(home, 'aside[aria-label="Example sections"] a')).map(href)).toEqual(['/app/']);
    expect(railButtons.length).toBe(3);

    const workbench = (await select(home, '[aria-label="Example of a finished test"]'))[0]?.text ?? '';
    expect((await select(home, '#vd-workbench a')).map(href)).toContain('/app/#/run/d28cacd6-a637-4306-8484-3413df15e47c');
    expect(workbench).toContain('run d28cacd6');
    expect(workbench).toContain('First route over a limit');
    expect(workbench).toMatch(/300 not\srun/);
    expect(workbench).toMatch(/Safe capacity\s*200 users/);
    expect(workbench).toContain('response time 1,044 ms');
    expect(workbench).toMatch(/Breaking point\s*Not reached/);
    expect(workbench).toContain('Overall, stayed under 1,500 ms');
    expect(workbench).toContain('4 of 5 stages');
  });

  test('keeps a skip link bypassing the nav header to #hero-content inside main', async () => {
    const skip = (await select(home, 'a')).find((a) => a.text === 'Skip to content');
    expect(skip && href(skip)).toBe('#hero-content');
    expect((await select(home, 'main #hero-content')).length).toBe(1);
  });
});
