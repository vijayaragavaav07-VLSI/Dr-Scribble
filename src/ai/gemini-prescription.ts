import * as FileSystem from 'expo-file-system/legacy';

import { sanitizeBackendError } from '@/ai/ai-utils';
import { parsePrescriptionText } from '@/ai/ocr-service';
import { getSupabaseClient } from '@/backend/supabase-client';
import { getPublicSupabaseConfig } from '@/backend/supabase-config';
import { optimizeForExport } from '@/scanner/image-processor';
import type { ExtractedMedicine } from '@/types';

export type ExtractionSource = 'gemini' | 'local_fallback';

export type ExtractionStage =
  | 'preparing'
  | 'analyzing'
  | 'identifying'
  | 'finalizing';

export interface GeminiExtractionResponse {
  source: ExtractionSource;
  statusMessage: string;
  patientName: string;
  doctorName: string;
  hospitalName: string;
  prescriptionDate: string;
  notes: string;
  medicines: ExtractedMedicine[];
  latencyMs?: number;
}

interface RawGeminiMedicine {
  medicineName?: string | null;
  brandName?: string | null;
  strength?: string | null;
  dosage?: string | null;
  frequency?: string | null;
  duration?: string | null;
  route?: string | null;
  instructions?: string | null;
  confidence?: 'high' | 'medium' | 'low';
  fieldConfidence?: Record<string, 'high' | 'medium' | 'low'>;
}

interface RawGeminiPayload {
  prescriptionDate?: string | null;
  patientName?: string | null;
  doctorName?: string | null;
  hospitalName?: string | null;
  additionalNotes?: string | null;
  medicines?: RawGeminiMedicine[];
}

const MAX_BASE64_CHARS = 7 * 1024 * 1024; // ~5.25 MB binary
const inFlightExtractions = new Map<string, Promise<GeminiExtractionResponse>>();

function fallbackResult(
  rawOcrText: string,
  reason: string
): GeminiExtractionResponse {
  const local = parsePrescriptionText(rawOcrText);
  return {
    source: 'local_fallback',
    statusMessage: `${reason} Using local OCR fallback — please verify all fields manually.`,
    patientName: local.patientName,
    doctorName: local.doctorName,
    hospitalName: local.hospitalName,
    prescriptionDate: local.prescriptionDate,
    notes: local.notes,
    medicines: local.medicines,
  };
}

function mapGeminiMedicines(items: RawGeminiMedicine[]): ExtractedMedicine[] {
  if (!Array.isArray(items) || items.length === 0) {
    return [
      {
        id: `med-${Date.now()}-0`,
        name: '',
        brandName: '',
        strength: '',
        dosage: '',
        frequency: '',
        duration: '',
        route: '',
        instructions: '',
        confidence: 'low',
        needsManualVerification: true,
      },
    ];
  }

  return items.map((item, idx) => {
    const name = typeof item.medicineName === 'string' ? item.medicineName.trim() : '';
    const strength = typeof item.strength === 'string' ? item.strength.trim() : '';
    const dosage = typeof item.dosage === 'string' ? item.dosage.trim() : '';
    const confidence =
      item.confidence === 'high' ||
      item.confidence === 'medium' ||
      item.confidence === 'low'
        ? item.confidence
        : 'low';

    const needsManualVerification =
      confidence !== 'high' || !name || (!strength && !dosage);

    return {
      id: `med-${Date.now()}-${idx}`,
      name,
      brandName: typeof item.brandName === 'string' ? item.brandName.trim() : '',
      strength,
      dosage,
      frequency: typeof item.frequency === 'string' ? item.frequency.trim() : '',
      duration: typeof item.duration === 'string' ? item.duration.trim() : '',
      route: typeof item.route === 'string' ? item.route.trim() : '',
      instructions:
        typeof item.instructions === 'string' ? item.instructions.trim() : '',
      confidence,
      fieldConfidence: item.fieldConfidence,
      needsManualVerification,
    };
  });
}

/**
 * Sends a preprocessed prescription image to the Supabase `extract-prescription`
 * Edge Function, which securely invokes Google Gemini.
 * Falls back cleanly to local OCR text parsing if Supabase/Gemini is unavailable.
 */
export async function extractPrescriptionWithGemini(
  imageUri: string,
  rawOcrText = '',
  onStageChange?: (stage: ExtractionStage) => void
): Promise<GeminiExtractionResponse> {
  const existing = inFlightExtractions.get(imageUri);
  if (existing) {
    return existing;
  }

  const task = runExtractPrescriptionWithGemini(
    imageUri,
    rawOcrText,
    onStageChange
  ).finally(() => {
    inFlightExtractions.delete(imageUri);
  });

  inFlightExtractions.set(imageUri, task);
  return task;
}

