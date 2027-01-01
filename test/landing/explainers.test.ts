import { describe, expect, test } from 'bun:test';
import { decode, home, select } from './helpers.ts';

describe('home page Sanok proof', () => {
  const PROOF = 'section#vd-proof';

  test('renders the 4 Bayer-dithered Sanok bridge plates with static test selected by default', async () => {
    const h2 = await select(home, `${PROOF} h2`);
    expect(h2.map((h) => h.text)).toEqual(['The AI explains. The numbers are measured.']);

    const thumbs = await select(home, `${PROOF} button.lp-photo-thumb`);
    expect(thumbs.length).toBe(4);
    expect(thumbs.map((t) => t.attrs.get('aria-pressed'))).toEqual(['false', 'false', 'true', 'false']);

    const plate = (await select(home, `${PROOF} figure.lp-plate img`))[0];
    expect(plate?.attrs.get('src')).toBe('/landing/img/dither/sanok-static.webp');
  });

  test('cites the real run d28cacd6 and its response time per page', async () => {
    const text = decode((await select(home, PROOF))[0]?.text ?? '');
    expect(text).toContain('d28cacd6');
    expect(text).toContain('Home page');
    expect(text).toContain('910 ms');
    expect(text).toContain('Catalog');
    expect(text).toContain('226 ms');
    expect(text).toContain('Product page');
    expect(text).toContain('138 ms');
  });
});
