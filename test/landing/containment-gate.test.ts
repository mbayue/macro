import { describe, expect, test } from 'bun:test';
import { home, select } from './helpers.ts';

describe('home page deterministic pipeline', () => {
  const PIPELINE = 'section#vd-pipeline';

  test('lists all 4 deterministic execution nodes with the rule check selected by default', async () => {
    const h2 = await select(home, `${PIPELINE} h2`);
    expect(h2.map((h) => h.text)).toEqual(['How Macro keeps every test safe']);

    const nodes = await select(home, `${PIPELINE} button.lp-node`);
    expect(nodes.length).toBe(4);
    expect(nodes.map((n) => n.attrs.get('aria-pressed'))).toEqual(['false', 'true', 'false', 'false']);

    const section = (await select(home, PIPELINE))[0]?.text ?? '';
    for (const label of ['You describe it', 'Rules check it', 'It runs in a sandbox', 'You get the answer']) {
      expect(section).toContain(label);
    }
    expect(section).toContain('You approve every test');
  });
});
