// Supabase Edge Function: extract-prescription
// Requires an authenticated Supabase user JWT and securely calls Google Gemini
// using GEMINI_API_KEY from Supabase Edge Function Secrets.

import { createClient } from 'jsr:@supabase/supabase-js@2';

const FRIENDLY_AI_BUSY_MESSAGE =
  'AI service is temporarily busy. Please try again in a few minutes.';

const TRANSIENT_GEMINI_STATUSES = new Set([429, 500, 502, 503, 504]);

interface GeminiRetryOptions {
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

interface GeminiRetryResult {
  response: Response | null;
  attempts: number;
  exhaustedTransient: boolean;
  lastStatus: number | null;
  networkError: boolean;
}

function defaultSleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function parseRetryAfterMs(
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

function computeBackoffDelayMs(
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

async function fetchGeminiWithRetry(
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

const ALLOWED_MIME_TYPES = new Set([
  'image/jpeg',
  'image/jpg',
  'image/png',
  'image/webp',
]);

// Max 8 MB decoded image size
const MAX_IMAGE_BYTES = 8 * 1024 * 1024;

// Per-user rate limit (per Edge Function instance)
const RATE_WINDOW_MS = 60_000;
const MAX_REQUESTS_PER_WINDOW = 12;
const userRateMap = new Map<string, { count: number; resetAt: number }>();

const CORS_HEADERS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers':
    'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      ...CORS_HEADERS,
      'Content-Type': 'application/json',
    },
  });
}

function sanitizeDiagnosticText(input: string): string {
  return input
    .replace(/AIza[0-9A-Za-z_-]+/g, '[REDACTED_KEY]')
    .replace(/Bearer\s+[A-Za-z0-9._-]+/gi, 'Bearer [REDACTED]')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 240);
}

function classifyGeminiHttpError(
  status: number,
  message: string,
  apiStatus?: string
): string {
  const lower = message.toLowerCase();
  if (
    status === 401 ||
    status === 403 ||
    lower.includes('api key') ||
    lower.includes('permission_denied')
  ) {
    return 'INVALID_API_KEY';
  }
  if (
    status === 404 ||
    apiStatus === 'NOT_FOUND' ||
    lower.includes('not found')
  ) {
    return 'MODEL_NOT_FOUND';
  }
  if (status === 429 || apiStatus === 'RESOURCE_EXHAUSTED') {
    return 'QUOTA_EXCEEDED';
  }
  if (status === 400 || apiStatus === 'INVALID_ARGUMENT') {
    return 'INVALID_REQUEST';
  }
  return 'GEMINI_API_ERROR';
}

function checkRateLimit(userId: string): boolean {
  const now = Date.now();
  const entry = userRateMap.get(userId);
  if (!entry || now > entry.resetAt) {
    userRateMap.set(userId, { count: 1, resetAt: now + RATE_WINDOW_MS });
    return true;
  }
  if (entry.count >= MAX_REQUESTS_PER_WINDOW) {
    return false;
  }
  entry.count += 1;
  return true;
}

const RESPONSE_SCHEMA = {
  type: 'OBJECT',
  properties: {
    prescriptionDate: { type: 'STRING', nullable: true },
    patientName: { type: 'STRING', nullable: true },
    doctorName: { type: 'STRING', nullable: true },
    hospitalName: { type: 'STRING', nullable: true },
    additionalNotes: { type: 'STRING', nullable: true },
    fieldConfidence: {
      type: 'OBJECT',
      properties: {
        prescriptionDate: { type: 'STRING', enum: ['high', 'medium', 'low'] },
        patientName: { type: 'STRING', enum: ['high', 'medium', 'low'] },
        doctorName: { type: 'STRING', enum: ['high', 'medium', 'low'] },
      },
    },
    medicines: {
      type: 'ARRAY',
      items: {
        type: 'OBJECT',
        properties: {
          medicineName: { type: 'STRING', nullable: true },
          brandName: { type: 'STRING', nullable: true },
          strength: { type: 'STRING', nullable: true },
          dosage: { type: 'STRING', nullable: true },
          frequency: { type: 'STRING', nullable: true },
          duration: { type: 'STRING', nullable: true },
          route: { type: 'STRING', nullable: true },
          instructions: { type: 'STRING', nullable: true },
          confidence: { type: 'STRING', enum: ['high', 'medium', 'low'] },
          fieldConfidence: {
            type: 'OBJECT',
            properties: {
              medicineName: { type: 'STRING', enum: ['high', 'medium', 'low'] },
              strength: { type: 'STRING', enum: ['high', 'medium', 'low'] },
              dosage: { type: 'STRING', enum: ['high', 'medium', 'low'] },
              frequency: { type: 'STRING', enum: ['high', 'medium', 'low'] },
              duration: { type: 'STRING', enum: ['high', 'medium', 'low'] },
            },
          },
        },
        required: ['medicineName', 'confidence'],
      },
    },
  },
  required: ['medicines'],
};

