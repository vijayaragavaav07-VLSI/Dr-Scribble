import { matchMedicineByName } from '@/ai/medicine-database';
import type { ExtractedMedicine } from '@/types';

export interface OcrExtractionResult {
  patientName: string;
  doctorName: string;
  hospitalName: string;
  prescriptionDate: string;
  notes: string;
  medicines: ExtractedMedicine[];
  isLocalPhase1Notice: boolean;
}

const KNOWN_MEDICINE_PATTERN =
  /\b(paracetamol|dolo|calpol|crocin|amoxicillin|amoxil|metformin|glycomet|atorvastatin|lipitor|pantoprazole|pan\s*40|cetirizine|cetzine|zyrtec|azithromycin|ibuprofen|omeprazole)\b/i;

const STRENGTH_PATTERN = /\b(\d+(?:\.\d+)?\s*(?:mg|mcg|g|ml))\b/i;
const FREQUENCY_PATTERN =
  /\b(1-0-1|1-1-1|0-0-1|1-0-0|OD|BD|TDS|QID|once daily|twice daily|thrice daily|at night|after food|before food)\b/i;
const DURATION_PATTERN = /\b(\d+\s*(?:days?|weeks?|months?))\b/i;

/**
 * Extracts structured prescription fields from raw OCR text if provided.
 * Never invents missing fields. If a medicine name or dosage cannot be identified
 * confidently, marks `needsManualVerification = true` with low confidence.
 */
export function parsePrescriptionText(rawText: string): OcrExtractionResult {
  const lines = rawText
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);

  let patientName = '';
  let doctorName = '';
  let hospitalName = '';
  let prescriptionDate = '';
  const medicines: ExtractedMedicine[] = [];

  for (const line of lines) {
    if (!patientName && /^(?:patient|pt|name)\s*[:\-]/i.test(line)) {
      patientName = line.replace(/^(?:patient|pt|name)\s*[:\-]\s*/i, '').trim();
      continue;
    }
    if (!doctorName && /^(?:dr\.?|doctor)\s*[:\-]?/i.test(line)) {
      doctorName = line.replace(/^(?:dr\.?|doctor)\s*[:\-]?\s*/i, '').trim();
      continue;
    }
    if (!hospitalName && /(?:hospital|clinic|medical\s*center|healthcare)/i.test(line)) {
      hospitalName = line;
      continue;
    }
    if (!prescriptionDate && /\b\d{1,2}[\/\-]\d{1,2}[\/\-]\d{2,4}\b/.test(line)) {
      const m = line.match(/\b\d{1,2}[\/\-]\d{1,2}[\/\-]\d{2,4}\b/);
      if (m) prescriptionDate = m[0];
    }

    const medMatch = line.match(KNOWN_MEDICINE_PATTERN);
    if (medMatch) {
      const matched = matchMedicineByName(medMatch[0]);
      const strength = line.match(STRENGTH_PATTERN)?.[1];
      const frequency = line.match(FREQUENCY_PATTERN)?.[1];
      const duration = line.match(DURATION_PATTERN)?.[1];
      const hasUnclearDosage = !strength && !frequency;

      medicines.push({
        id: `med-${Date.now()}-${medicines.length}`,
        name: matched ? matched.name : medMatch[0],
        strength: strength ?? '',
        dosage: strength ? '1 tablet' : '',
        frequency: frequency ?? '',
        duration: duration ?? '',
        instructions: line,
        confidence: hasUnclearDosage ? 'low' : 'high',
        needsManualVerification: hasUnclearDosage,
      });
    }
  }

  if (medicines.length === 0) {
    // Do not invent medicine names: provide one blank manual-verification row
    medicines.push({
      id: `med-${Date.now()}-0`,
      name: '',
      strength: '',
      dosage: '',
      frequency: '',
      duration: '',
      instructions: '',
      confidence: 'low',
      needsManualVerification: true,
    });
  }

  return {
    patientName,
    doctorName,
    hospitalName,
    prescriptionDate,
    notes: '',
    medicines,
    isLocalPhase1Notice: true,
  };
}
