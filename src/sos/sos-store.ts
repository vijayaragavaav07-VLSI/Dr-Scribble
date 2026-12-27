import AsyncStorage from '@react-native-async-storage/async-storage';
import * as SecureStore from 'expo-secure-store';

import { SOS_CATEGORIES } from '@/sos/sos-constants';
import type {
  EmergencyProfile,
  SecretAccessConfig,
  ShakeSensitivity,
  SOSEmergencyCategory,
  SOSEvent,
  TrustedContact,
} from '@/types';

const SECURE_KEYS = {
  SECRET_CONFIG: 'mediscan_sos_secret_config',
  EMERGENCY_PROFILE: 'mediscan_sos_emergency_profile',
} as const;

const ASYNC_KEYS = {
  SOS_SETTINGS: '@mediscan/sos_settings',
  TRUSTED_CONTACTS: '@mediscan/sos_trusted_contacts',
  SOS_HISTORY: '@mediscan/sos_history',
} as const;

export interface SOSSettings {
  sosEnabled: boolean;
  shakeDetectionEnabled: boolean;
  fallDetectionEnabled: boolean;
  shakeSensitivity: ShakeSensitivity;
  screenOffMonitoringEnabled: boolean;
  startAfterReboot: boolean;
  audioRecordingEnabled: boolean;
  videoRecordingEnabled: boolean;
  autoSmsEnabled: boolean;
  locationSharingEnabled: boolean;
  cancellationCountdownSeconds: number;
  recordingRetentionDays: 7 | 30 | 0;
  testModeEnabled: boolean;
  customAlertMessage: string;
}

export const DEFAULT_SOS_SETTINGS: SOSSettings = {
  sosEnabled: true,
  shakeDetectionEnabled: false,
  fallDetectionEnabled: false,
  shakeSensitivity: 'medium',
  screenOffMonitoringEnabled: false,
  startAfterReboot: false,
  audioRecordingEnabled: true,
  videoRecordingEnabled: true,
  autoSmsEnabled: false,
  locationSharingEnabled: true,
  cancellationCountdownSeconds: 10,
  recordingRetentionDays: 7,
  testModeEnabled: true,
  customAlertMessage: '',
};

async function readSecureJson<T>(key: string): Promise<T | null> {
  try {
    const raw = await SecureStore.getItemAsync(key);
    return raw ? (JSON.parse(raw) as T) : null;
  } catch {
    return null;
  }
}

async function writeSecureJson<T>(key: string, value: T | null): Promise<void> {
  if (value === null) {
    await SecureStore.deleteItemAsync(key);
    return;
  }
  await SecureStore.setItemAsync(key, JSON.stringify(value));
}

async function readAsyncJson<T>(key: string, fallback: T): Promise<T> {
  try {
    const raw = await AsyncStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

export const SOSStore = {
  getSecretConfig: (): Promise<SecretAccessConfig | null> =>
    readSecureJson<SecretAccessConfig>(SECURE_KEYS.SECRET_CONFIG),
  setSecretConfig: (config: SecretAccessConfig | null): Promise<void> =>
    writeSecureJson(SECURE_KEYS.SECRET_CONFIG, config),

  getEmergencyProfile: async (): Promise<EmergencyProfile> =>
    (await readSecureJson<EmergencyProfile>(SECURE_KEYS.EMERGENCY_PROFILE)) ?? {},
  setEmergencyProfile: (profile: EmergencyProfile): Promise<void> =>
    writeSecureJson(SECURE_KEYS.EMERGENCY_PROFILE, profile),

  getSosSettings: (): Promise<SOSSettings> =>
    readAsyncJson<SOSSettings>(ASYNC_KEYS.SOS_SETTINGS, DEFAULT_SOS_SETTINGS),
  setSosSettings: (settings: SOSSettings): Promise<void> =>
    AsyncStorage.setItem(ASYNC_KEYS.SOS_SETTINGS, JSON.stringify(settings)),

  getContacts: (): Promise<TrustedContact[]> =>
    readAsyncJson<TrustedContact[]>(ASYNC_KEYS.TRUSTED_CONTACTS, []),
  setContacts: (contacts: TrustedContact[]): Promise<void> =>
    AsyncStorage.setItem(ASYNC_KEYS.TRUSTED_CONTACTS, JSON.stringify(contacts)),

  getHistory: (): Promise<SOSEvent[]> =>
    readAsyncJson<SOSEvent[]>(ASYNC_KEYS.SOS_HISTORY, []),
  setHistory: (events: SOSEvent[]): Promise<void> =>
    AsyncStorage.setItem(ASYNC_KEYS.SOS_HISTORY, JSON.stringify(events)),
};

export function buildSosAlertMessage(params: {
  category: SOSEmergencyCategory;
  timestamp: string;
  eventId: string;
  profile?: EmergencyProfile;
  latitude?: number;
  longitude?: number;
  customMessage?: string;
  isTest?: boolean;
}): string {
  const meta =
    SOS_CATEGORIES.find((c) => c.id === params.category) ?? SOS_CATEGORIES[4];
  const locationLine =
    params.latitude !== undefined && params.longitude !== undefined
      ? `https://maps.google.com/?q=${params.latitude},${params.longitude}`
      : 'Unavailable (GPS disabled or permission denied)';

  const body = params.customMessage?.trim() || meta.defaultMessage;
  const sender = params.profile?.displayName?.trim()
    ? `From: ${params.profile.displayName.trim()}\n`
    : '';
  const prefix = params.isTest ? '[TEST MODE] ' : '';

  return `${prefix}EMERGENCY SOS ALERT\n\n${sender}Emergency Type: ${meta.name}\nEvent ID: ${params.eventId}\nTime: ${params.timestamp}\nLocation: ${locationLine}\n\n${body}\n\nPlease contact me or check my location.`;
}