const SYSTEM_PROMPT = `You are a medical document OCR assistant for CareShield AI.
Your ONLY job is to transcribe visible text from the prescription image into structured JSON.

STRICT SAFETY RULES:
1. NEVER invent, guess, or autocomplete medicine names, strengths, dosages, or frequencies.
2. If handwriting or text is blurry, cut off, or ambiguous, set that field to null and set its confidence to "low".
3. Do NOT prescribe medicine, recommend dosage changes, or give medical advice.
4. For each medicine visible on the prescription, extract:
   - medicineName (generic or written name, or null if unreadable)
   - brandName (if explicitly written, else null)
   - strength (e.g., "500 mg", "10 ml", or null)
   - dosage (e.g., "1 tablet", "5 ml", or null)
   - frequency (e.g., "1-0-1", "twice daily", "OD", or null)
   - duration (e.g., "5 days", "1 week", or null)
   - route (e.g., "Oral", "Topical", "IV", or null)
   - instructions (e.g., "After food", "At bedtime", or null)
   - confidence ("high", "medium", or "low")
   - fieldConfidence per field ("high", "medium", or "low")
5. Also extract prescriptionDate, patientName, doctorName, hospitalName, and additionalNotes if clearly visible; otherwise null.`;

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: CORS_HEADERS });
  }

  if (req.method !== 'POST') {
    return jsonResponse(
      { error: 'METHOD_NOT_ALLOWED', message: 'Use POST.' },
      405
    );
  }

  // Verify authenticated Supabase user JWT
  const authHeader = req.headers.get('Authorization') ?? '';
  if (!authHeader.startsWith('Bearer ')) {
    return jsonResponse(
      {
        error: 'UNAUTHORIZED',
        message: 'Sign in with your CareShield AI account to use Gemini OCR.',
      },
      401
    );
  }

  const supabaseUrl = Deno.env.get('SUPABASE_URL');
  const supabaseAnonKey = Deno.env.get('SUPABASE_ANON_KEY');
  if (!supabaseUrl || !supabaseAnonKey) {
    return jsonResponse(
      {
        error: 'SERVER_MISCONFIGURED',
        message: 'Supabase auth environment is unavailable.',
      },
      500
    );
  }

  const supabase = createClient(supabaseUrl, supabaseAnonKey, {
    global: { headers: { Authorization: authHeader } },
  });

  const token = authHeader.slice('Bearer '.length).trim();
  const { data: authData, error: authError } = await supabase.auth.getUser(token);
  if (authError || !authData?.user) {
    return jsonResponse(
      {
        error: 'UNAUTHORIZED',
        message: 'Invalid or expired session. Please sign in again.',
      },
      401
    );
  }

  if (!checkRateLimit(authData.user.id)) {
    return jsonResponse(
      {
        error: 'RATE_LIMITED',
        message: 'Too many scan requests. Please wait a minute and try again.',
      },
      429
    );
  }

  const geminiApiKey = Deno.env.get('GEMINI_API_KEY');
  if (!geminiApiKey) {
    return jsonResponse(
      {
        error: 'MISSING_GEMINI_KEY',
        message: 'GEMINI_API_KEY is not configured in Supabase Edge Function secrets.',
      },
      503
    );
  }

  let payload: { imageBase64?: unknown; mimeType?: unknown };
  try {
    payload = await req.json();
  } catch {
    return jsonResponse(
      { error: 'INVALID_JSON', message: 'Request body must be valid JSON.' },
      400
    );
  }

  const rawBase64 =
    typeof payload.imageBase64 === 'string' ? payload.imageBase64.trim() : '';
  const mimeType =
    typeof payload.mimeType === 'string'
      ? payload.mimeType.trim().toLowerCase()
      : 'image/jpeg';

  if (!rawBase64) {
    return jsonResponse(
      { error: 'INVALID_IMAGE', message: 'imageBase64 is required.' },
      400
    );
  }

  if (!ALLOWED_MIME_TYPES.has(mimeType)) {
    return jsonResponse(
      {
        error: 'UNSUPPORTED_MIME_TYPE',
        message: `Unsupported mimeType: ${mimeType}`,
      },
      400
    );
  }

  const approxBytes = Math.floor((rawBase64.length * 3) / 4);
  if (approxBytes > MAX_IMAGE_BYTES) {
    return jsonResponse(
      {
        error: 'IMAGE_TOO_LARGE',
        message: 'Image exceeds maximum allowed size of 8 MB.',
      },
      413
    );
  }

  const normalizedMime = mimeType === 'image/jpg' ? 'image/jpeg' : mimeType;
  const model = Deno.env.get('GEMINI_MODEL') || 'gemini-3.5-flash-lite';
  const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`;

  try {
    const requestBody = JSON.stringify({
      systemInstruction: {
        parts: [{ text: SYSTEM_PROMPT }],
      },
      contents: [
        {
          role: 'user',
          parts: [
            {
              text: 'Extract all readable prescription metadata and medicines from this image into the required JSON schema. Never guess unreadable handwriting.',
            },
            {
              inlineData: {
                mimeType: normalizedMime,
                data: rawBase64,
              },
            },
          ],
        },
      ],
      generationConfig: {
        temperature: 0.1,
        responseMimeType: 'application/json',
        responseSchema: RESPONSE_SCHEMA,
      },
    });

    const retryResult = await fetchGeminiWithRetry({
      endpoint,
      apiKey: geminiApiKey,
      body: requestBody,
      maxRetries: 1,
      baseDelayMs: 500,
      maxDelayMs: 1500,
    });

    if (retryResult.exhaustedTransient || !retryResult.response) {
      const upstreamStatus = retryResult.lastStatus ?? 503;
      console.error(
        `[extract-prescription] AI_SERVICE_BUSY status=${upstreamStatus} attempts=${retryResult.attempts} model=${model} networkError=${retryResult.networkError}`
      );
      return jsonResponse(
        {
          error: 'AI_SERVICE_BUSY',
          geminiStatus: upstreamStatus,
          model,
          attempts: retryResult.attempts,
          message: FRIENDLY_AI_BUSY_MESSAGE,
        },
        503
      );
    }

    const geminiRes = retryResult.response;

    if (geminiRes.status === 429) {
      return jsonResponse(
        {
          error: 'QUOTA_EXCEEDED',
          geminiStatus: 429,
          message: 'Gemini API quota exceeded. Please try again later.',
        },
        429
      );
    }

    if (!geminiRes.ok) {
      const errRaw = await geminiRes.text().catch(() => '');
      let errMsg = '';
      let errApiStatus = '';
      if (errRaw) {
        try {
          const errJson = JSON.parse(errRaw) as {
            error?: { message?: string; status?: string };
          };
          errMsg = errJson?.error?.message ?? '';
          errApiStatus = errJson?.error?.status ?? '';
        } catch {
          errMsg = errRaw;
        }
      }
      const safeMsg = sanitizeDiagnosticText(
        errMsg || `Upstream status ${geminiRes.status}`
      );
      const errorCode = classifyGeminiHttpError(
        geminiRes.status,
        safeMsg,
        errApiStatus
      );
      console.error(
        `[extract-prescription] ${errorCode} geminiStatus=${geminiRes.status} model=${model} detail="${safeMsg}"`
      );
      return jsonResponse(
        {
          error: errorCode,
          geminiStatus: geminiRes.status,
          model,
          message: `Gemini API returned HTTP ${geminiRes.status}: ${safeMsg}`,
        },
        502
      );
    }

    const geminiJson = await geminiRes.json();
    const firstCandidate = geminiJson?.candidates?.[0];
    const parts = Array.isArray(firstCandidate?.content?.parts)
      ? (firstCandidate.content.parts as Array<{ text?: unknown; thought?: unknown }>)
      : [];
    const textPart =
      parts.find((p) => typeof p?.text === 'string' && !p?.thought) ?? parts[0];
    const candidateText = textPart?.text;

    if (typeof candidateText !== 'string' || !candidateText.trim()) {
      const finishReason =
        typeof firstCandidate?.finishReason === 'string'
          ? firstCandidate.finishReason
          : 'UNKNOWN';
      const blockReason =
        typeof geminiJson?.promptFeedback?.blockReason === 'string'
          ? geminiJson.promptFeedback.blockReason
          : 'NONE';
      console.error(
        `[extract-prescription] MALFORMED_RESPONSE emptyText model=${model} finishReason=${finishReason} blockReason=${blockReason} parts=${parts.length}`
      );
      return jsonResponse(
        {
          error: 'MALFORMED_RESPONSE',
          geminiStatus: geminiRes.status,
          model,
          finishReason,
          blockReason,
          message: `Gemini returned an empty response (finishReason=${finishReason}, blockReason=${blockReason}).`,
        },
        502
      );
    }

    let parsed: unknown;
    try {
      parsed = JSON.parse(candidateText);
    } catch {
      console.error(
        `[extract-prescription] MALFORMED_RESPONSE invalidJson model=${model} length=${candidateText.length}`
      );
      return jsonResponse(
        {
          error: 'MALFORMED_RESPONSE',
          geminiStatus: geminiRes.status,
          model,
          message: 'Gemini output was not valid JSON.',
        },
        502
      );
    }

    return jsonResponse({
      source: 'gemini',
      model,
      data: parsed,
    });
  } catch {
    return jsonResponse(
      {
        error: 'NETWORK_ERROR',
        message: 'Failed to reach Gemini API.',
      },
      504
    );
  }
});
