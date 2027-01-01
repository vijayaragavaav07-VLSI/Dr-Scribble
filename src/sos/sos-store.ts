import AsyncStorage from '@react-native-async-storage/async-storage';
import * as SecureStore from 'expo-secure-store';

import { SOS_CATEGORIES } from '@/sos/sos-constants';
import { multiGetRaw, safeJsonParse } from '@/storage/storage-helpers';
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
  liveLocationTrackingEnabled: boolean;
  liveLocationIntervalSeconds: 60 | 120 | 300;
  cancellationCountdownSeconds: number;
  recordingRetentionDays: 7 | 30 | 0;
  testModeEnabled: boolean;
  customAlertMessage: string;
  voiceSosEnabled: boolean;
  voiceSosPhrase: string;
  voiceSosLanguage: string;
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
  liveLocationTrackingEnabled: true,
  liveLocationIntervalSeconds: 120,
  cancellationCountdownSeconds: 10,
  recordingRetentionDays: 7,
  testModeEnabled: true,
  customAlertMessage: '',
  voiceSosEnabled: false,
  voiceSosPhrase: 'MamoriRx SOS',
  voiceSosLanguage: 'en-IN',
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

const MAX_SOS_HISTORY_ITEMS = 100;
const MAX_TRUSTED_CONTACTS = 4;

export interface InitialSosData {
  secretConfig: SecretAccessConfig | null;
  sosSettings: SOSSettings;
  contacts: TrustedContact[];
  emergencyProfile: EmergencyProfile;
  sosHistory: SOSEvent[];
}

export const SOSStore = {
  loadInitialSosData: async (): Promise<InitialSosData> => {
    const [secretConfig, emergencyProfile, rawAsync] = await Promise.all([
      readSecureJson<SecretAccessConfig>(SECURE_KEYS.SECRET_CONFIG),
      readSecureJson<EmergencyProfile>(SECURE_KEYS.EMERGENCY_PROFILE),
      multiGetRaw([
        ASYNC_KEYS.SOS_SETTINGS,
        ASYNC_KEYS.TRUSTED_CONTACTS,
        ASYNC_KEYS.SOS_HISTORY,
      ]),
    ]);
    const parsedContacts = safeJsonParse<TrustedContact[]>(
      rawAsync[ASYNC_KEYS.TRUSTED_CONTACTS],
      []
    );
    const parsedHistory = safeJsonParse<SOSEvent[]>(
      rawAsync[ASYNC_KEYS.SOS_HISTORY],
      []
    );
    const mergedSettings: SOSSettings = {
      ...DEFAULT_SOS_SETTINGS,
      ...safeJsonParse<Partial<SOSSettings>>(
        rawAsync[ASYNC_KEYS.SOS_SETTINGS],
        {}
      ),
    };
    if (mergedSettings.voiceSosPhrase?.trim().toLowerCase() === 'careshield sos') {
      mergedSettings.voiceSosPhrase = 'MamoriRx SOS';
    }
    return {
      secretConfig,
      emergencyProfile: emergencyProfile ?? {},
      sosSettings: mergedSettings,
      contacts: Array.isArray(parsedContacts)
        ? parsedContacts.slice(0, MAX_TRUSTED_CONTACTS)
        : [],
      sosHistory: Array.isArray(parsedHistory)
        ? parsedHistory.slice(0, MAX_SOS_HISTORY_ITEMS)
        : [],
    };
  },

  getSecretConfig: (): Promise<SecretAccessConfig | null> =>
    readSecureJson<SecretAccessConfig>(SECURE_KEYS.SECRET_CONFIG),
  setSecretConfig: (config: SecretAccessConfig | null): Promise<void> =>
    writeSecureJson(SECURE_KEYS.SECRET_CONFIG, config),

  getEmergencyProfile: async (): Promise<EmergencyProfile> =>
    (await readSecureJson<EmergencyProfile>(SECURE_KEYS.EMERGENCY_PROFILE)) ?? {},
  setEmergencyProfile: (profile: EmergencyProfile): Promise<void> =>
    writeSecureJson(SECURE_KEYS.EMERGENCY_PROFILE, profile),

  getSosSettings: async (): Promise<SOSSettings> =>
    safeJsonParse<SOSSettings>(
      await AsyncStorage.getItem(ASYNC_KEYS.SOS_SETTINGS),
      DEFAULT_SOS_SETTINGS
    ),
  setSosSettings: (settings: SOSSettings): Promise<void> =>
    AsyncStorage.setItem(ASYNC_KEYS.SOS_SETTINGS, JSON.stringify(settings)),

  getContacts: async (): Promise<TrustedContact[]> =>
    safeJsonParse<TrustedContact[]>(
      await AsyncStorage.getItem(ASYNC_KEYS.TRUSTED_CONTACTS),
      []
    ),
  setContacts: (contacts: TrustedContact[]): Promise<void> =>
    AsyncStorage.setItem(
      ASYNC_KEYS.TRUSTED_CONTACTS,
      JSON.stringify(contacts.slice(0, MAX_TRUSTED_CONTACTS))
    ),

  getHistory: async (): Promise<SOSEvent[]> =>
    safeJsonParse<SOSEvent[]>(
      await AsyncStorage.getItem(ASYNC_KEYS.SOS_HISTORY),
      []
    ),
  setHistory: (events: SOSEvent[]): Promise<void> =>
    AsyncStorage.setItem(
      ASYNC_KEYS.SOS_HISTORY,
      JSON.stringify(events.slice(0, MAX_SOS_HISTORY_ITEMS))
    ),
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
    SOS_CATEGORIES.find((c) => c.id === params.category) ??
    SOS_CATEGORIES[SOS_CATEGORIES.length - 1];
  const locationLine =
    params.latitude !== undefined && params.longitude !== undefined
      ? `https://www.google.com/maps?q=${params.latitude},${params.longitude}`
      : 'Unavailable (GPS disabled or permission denied)';

  const body = params.customMessage?.trim() || meta.defaultMessage;
  const sender = params.profile?.displayName?.trim()
    ? `From: ${params.profile.displayName.trim()}\n`
    : '';
  const prefix = params.isTest ? '[TEST MODE] ' : '';

  return `${prefix}EMERGENCY SOS ALERT\n\n${sender}Emergency Type: ${meta.name}\nEvent ID: ${params.eventId}\nTime: ${params.timestamp}\nLocation: ${locationLine}\n\n${body}\n\nPlease contact me or check my location.`;
}

export function buildSosLiveLocationUpdateMessage(params: {
  eventId: string;
  timestamp: string;
  latitude: number;
  longitude: number;
  updateNumber: number;
  profile?: EmergencyProfile;
  isTest?: boolean;
}): string {
  const sender = params.profile?.displayName?.trim()
    ? `From: ${params.profile.displayName.trim()}\n`
    : '';
  const prefix = params.isTest ? '[TEST MODE] ' : '';
  const mapsUrl = `https://www.google.com/maps?q=${params.latitude},${params.longitude}`;
  return `${prefix}LIVE SOS LOCATION UPDATE #${params.updateNumber}\n\n${sender}Event ID: ${params.eventId}\nTime: ${params.timestamp}\nUpdated Location: ${mapsUrl}`;
}