async function runExtractPrescriptionWithGemini(
  imageUri: string,
  rawOcrText = '',
  onStageChange?: (stage: ExtractionStage) => void
): Promise<GeminiExtractionResponse> {
  const startedAt = Date.now();
  const { url: supabaseUrl, publishableKey: supabaseAnonKey, isConfigured } =
    getPublicSupabaseConfig();
  const supabase = getSupabaseClient();

  if (!isConfigured || !supabase) {
    return fallbackResult(
      rawOcrText,
      'Gemini backend is not configured yet (Supabase URL/key missing).'
    );
  }

  const { data: sessionData } = await supabase.auth.getSession();
  const accessToken = sessionData.session?.access_token;
  if (!accessToken) {
    return fallbackResult(
      rawOcrText,
      'Please sign in with your MamoriRx AI account in Settings to use Gemini AI.'
    );
  }

  try {
    onStageChange?.('preparing');
    // Resize & compress as JPEG (max 960px, 72% quality) for faster mobile upload & OCR
    const optimizedUri = await optimizeForExport(imageUri, 'jpeg', 960, 0.72);
    const imageBase64 = await FileSystem.readAsStringAsync(optimizedUri, {
      encoding: FileSystem.EncodingType.Base64,
    });

    if (!imageBase64 || imageBase64.length > MAX_BASE64_CHARS) {
      return fallbackResult(
        rawOcrText,
        'Prescription image is empty or too large for upload.'
      );
    }

    onStageChange?.('analyzing');
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 22_000);

    let res: Response;
    try {
      res = await fetch(
        `${supabaseUrl}/functions/v1/extract-prescription`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            apikey: supabaseAnonKey,
            Authorization: `Bearer ${accessToken}`,
          },
          body: JSON.stringify({
            imageBase64,
            mimeType: 'image/jpeg',
          }),
          signal: controller.signal,
        }
      );
    } finally {
      clearTimeout(timeoutId);
    }

    onStageChange?.('identifying');
    const rawText = await res.text();
    let json: {
      code?: string;
      error?: string;
      message?: string;
      geminiStatus?: number;
      model?: string;
      data?: RawGeminiPayload;
    } | null = null;
    if (rawText) {
      try {
        json = JSON.parse(rawText) as {
          code?: string;
          error?: string;
          message?: string;
          geminiStatus?: number;
          model?: string;
          data?: RawGeminiPayload;
        };
      } catch {
        json = null;
      }
    }

    if (!res.ok) {
      if (res.status === 404 || json?.code === 'NOT_FOUND') {
        return fallbackResult(
          rawOcrText,
          'Gemini Edge Function (extract-prescription) is not deployed on Supabase yet (HTTP 404).'
        );
      }
      if (res.status === 401 || res.status === 403) {
        return fallbackResult(
          rawOcrText,
          `Supabase authentication failed (HTTP ${res.status}). Sign in or check your Supabase key.`
        );
      }
      if (res.status === 429 || json?.error === 'QUOTA_EXCEEDED') {
        return fallbackResult(
          rawOcrText,
          'Gemini API rate limit or quota exceeded (HTTP 429). Please try again later.'
        );
      }
      if (res.status === 503 || json?.error === 'AI_SERVICE_BUSY') {
        return fallbackResult(
          rawOcrText,
          'AI service is temporarily busy. Please try again in a few minutes.'
        );
      }
      if (res.status >= 500) {
        const parts: string[] = [];
        if (typeof json?.error === 'string' && json.error.trim()) {
          parts.push(sanitizeBackendError(json.error, 220));
        }
        if (typeof json?.geminiStatus === 'number') {
          parts.push(`geminiStatus=${json.geminiStatus}`);
        }
        if (typeof json?.model === 'string' && json.model.trim()) {
          parts.push(`model=${sanitizeBackendError(json.model, 80)}`);
        }
        if (typeof json?.message === 'string' && json.message.trim()) {
          parts.push(sanitizeBackendError(json.message, 220));
        }

        const detail =
          parts.length > 0
            ? `Gemini backend error (HTTP ${res.status}): ${parts.join(' | ')}`
            : `Gemini backend server error (HTTP ${res.status}).`;
        return fallbackResult(rawOcrText, detail);
      }
      return fallbackResult(
        rawOcrText,
        `Gemini backend rejected the request (HTTP ${res.status}).`
      );
    }

    if (!json || !json.data || !Array.isArray(json.data.medicines)) {
      return fallbackResult(
        rawOcrText,
        'Gemini backend returned an invalid or malformed JSON response.'
      );
    }

    onStageChange?.('finalizing');
    const data = json.data;
    return {
      source: 'gemini',
      statusMessage:
        'Extracted using Gemini AI. Please review and verify every field before saving.',
      patientName:
        typeof data.patientName === 'string' ? data.patientName.trim() : '',
      doctorName:
        typeof data.doctorName === 'string' ? data.doctorName.trim() : '',
      hospitalName:
        typeof data.hospitalName === 'string' ? data.hospitalName.trim() : '',
      prescriptionDate:
        typeof data.prescriptionDate === 'string'
          ? data.prescriptionDate.trim()
          : '',
      notes:
        typeof data.additionalNotes === 'string'
          ? data.additionalNotes.trim()
          : '',
      medicines: mapGeminiMedicines(data.medicines ?? []),
      latencyMs: Date.now() - startedAt,
    };
  } catch (err) {
    const reason =
      err instanceof Error && err.name === 'AbortError'
        ? 'Gemini request timed out after 22s (try a clearer/smaller photo or check mobile signal).'
        : 'Network connection failed while reaching Supabase.';
    return fallbackResult(rawOcrText, reason);
  }
}
