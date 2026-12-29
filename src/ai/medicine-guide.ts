import { sanitizeBackendError } from '@/ai/ai-utils';
import { matchMedicineByName } from '@/ai/medicine-database';
import { getSupabaseClient } from '@/backend/supabase-client';
import { getPublicSupabaseConfig } from '@/backend/supabase-config';
import type { ExtractedMedicine } from '@/types';

export interface MedicineGuideData {
  source: 'gemini' | 'local_reference';
  medicineName: string;
  brandName?: string | null;
  genericName?: string | null;
  dosageForm?: string | null;
  generalPurpose: string;
  commonConditions: string[];
  howItWorks: string;
  whyDoctorMightPrescribe: string;
  commonSideEffects: string[];
  importantPrecautions: string[];
  foodInstructions?: string | null;
  missedDoseGuidance?: string | null;
  warningSigns: string[];
  isUncertain: boolean;
  uncertaintyNote?: string | null;
}

export interface MedicineChatMessage {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  isUncertain?: boolean;
  seekDoctorAdvice?: boolean;
  safetyReminder?: string | null;
}

export const SUGGESTED_MEDICINE_QUESTIONS = [
  'Why is this medicine used?',
  'How does this medicine work?',
  'What are its common side effects?',
  'Should I take it before or after food?',
  'What should I do if I miss a dose?',
  'Can I take it with my other prescribed medicines?',
  'When should I contact a doctor?',
] as const;

const MAX_GUIDE_CACHE_ENTRIES = 25;
const guideSessionCache = new Map<string, MedicineGuideData>();

export function clearMedicineGuideCache(): void {
  guideSessionCache.clear();
}

function makeGuideCacheKey(med: ExtractedMedicine): string {
  return [
    med.name.trim().toLowerCase(),
    med.brandName?.trim().toLowerCase() ?? '',
    med.strength?.trim().toLowerCase() ?? '',
    med.dosage?.trim().toLowerCase() ?? '',
    med.route?.trim().toLowerCase() ?? '',
    med.instructions?.trim().toLowerCase() ?? '',
  ].join('|');
}

function buildLocalGuideFallback(
  med: ExtractedMedicine,
  fallbackReason?: string
): MedicineGuideData | null {
  const local = matchMedicineByName(med.name);
  if (!local) return null;

  return {
    source: 'local_reference',
    medicineName: med.name || local.name,
    brandName: med.brandName || local.brandNames[0] || null,
    genericName: local.genericName || null,
    dosageForm: med.dosage || med.route || null,
    generalPurpose: local.purpose,
    commonConditions: local.commonUses,
    howItWorks: local.howItWorks,
    whyDoctorMightPrescribe:
      'Doctors prescribe this medicine for one of its approved general uses based on your clinical evaluation. This app cannot determine your specific diagnosis.',
    commonSideEffects: local.commonSideEffects,
    importantPrecautions: local.precautions,
    foodInstructions: null,
    missedDoseGuidance: null,
    warningSigns: [local.whenToSeekAdvice, ...local.seriousSideEffects],
    isUncertain: Boolean(fallbackReason),
    uncertaintyNote: fallbackReason ?? null,
  };
}

