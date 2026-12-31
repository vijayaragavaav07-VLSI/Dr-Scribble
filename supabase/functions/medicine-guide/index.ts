// Supabase Edge Function: medicine-guide
// Provides educational medicine details and a medicine-scoped Q&A chatbox
// using Google Gemini via GEMINI_API_KEY stored in Supabase Edge Function Secrets.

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

const RATE_WINDOW_MS = 60_000;
const MAX_REQUESTS_PER_WINDOW = 20;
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

function sanitizeText(input: string, maxLen = 240): string {
  return input
    .replace(/AIza[0-9A-Za-z_-]+/g, '[REDACTED_KEY]')
    .replace(/Bearer\s+[A-Za-z0-9._-]+/gi, 'Bearer [REDACTED]')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, maxLen);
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

const GUIDE_SCHEMA = {
  type: 'OBJECT',
  properties: {
    genericName: { type: 'STRING', nullable: true },
    dosageForm: { type: 'STRING', nullable: true },
    generalPurpose: { type: 'STRING' },
    commonConditions: { type: 'ARRAY', items: { type: 'STRING' } },
    howItWorks: { type: 'STRING' },
    whyDoctorMightPrescribe: { type: 'STRING' },
    commonSideEffects: { type: 'ARRAY', items: { type: 'STRING' } },
    importantPrecautions: { type: 'ARRAY', items: { type: 'STRING' } },
    foodInstructions: { type: 'STRING', nullable: true },
    missedDoseGuidance: { type: 'STRING', nullable: true },
    warningSigns: { type: 'ARRAY', items: { type: 'STRING' } },
    isUncertain: { type: 'BOOLEAN' },
    uncertaintyNote: { type: 'STRING', nullable: true },
  },
  required: [
    'generalPurpose',
    'commonConditions',
    'howItWorks',
    'whyDoctorMightPrescribe',
    'commonSideEffects',
    'importantPrecautions',
    'warningSigns',
    'isUncertain',
  ],
};

const CHAT_SCHEMA = {
  type: 'OBJECT',
  properties: {
    answer: { type: 'STRING' },
    isUncertain: { type: 'BOOLEAN' },
    seekDoctorAdvice: { type: 'BOOLEAN' },
    safetyReminder: { type: 'STRING', nullable: true },
  },
  required: ['answer', 'isUncertain', 'seekDoctorAdvice'],
};

const GUIDE_SYSTEM_PROMPT = `You are a patient-education medical information assistant for CareShield AI.
Explain the requested medicine in simple, clear language for ordinary patients.

STRICT MEDICAL SAFETY RULES:
1. NEVER diagnose a patient or claim why THIS specific patient was prescribed the medicine; clearly distinguish general medical uses from a doctor's specific reason.
2. NEVER invent medical facts, unsupported interactions, or unverified food/missed-dose rules. Set foodInstructions or missedDoseGuidance to null if not well-established/verified.
3. NEVER recommend increasing, decreasing, starting, or stopping any medication without a doctor's advice.
4. If the medicine name is ambiguous, misspelled, or unfamiliar, set isUncertain=true and explain clearly in uncertaintyNote.
5. Always include clear warning signs that require prompt medical attention.`;

const CHAT_SYSTEM_PROMPT = `You are a careful patient-education medicine chatbot for CareShield AI.
Answer the patient's question about the selected medicine in clear, plain language.

STRICT MEDICAL SAFETY RULES:
1. Do NOT diagnose the patient from a medicine name.
2. Do NOT recommend changing, increasing, decreasing, or stopping prescribed medication.
3. Do NOT invent prescription timing, food rules, or drug interactions. If timing or interaction risk is uncertain, state clearly that it is uncertain and advise confirming with their doctor or pharmacist (set isUncertain=true).
4. For severe symptoms, allergic reactions, or emergencies, set seekDoctorAdvice=true and advise immediate professional medical attention.
5. Keep answers concise, accurate, and supportive.
6. MULTILINGUAL RULE: Reply in the same language as the patient's question (or the specified preferred response language when provided). Preserve exact medicine names, dosage units (mg, ml, mcg, etc.), and important safety warnings in that same language.`;

