import AsyncStorage from '@react-native-async-storage/async-storage';

import type {
  MedicineHistoryRecord,
  PatientProfile,
  PatientRelationship,
  PrescriptionDocument,
} from '@/types';

const DEFAULT_SELF_ID = 'patient-self';

function patientsKey(userId?: string): string {
  const scope = userId && userId.trim().length > 0 ? userId.trim() : 'local';
  return `@careshield/family/${scope}/patients`;
}

function historyKey(userId?: string): string {
  const scope = userId && userId.trim().length > 0 ? userId.trim() : 'local';
  return `@careshield/family/${scope}/medicine_history`;
}

export function createDefaultSelfProfile(userId?: string, name?: string): PatientProfile {
  const now = new Date().toISOString();
  return {
    id: DEFAULT_SELF_ID,
    userId: userId ?? 'local',
    name: name?.trim() || 'Self',
    relationship: 'self',
    isDefault: true,
    createdAt: now,
    updatedAt: now,
  };
}

export function formatRelationshipLabel(
  relationship: PatientRelationship,
  customRelationship?: string
): string {
  if (relationship === 'custom') {
    return customRelationship?.trim() || 'Family Member';
  }
  switch (relationship) {
    case 'self':
      return 'Self';
    case 'father':
      return 'Father';
    case 'mother':
      return 'Mother';
    case 'child':
      return 'Child';
    case 'grandfather':
      return 'Grandfather';
    case 'grandmother':
      return 'Grandmother';
  }
}

export async function loadPatients(
  userId?: string,
  defaultName?: string
): Promise<PatientProfile[]> {
  try {
    const raw = await AsyncStorage.getItem(patientsKey(userId));
    if (!raw) {
      const initial = [createDefaultSelfProfile(userId, defaultName)];
      await savePatients(userId, initial);
      return initial;
    }
    const parsed = JSON.parse(raw) as PatientProfile[];
    if (!Array.isArray(parsed) || parsed.length === 0) {
      const initial = [createDefaultSelfProfile(userId, defaultName)];
      await savePatients(userId, initial);
      return initial;
    }
    return parsed;
  } catch {
    return [createDefaultSelfProfile(userId, defaultName)];
  }
}

export async function savePatients(
  userId: string | undefined,
  patients: PatientProfile[]
): Promise<void> {
  await AsyncStorage.setItem(patientsKey(userId), JSON.stringify(patients));
}

export async function loadMedicineHistory(
  userId?: string
): Promise<MedicineHistoryRecord[]> {
  try {
    const raw = await AsyncStorage.getItem(historyKey(userId));
    if (!raw) return [];
    const parsed = JSON.parse(raw) as MedicineHistoryRecord[];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export async function saveMedicineHistory(
  userId: string | undefined,
  records: MedicineHistoryRecord[]
): Promise<void> {
  await AsyncStorage.setItem(historyKey(userId), JSON.stringify(records));
}

/**
 * Returns prescriptions belonging strictly to `patientId`.
 * Legacy prescriptions without a `patientId` are associated only with the default profile.
 */
export function getPrescriptionsForPatient(
  documents: PrescriptionDocument[],
  patientId: string,
  defaultPatientId: string
): PrescriptionDocument[] {
  return documents.filter((doc) => {
    if (doc.patientId) {
      return doc.patientId === patientId;
    }
    return patientId === defaultPatientId;
  });
}

/**
 * Returns a patient's medicine history sorted chronologically (newest startDate first).
 * Never merges or overwrites older dosage records.
 */
export function getMedicineTimelineForPatient(
  records: MedicineHistoryRecord[],
  patientId: string
): MedicineHistoryRecord[] {
  return records
    .filter((r) => r.patientId === patientId)
    .sort((a, b) => {
      const dateCmp = b.startDate.localeCompare(a.startDate);
      if (dateCmp !== 0) return dateCmp;
      return b.createdAt.localeCompare(a.createdAt);
    });
}
