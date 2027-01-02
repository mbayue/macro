import { describe, expect, test } from 'bun:test';
import { InferenceClient } from '../src/agents/inference.ts';
import type { ApiErrorBody } from '../src/api-types.ts';
import { createApp } from '../src/server.ts';
import type { RunStarter } from '../src/server.ts';
import { Store } from '../src/store/db.ts';
import { asFetch, testConfig } from './arb-agents.ts';

const controller: RunStarter = { start: () => {}, stop: () => false, isRunning: () => false };

describe('a plan the AI could not draft', () => {
  test.each([
    // The real planner, with every model request failing.
    ['the model cannot be reached', undefined],
    ['the planner throws', () => Promise.reject(new Error('boom'))],
  ])('reaches the browser with its own message when %s', async (_name, planner) => {
    const store = new Store(':memory:');
    const config = testConfig();
    const app = createApp({
      store,
      config,
      verifyTurnstile: () => Promise.resolve({ ok: true }),
      client: new InferenceClient({ config: config.inference, store, fetchImpl: asFetch(() => Promise.reject(new Error('no'))) }),
      ...(planner !== undefined ? { planner } : {}),
      runController: controller,
      probeController: controller,
      log: () => {},
    });
    const res = await app.fetch(
      new Request('http://macro.test/api/plan', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ trafficEvent: 'Two hundred people open the shop at noon.', turnstileToken: 't' }),
      }),
    );
    // Cloudflare replaces the body of a 502 or 504 with its own, so the reader would never see our message.
    expect(res.status).toBe(503);
    expect(((await res.json()) as ApiErrorBody).error).toEqual({
      code: 'planning_failed',
      message: 'The AI could not draft a usable plan. Please try again.',
    });
  });
});