interface GuideRequest {
  action?: unknown;
  medicineName?: unknown;
  brandName?: unknown;
  strength?: unknown;
  dosageForm?: unknown;
  instructions?: unknown;
  otherMedicines?: unknown;
  question?: unknown;
  history?: unknown;
  preferredLanguage?: unknown;
}

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: CORS_HEADERS });
  }

  if (req.method !== 'POST') {
    return jsonResponse({ error: 'METHOD_NOT_ALLOWED', message: 'Use POST.' }, 405);
  }

  const authHeader = req.headers.get('Authorization') ?? '';
  if (!authHeader.startsWith('Bearer ')) {
    return jsonResponse(
      { error: 'UNAUTHORIZED', message: 'Sign in with your CareShield AI account.' },
      401
    );
  }

  const supabaseUrl = Deno.env.get('SUPABASE_URL');
  const supabaseAnonKey = Deno.env.get('SUPABASE_ANON_KEY');
  if (!supabaseUrl || !supabaseAnonKey) {
    return jsonResponse(
      { error: 'SERVER_MISCONFIGURED', message: 'Supabase auth environment unavailable.' },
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
      { error: 'UNAUTHORIZED', message: 'Invalid or expired session. Please sign in again.' },
      401
    );
  }

  if (!checkRateLimit(authData.user.id)) {
    return jsonResponse(
      { error: 'RATE_LIMITED', message: 'Too many requests. Please wait a minute and try again.' },
      429
    );
  }

  const geminiApiKey = Deno.env.get('GEMINI_API_KEY');
  if (!geminiApiKey) {
    return jsonResponse(
      { error: 'MISSING_GEMINI_KEY', message: 'GEMINI_API_KEY is not configured.' },
      503
    );
  }

  let body: GuideRequest;
  try {
    body = (await req.json()) as GuideRequest;
  } catch {
    return jsonResponse({ error: 'INVALID_JSON', message: 'Body must be valid JSON.' }, 400);
  }

  const action = body.action === 'chat' ? 'chat' : body.action === 'guide' ? 'guide' : '';
  const medicineName =
    typeof body.medicineName === 'string' ? sanitizeText(body.medicineName, 120) : '';

  if (!action || !medicineName) {
    return jsonResponse(
      { error: 'INVALID_REQUEST', message: 'action ("guide" | "chat") and medicineName are required.' },
      400
    );
  }

  const brandName = typeof body.brandName === 'string' ? sanitizeText(body.brandName, 100) : '';
  const strength = typeof body.strength === 'string' ? sanitizeText(body.strength, 60) : '';
  const dosageForm = typeof body.dosageForm === 'string' ? sanitizeText(body.dosageForm, 60) : '';
  const instructions =
    typeof body.instructions === 'string' ? sanitizeText(body.instructions, 200) : '';

  const model = Deno.env.get('GEMINI_MODEL') || 'gemini-3.5-flash-lite';
  const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`;

  let systemText = GUIDE_SYSTEM_PROMPT;
  let userText = '';
  let schema: unknown = GUIDE_SCHEMA;

  if (action === 'guide') {
    userText = `Provide an educational patient guide for this medicine:
- Medicine name: ${medicineName}
${brandName ? `- Brand name on prescription: ${brandName}` : ''}
${strength ? `- Strength: ${strength}` : ''}
${dosageForm ? `- Dosage form: ${dosageForm}` : ''}
${instructions ? `- Prescription instructions: ${instructions}` : ''}`;
  } else {
    const question =
      typeof body.question === 'string' ? sanitizeText(body.question, 300) : '';
    if (!question) {
      return jsonResponse(
        { error: 'INVALID_REQUEST', message: 'question is required for chat.' },
        400
      );
    }

    const otherMedicines = Array.isArray(body.otherMedicines)
      ? body.otherMedicines
          .filter((m): m is string => typeof m === 'string' && m.trim().length > 0)
          .slice(0, 10)
          .map((m) => sanitizeText(m, 80))
      : [];

    const history = Array.isArray(body.history)
      ? body.history
          .slice(-6)
          .filter(
            (h): h is { role: string; text: string } =>
              Boolean(h) &&
              typeof (h as { role?: unknown }).role === 'string' &&
              typeof (h as { text?: unknown }).text === 'string'
          )
          .map((h) => ({
            role: h.role === 'assistant' ? 'Assistant' : 'Patient',
            text: sanitizeText(h.text, 240),
          }))
      : [];

    const preferredLanguage =
      typeof body.preferredLanguage === 'string' && body.preferredLanguage.trim()
        ? sanitizeText(body.preferredLanguage, 40)
        : 'auto';

    systemText = CHAT_SYSTEM_PROMPT;
    schema = CHAT_SCHEMA;
    userText = `Selected medicine context:
- Medicine name: ${medicineName}
${brandName ? `- Brand name: ${brandName}` : ''}
${strength ? `- Strength: ${strength}` : ''}
${dosageForm ? `- Dosage form: ${dosageForm}` : ''}
${instructions ? `- Prescription instructions: ${instructions}` : ''}
${otherMedicines.length > 0 ? `- Other medicines on this prescription: ${otherMedicines.join(', ')}` : ''}
${history.length > 0 ? `\nRecent conversation:\n${history.map((h) => `${h.role}: ${h.text}`).join('\n')}` : ''}

- Preferred response language: ${preferredLanguage === 'auto' ? 'Detect and match the patient question language' : preferredLanguage}
Patient question: ${question}`;
  }

  try {
    const requestBody = JSON.stringify({
      systemInstruction: { parts: [{ text: systemText }] },
      contents: [{ role: 'user', parts: [{ text: userText }] }],
      generationConfig: {
        temperature: 0.2,
        responseMimeType: 'application/json',
        responseSchema: schema,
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
        `[medicine-guide] AI_SERVICE_BUSY status=${upstreamStatus} attempts=${retryResult.attempts} model=${model} networkError=${retryResult.networkError}`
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
        { error: 'QUOTA_EXCEEDED', message: 'Gemini quota exceeded. Please try again later.' },
        429
      );
    }

    if (!geminiRes.ok) {
      const errRaw = await geminiRes.text().catch(() => '');
      const safeMsg = sanitizeText(errRaw || `Upstream status ${geminiRes.status}`);
      console.error(`[medicine-guide] GEMINI_API_ERROR status=${geminiRes.status} model=${model}`);
      return jsonResponse(
        { error: 'GEMINI_API_ERROR', message: `Gemini returned HTTP ${geminiRes.status}: ${safeMsg}` },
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
      return jsonResponse(
        { error: 'MALFORMED_RESPONSE', message: 'Gemini returned an empty response.' },
        502
      );
    }

    let parsed: unknown;
    try {
      parsed = JSON.parse(candidateText);
    } catch {
      return jsonResponse(
        { error: 'MALFORMED_RESPONSE', message: 'Gemini output was not valid JSON.' },
        502
      );
    }

    return jsonResponse({
      source: 'gemini',
      model,
      action,
      data: parsed,
    });
  } catch {
    return jsonResponse(
      { error: 'NETWORK_ERROR', message: 'Failed to reach Gemini API.' },
      504
    );
  }
});