export async function fetchMedicineGuide(
  med: ExtractedMedicine
): Promise<{ guide: MedicineGuideData | null; error?: string }> {
  const name = med.name.trim();
  if (!name) {
    return {
      guide: null,
      error: 'Enter a medicine name first to load the AI Medicine Guide.',
    };
  }

  const { url: supabaseUrl, publishableKey, isConfigured } =
    getPublicSupabaseConfig();
  const supabase = getSupabaseClient();

  if (!isConfigured || !supabase) {
    const local = buildLocalGuideFallback(
      med,
      'Cloud Gemini guide unavailable; showing local educational reference.'
    );
    return local
      ? { guide: local }
      : { guide: null, error: 'Supabase is not configured.' };
  }

  const { data: sessionData } = await supabase.auth.getSession();
  const token = sessionData.session?.access_token;
  if (!token) {
    const local = buildLocalGuideFallback(
      med,
      'Sign in to CareShield AI for live Gemini details. Showing local reference.'
    );
    return local
      ? { guide: local }
      : {
          guide: null,
          error: 'Please sign in with your CareShield AI account to load AI medicine details.',
        };
  }

  const cacheKey = makeGuideCacheKey(med);
  const cached = guideSessionCache.get(cacheKey);
  if (cached) {
    return { guide: cached };
  }

  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 25_000);

    let res: Response;
    try {
      res = await fetch(`${supabaseUrl}/functions/v1/medicine-guide`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          apikey: publishableKey,
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          action: 'guide',
          medicineName: name,
          brandName: med.brandName || undefined,
          strength: med.strength || undefined,
          dosageForm: med.dosage || med.route || undefined,
          instructions: med.instructions || undefined,
        }),
        signal: controller.signal,
      });
    } finally {
      clearTimeout(timer);
    }

    const json = (await res.json().catch(() => null)) as {
      error?: string;
      message?: string;
      data?: Omit<MedicineGuideData, 'source' | 'medicineName' | 'brandName'>;
    } | null;

    if (!res.ok || !json?.data) {
      const errMsg =
        res.status === 404
          ? 'Medicine Guide backend (medicine-guide) is not deployed yet (HTTP 404).'
          : res.status === 503
            ? 'AI service is temporarily busy. Please try again in a few minutes.'
            : json?.message
              ? sanitizeBackendError(json.message)
              : `Unable to load AI Medicine Guide (HTTP ${res.status}).`;

      const local = buildLocalGuideFallback(med, `${errMsg} Showing local reference.`);
      return local ? { guide: local } : { guide: null, error: errMsg };
    }

    const resultGuide: MedicineGuideData = {
      source: 'gemini',
      medicineName: name,
      brandName: med.brandName || null,
      ...json.data,
    };

    if (guideSessionCache.size >= MAX_GUIDE_CACHE_ENTRIES) {
      const oldestKey = guideSessionCache.keys().next().value;
      if (oldestKey !== undefined) {
        guideSessionCache.delete(oldestKey);
      }
    }
    guideSessionCache.set(cacheKey, resultGuide);

    return {
      guide: resultGuide,
    };
  } catch (err) {
    const reason =
      err instanceof Error && err.name === 'AbortError'
        ? 'Request timed out while loading medicine guide.'
        : 'Network error loading medicine guide.';
    const local = buildLocalGuideFallback(med, `${reason} Showing local reference.`);
    return local ? { guide: local } : { guide: null, error: reason };
  }
}

export async function askMedicineChat(params: {
  medicine: ExtractedMedicine;
  otherMedicines: string[];
  question: string;
  history: MedicineChatMessage[];
}): Promise<{
  reply?: {
    answer: string;
    isUncertain: boolean;
    seekDoctorAdvice: boolean;
    safetyReminder?: string | null;
  };
  error?: string;
}> {
  const name = params.medicine.name.trim();
  const question = params.question.trim();
  if (!name) {
    return { error: 'Enter a medicine name before asking AI.' };
  }
  if (!question) {
    return { error: 'Please enter a question.' };
  }

  const { url: supabaseUrl, publishableKey, isConfigured } =
    getPublicSupabaseConfig();
  const supabase = getSupabaseClient();

  if (!isConfigured || !supabase) {
    return { error: 'Supabase backend is not configured.' };
  }

  const { data: sessionData } = await supabase.auth.getSession();
  const token = sessionData.session?.access_token;
  if (!token) {
    return {
      error: 'Please sign in with your CareShield AI account to use the AI chatbox.',
    };
  }

  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 25_000);

    let res: Response;
    try {
      res = await fetch(`${supabaseUrl}/functions/v1/medicine-guide`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          apikey: publishableKey,
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          action: 'chat',
          medicineName: name,
          brandName: params.medicine.brandName || undefined,
          strength: params.medicine.strength || undefined,
          dosageForm: params.medicine.dosage || params.medicine.route || undefined,
          instructions: params.medicine.instructions || undefined,
          otherMedicines: params.otherMedicines.filter(
            (m) => m.trim().toLowerCase() !== name.toLowerCase()
          ),
          question,
          history: params.history.slice(-6).map((h) => ({
            role: h.role,
            text: h.text,
          })),
        }),
        signal: controller.signal,
      });
    } finally {
      clearTimeout(timer);
    }

    const json = (await res.json().catch(() => null)) as {
      message?: string;
      data?: {
        answer: string;
        isUncertain: boolean;
        seekDoctorAdvice: boolean;
        safetyReminder?: string | null;
      };
    } | null;

    if (!res.ok || !json?.data?.answer) {
      return {
        error:
          res.status === 404
            ? 'Medicine Guide backend (medicine-guide) is not deployed yet (HTTP 404).'
            : res.status === 503
              ? 'AI service is temporarily busy. Please try again in a few minutes.'
              : json?.message
                ? sanitizeBackendError(json.message)
                : `Chat request failed (HTTP ${res.status}).`,
      };
    }

    return { reply: json.data };
  } catch (err) {
    return {
      error:
        err instanceof Error && err.name === 'AbortError'
          ? 'Chat request timed out. Please try again.'
          : 'Network error reaching AI chat service.',
    };
  }
}
