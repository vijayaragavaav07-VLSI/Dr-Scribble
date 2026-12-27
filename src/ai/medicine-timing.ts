import type { ExtractedMedicine } from '@/types';

export type SlotTiming = 'Yes' | 'No' | 'Not specified';

export interface MedicineTimingSchedule {
  morning: SlotTiming;
  afternoon: SlotTiming;
  night: SlotTiming;
  mealTiming: string;
  frequency: string;
  duration: string;
  hasClearSchedule: boolean;
  unclearNotice: string;
}

export const UNCLEAR_TIMING_MESSAGE =
  'Timing not clearly specified in the prescription. Please confirm with your doctor or pharmacist.';

/**
 * Derives a structured timing schedule strictly from actual prescription
 * frequency and instructions. Never invents doses, slots, or meal timing.
 */
export function parseMedicineTiming(
  med: Pick<ExtractedMedicine, 'frequency' | 'instructions' | 'duration'>
): MedicineTimingSchedule {
  const freqRaw = (med.frequency ?? '').trim();
  const instRaw = (med.instructions ?? '').trim();
  const durationRaw = (med.duration ?? '').trim();
  const combined = `${freqRaw} ${instRaw}`.toLowerCase();

  let morning: SlotTiming = 'Not specified';
  let afternoon: SlotTiming = 'Not specified';
  let night: SlotTiming = 'Not specified';
  let hasSlotInfo = false;

  // Match explicit 3-part dash notation like 1-0-1, 1-1-1, 0-0-1, 1-0-0, 0-1-0
  const dashMatch = combined.match(/\b([0-9])\s*-\s*([0-9])\s*-\s*([0-9])\b/);
  if (dashMatch) {
    morning = Number(dashMatch[1]) > 0 ? 'Yes' : 'No';
    afternoon = Number(dashMatch[2]) > 0 ? 'Yes' : 'No';
    night = Number(dashMatch[3]) > 0 ? 'Yes' : 'No';
    hasSlotInfo = true;
  } else {
    if (/\bmorning\b|\bbreakfast\b|\bam\b/i.test(combined)) {
      morning = 'Yes';
      hasSlotInfo = true;
    }
    if (/\bafternoon\b|\blunch\b|\bmidday\b|\bnoon\b/i.test(combined)) {
      afternoon = 'Yes';
      hasSlotInfo = true;
    }
    if (/\bnight\b|\bbedtime\b|\bdinner\b|\bhs\b|\bpm\b/i.test(combined)) {
      night = 'Yes';
      hasSlotInfo = true;
    }
  }

  let mealTiming = 'Not specified';
  if (/\bbefore\s*(?:food|meal|meals|breakfast|lunch|dinner)\b|\bempty\s*stomach\b/i.test(combined)) {
    mealTiming = 'Before food';
  } else if (/\bafter\s*(?:food|meal|meals|breakfast|lunch|dinner)\b/i.test(combined)) {
    mealTiming = 'After food';
  } else if (/\bwith\s*(?:food|meal|meals)\b/i.test(combined)) {
    mealTiming = 'With food';
  }

  const hasClearSchedule = hasSlotInfo || freqRaw.length > 0 || mealTiming !== 'Not specified';

  return {
    morning,
    afternoon,
    night,
    mealTiming,
    frequency: freqRaw || 'Not specified',
    duration: durationRaw || 'Not specified',
    hasClearSchedule,
    unclearNotice: UNCLEAR_TIMING_MESSAGE,
  };
}
