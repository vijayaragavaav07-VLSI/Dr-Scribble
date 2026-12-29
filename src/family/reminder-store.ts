import AsyncStorage from '@react-native-async-storage/async-storage';

import { multiGetRaw, safeJsonParse } from '@/storage/storage-helpers';
import type {
  AdherenceLog,
  MedicineReminder,
  ReminderRingtone,
  ReminderScheduleSlot,
} from '@/types';

export const DEFAULT_RINGTONE: ReminderRingtone = {
  uri: '',
  title: 'System Default Sound',
  sourceType: 'default',
};

export const SLOT_PRESET_TIMES: Record<ReminderScheduleSlot, string> = {
  morning: '08:00',
  afternoon: '13:00',
  evening: '18:00',
  night: '21:00',
  custom: '09:00',
};

function remindersKey(userId?: string): string {
  const scope = userId && userId.trim().length > 0 ? userId.trim() : 'local';
  return `@careshield/family/${scope}/reminders`;
}

function adherenceKey(userId?: string): string {
  const scope = userId && userId.trim().length > 0 ? userId.trim() : 'local';
  return `@careshield/family/${scope}/adherence_logs`;
}

export function buildReminderChannelId(
  reminderId: string,
  soundUri: string
): string {
  let hash = 0;
  for (let i = 0; i < soundUri.length; i += 1) {
    hash = (hash * 31 + soundUri.charCodeAt(i)) | 0;
  }
  const suffix = Math.abs(hash).toString(36);
  return `med_rem_${reminderId}_${suffix}`;
}

export async function loadReminderInitialData(userId?: string): Promise<{
  reminders: MedicineReminder[];
  adherenceLogs: AdherenceLog[];
}> {
  const rKey = remindersKey(userId);
  const aKey = adherenceKey(userId);
  const raw = await multiGetRaw([rKey, aKey]);

  const parsedReminders = safeJsonParse<MedicineReminder[]>(raw[rKey], []);
  const parsedLogs = safeJsonParse<AdherenceLog[]>(raw[aKey], []);
  return {
    reminders: Array.isArray(parsedReminders) ? parsedReminders : [],
    adherenceLogs: Array.isArray(parsedLogs) ? parsedLogs : [],
  };
}

export async function loadReminders(
  userId?: string
): Promise<MedicineReminder[]> {
  try {
    const raw = await AsyncStorage.getItem(remindersKey(userId));
    const parsed = safeJsonParse<MedicineReminder[]>(raw, []);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export async function saveReminders(
  userId: string | undefined,
  reminders: MedicineReminder[]
): Promise<void> {
  await AsyncStorage.setItem(remindersKey(userId), JSON.stringify(reminders));
}

export async function loadAdherenceLogs(
  userId?: string
): Promise<AdherenceLog[]> {
  try {
    const raw = await AsyncStorage.getItem(adherenceKey(userId));
    if (!raw) return [];
    const parsed = JSON.parse(raw) as AdherenceLog[];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export async function saveAdherenceLogs(
  userId: string | undefined,
  logs: AdherenceLog[]
): Promise<void> {
  await AsyncStorage.setItem(adherenceKey(userId), JSON.stringify(logs));
}

export function getRemindersForPatient(
  reminders: MedicineReminder[],
  patientId: string
): MedicineReminder[] {
  return reminders
    .filter((r) => r.patientId === patientId)
    .sort((a, b) => a.timeHHmm.localeCompare(b.timeHHmm));
}

export function getAdherenceForPatient(
  logs: AdherenceLog[],
  patientId: string
): AdherenceLog[] {
  return logs
    .filter((l) => l.patientId === patientId)
    .sort((a, b) => b.actionTime.localeCompare(a.actionTime));
}
