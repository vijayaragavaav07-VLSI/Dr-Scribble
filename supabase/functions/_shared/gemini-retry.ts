// Shared bounded retry helper for Gemini API calls in Supabase Edge Functions.
// Compatible with both Deno (Supabase Edge Runtime) and Node test runner.

export const FRIENDLY_AI_BUSY_MESSAGE =
  'AI service is temporarily busy. Please try again in a few minutes.';

export const TRANSIENT_GEMINI_STATUSES = new Set([429, 500, 502, 503, 504]);

export interface GeminiRetryOptions {
  endpoint: string;
  apiKey: string;
  body: string;
  maxRetries?: number;
  baseDelayMs?: number;
  maxDelayMs?: number;
  fetchImpl?: typeof fetch;
  sleepImpl?: (ms: number) => Promise<void>;
  randomImpl?: () => number;
}

export interface GeminiRetryResult {
  response: Response | null;
  attempts: number;
  exhaustedTransient: boolean;
  lastStatus: number | null;
  networkError: boolean;
}

function defaultSleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/**
 * Parses an HTTP Retry-After header (seconds or HTTP-date) into milliseconds,
 * clamped to [0, maxDelayMs]. Returns null if missing or invalid.
 */
export function parseRetryAfterMs(
  headerValue: string | null,
  maxDelayMs = 4000,
  nowMs = Date.now()
): number | null {
  if (!headerValue) return null;
  const trimmed = headerValue.trim();
  if (!trimmed) return null;

  const seconds = Number(trimmed);
  if (Number.isFinite(seconds) && seconds >= 0) {
    return Math.min(Math.round(seconds * 1000), maxDelayMs);
  }

  const parsedDate = Date.parse(trimmed);
  if (Number.isFinite(parsedDate)) {
    const delta = parsedDate - nowMs;
    return delta > 0 ? Math.min(delta, maxDelayMs) : 0;
  }

  return null;
}

export function computeBackoffDelayMs(
  retryIndex: number,
  baseDelayMs: number,
  maxDelayMs: number,
  retryAfterHeader: string | null,
  randomValue = Math.random()
): number {
  const retryAfterMs = parseRetryAfterMs(retryAfterHeader, maxDelayMs);
  if (retryAfterMs !== null) {
    return retryAfterMs;
  }

  const expDelay = Math.min(baseDelayMs * 2 ** retryIndex, maxDelayMs);
  const jitter = Math.round(expDelay * 0.25 * Math.max(0, Math.min(1, randomValue)));
  return Math.min(expDelay + jitter, maxDelayMs);
}

/**
 * Calls Gemini with bounded exponential backoff on transient HTTP statuses
 * (429, 500, 502, 503, 504) and transient network failures.
 * Never retries non-transient client errors (400, 401, 403, 404).
 */
export async function fetchGeminiWithRetry(
  options: GeminiRetryOptions
): Promise<GeminiRetryResult> {
  const maxRetries = Math.max(0, Math.min(options.maxRetries ?? 2, 4));
  const baseDelayMs = options.baseDelayMs ?? 800;
  const maxDelayMs = options.maxDelayMs ?? 4000;
  const fetchFn = options.fetchImpl ?? fetch;
  const sleepFn = options.sleepImpl ?? defaultSleep;
  const randomFn = options.randomImpl ?? Math.random;

  let attempts = 0;
  let lastResponse: Response | null = null;
  let lastStatus: number | null = null;
  let networkError = false;

  for (let i = 0; i <= maxRetries; i += 1) {
    attempts += 1;
    networkError = false;

    try {
      const res = await fetchFn(options.endpoint, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-goog-api-key': options.apiKey,
        },
        body: options.body,
      });

      lastResponse = res;
      lastStatus = res.status;

      if (res.ok || !TRANSIENT_GEMINI_STATUSES.has(res.status)) {
        return {
          response: res,
          attempts,
          exhaustedTransient: false,
          lastStatus: res.status,
          networkError: false,
        };
      }

      if (i < maxRetries) {
        const delayMs = computeBackoffDelayMs(
          i,
          baseDelayMs,
          maxDelayMs,
          res.headers?.get('Retry-After') ?? null,
          randomFn()
        );
        // Drain body before retrying so connections are released cleanly
        await res.text().catch(() => '');
        await sleepFn(delayMs);
      }
    } catch {
      networkError = true;
      lastResponse = null;

      if (i < maxRetries) {
        const delayMs = computeBackoffDelayMs(
          i,
          baseDelayMs,
          maxDelayMs,
          null,
          randomFn()
        );
        await sleepFn(delayMs);
      }
    }
  }

  return {
    response: lastResponse,
    attempts,
    exhaustedTransient: true,
    lastStatus,
    networkError,
  };
}
