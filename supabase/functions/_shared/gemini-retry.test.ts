import assert from 'node:assert/strict';
import test from 'node:test';

import {
  computeBackoffDelayMs,
  fetchGeminiWithRetry,
  FRIENDLY_AI_BUSY_MESSAGE,
  parseRetryAfterMs,
} from './gemini-retry.ts';

test('parseRetryAfterMs parses seconds and clamps to maxDelayMs', () => {
  assert.equal(parseRetryAfterMs('2', 4000), 2000);
  assert.equal(parseRetryAfterMs('10', 4000), 4000);
  assert.equal(parseRetryAfterMs('0', 4000), 0);
  assert.equal(parseRetryAfterMs('invalid', 4000), null);
  assert.equal(parseRetryAfterMs(null, 4000), null);
});

test('computeBackoffDelayMs prefers Retry-After over exponential backoff', () => {
  assert.equal(computeBackoffDelayMs(0, 800, 4000, '3', 0.5), 3000);
  assert.equal(computeBackoffDelayMs(0, 800, 4000, null, 0), 800);
  assert.equal(computeBackoffDelayMs(1, 800, 4000, null, 0), 1600);
});

test('fetchGeminiWithRetry succeeds immediately on 200 without sleeping', async () => {
  const sleeps: number[] = [];
  let calls = 0;

  const result = await fetchGeminiWithRetry({
    endpoint: 'https://example.test/gemini',
    apiKey: 'test-key',
    body: '{}',
    fetchImpl: async () => {
      calls += 1;
      return new Response(JSON.stringify({ ok: true }), { status: 200 });
    },
    sleepImpl: async (ms) => {
      sleeps.push(ms);
    },
  });

  assert.equal(calls, 1);
  assert.equal(result.attempts, 1);
  assert.equal(result.exhaustedTransient, false);
  assert.equal(result.response?.status, 200);
  assert.deepEqual(sleeps, []);
});

test('fetchGeminiWithRetry recovers after transient 503s with bounded backoff', async () => {
  const sleeps: number[] = [];
  const statuses = [503, 503, 200];
  let idx = 0;

  const result = await fetchGeminiWithRetry({
    endpoint: 'https://example.test/gemini',
    apiKey: 'test-key',
    body: '{}',
    maxRetries: 2,
    baseDelayMs: 500,
    maxDelayMs: 4000,
    randomImpl: () => 0,
    fetchImpl: async () => {
      const status = statuses[idx++] ?? 200;
      return new Response('high demand', { status });
    },
    sleepImpl: async (ms) => {
      sleeps.push(ms);
    },
  });

  assert.equal(result.attempts, 3);
  assert.equal(result.exhaustedTransient, false);
  assert.equal(result.response?.status, 200);
  assert.deepEqual(sleeps, [500, 1000]);
});

test('fetchGeminiWithRetry respects Retry-After header on 429 and recovers', async () => {
  const sleeps: number[] = [];
  let idx = 0;

  const result = await fetchGeminiWithRetry({
    endpoint: 'https://example.test/gemini',
    apiKey: 'test-key',
    body: '{}',
    maxRetries: 2,
    baseDelayMs: 500,
    maxDelayMs: 4000,
    fetchImpl: async () => {
      idx += 1;
      if (idx === 1) {
        return new Response('rate limited', {
          status: 429,
          headers: { 'Retry-After': '2' },
        });
      }
      return new Response('ok', { status: 200 });
    },
    sleepImpl: async (ms) => {
      sleeps.push(ms);
    },
  });

  assert.equal(result.attempts, 2);
  assert.equal(result.exhaustedTransient, false);
  assert.equal(result.response?.status, 200);
  assert.deepEqual(sleeps, [2000]);
});

test('fetchGeminiWithRetry returns exhaustedTransient when all retries fail with 503', async () => {
  const sleeps: number[] = [];

  const result = await fetchGeminiWithRetry({
    endpoint: 'https://example.test/gemini',
    apiKey: 'test-key',
    body: '{}',
    maxRetries: 2,
    baseDelayMs: 400,
    maxDelayMs: 4000,
    randomImpl: () => 0,
    fetchImpl: async () => new Response('unavailable', { status: 503 }),
    sleepImpl: async (ms) => {
      sleeps.push(ms);
    },
  });

  assert.equal(result.attempts, 3);
  assert.equal(result.exhaustedTransient, true);
  assert.equal(result.lastStatus, 503);
  assert.deepEqual(sleeps, [400, 800]);
  assert.equal(
    FRIENDLY_AI_BUSY_MESSAGE,
    'AI service is temporarily busy. Please try again in a few minutes.'
  );
});

test('fetchGeminiWithRetry recovers from transient network throw then 500', async () => {
  const sleeps: number[] = [];
  let idx = 0;

  const result = await fetchGeminiWithRetry({
    endpoint: 'https://example.test/gemini',
    apiKey: 'test-key',
    body: '{}',
    maxRetries: 2,
    baseDelayMs: 300,
    maxDelayMs: 4000,
    randomImpl: () => 0,
    fetchImpl: async () => {
      idx += 1;
      if (idx === 1) throw new Error('ECONNRESET');
      if (idx === 2) return new Response('err', { status: 500 });
      return new Response('ok', { status: 200 });
    },
    sleepImpl: async (ms) => {
      sleeps.push(ms);
    },
  });

  assert.equal(result.attempts, 3);
  assert.equal(result.exhaustedTransient, false);
  assert.equal(result.response?.status, 200);
  assert.deepEqual(sleeps, [300, 600]);
});

test('fetchGeminiWithRetry does not retry non-transient 400 or 404 errors', async () => {
  const sleeps: number[] = [];
  let calls = 0;

  const result = await fetchGeminiWithRetry({
    endpoint: 'https://example.test/gemini',
    apiKey: 'test-key',
    body: '{}',
    maxRetries: 2,
    fetchImpl: async () => {
      calls += 1;
      return new Response('bad request', { status: 400 });
    },
    sleepImpl: async (ms) => {
      sleeps.push(ms);
    },
  });

  assert.equal(calls, 1);
  assert.equal(result.attempts, 1);
  assert.equal(result.exhaustedTransient, false);
  assert.equal(result.response?.status, 400);
  assert.deepEqual(sleeps, []);
});
