import { describe, expect, test } from 'bun:test';
import { decode, home } from './helpers.ts';

describe('home page wording (GLOSSARY.md)', () => {
  /** Visible text of the home page, without the h1 (a sentence). */
  async function prose(html: string): Promise<string> {
    const out = await new HTMLRewriter()
      .on('h1, script', { element: (el) => void el.remove() })
      .transform(new Response(html))
      .text();
    return decode(out.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' '));
  }

  test.each([
    'Test Studio', 'Runs Table', 'Run Compare', 'Capacity Report', 'Containment Probe', 'Approve & Run',
  ])('writes the glossary term "%s" in its glossary case', async (term) => {
    const text = await prose(home);
    const pattern = new RegExp(`\\b${term.replace(/[&]/g, '(?:&|and)').replace(/ /g, '\\s+')}s?\\b`, 'gi');
    const wrong = (text.match(pattern) ?? []).filter((m) => !m.startsWith(term));
    expect(wrong).toEqual([]);
  });

  /** Words only the people who build Macro use. The app and the docs may; the home page explains instead. */
  test.each([
    'VUs?', 'p9[05]', 'egress', 'allowlist', 'deterministic', 'first degraded', 'thresholds?', 'inference', 'hybrid', 'cloud fallback',
    'on-device model', 'scenario assistant', 'number guard', 'origin', 'supervisor', 'hash', 'store_home',
  ])('keeps the builders\' word "%s" off the page', async (word) => {
    expect((await prose(home)).match(new RegExp(`\\b${word}\\b`, 'gi')) ?? []).toEqual([]);
  });
});
