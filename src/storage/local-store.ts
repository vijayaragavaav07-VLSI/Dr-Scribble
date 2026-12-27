import AsyncStorage from '@react-native-async-storage/async-storage';

import type {
  DocumentFolder,
  PrescriptionDocument,
  SupportedLanguage,
} from '@/types';

const KEYS = {
  ONBOARDING: '@mediscan/onboarding_done',
  USER: '@mediscan/user_profile',
  SETTINGS: '@mediscan/app_settings',
  DOCUMENTS: '@mediscan/documents',
  FOLDERS: '@mediscan/folders',
  FAVORITE_MEDS: '@mediscan/favorite_medicines',
} as const;

export type ThemePreference = 'system' | 'light' | 'dark';

export interface LocalUserProfile {
  id: string;
  name: string;
  email: string;
  isGuest: boolean;
}

export interface AppSettings {
  language: SupportedLanguage;
  themeMode: ThemePreference;
  notificationsEnabled: boolean;
  autoEnhanceScans: boolean;
  ttsRate: number;
}

export const DEFAULT_SETTINGS: AppSettings = {
  language: 'en',
  themeMode: 'system',
  notificationsEnabled: true,
  autoEnhanceScans: true,
  ttsRate: 0.95,
};

export const DEFAULT_FOLDERS: DocumentFolder[] = [
  {
    id: 'folder-prescriptions',
    name: 'Prescriptions',
    category: 'prescriptions',
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
  },
  {
    id: 'folder-medical-reports',
    name: 'Medical Reports',
    category: 'medical_reports',
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
  },
  {
    id: 'folder-lab-reports',
    name: 'Lab Reports',
    category: 'lab_reports',
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
  },
  {
    id: 'folder-other',
    name: 'Other Documents',
    category: 'other',
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
  },
];

async function readJson<T>(key: string, fallback: T): Promise<T> {
  try {
    const raw = await AsyncStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

async function writeJson<T>(key: string, value: T): Promise<void> {
  await AsyncStorage.setItem(key, JSON.stringify(value));
}

export const LocalStore = {
  getOnboardingDone: async (): Promise<boolean> => {
    const val = await AsyncStorage.getItem(KEYS.ONBOARDING);
    return val === 'true';
  },
  setOnboardingDone: async (done: boolean): Promise<void> => {
    await AsyncStorage.setItem(KEYS.ONBOARDING, done ? 'true' : 'false');
  },

  getUser: (): Promise<LocalUserProfile | null> =>
    readJson<LocalUserProfile | null>(KEYS.USER, null),
  setUser: (user: LocalUserProfile | null): Promise<void> =>
    user ? writeJson(KEYS.USER, user) : AsyncStorage.removeItem(KEYS.USER),

  getSettings: (): Promise<AppSettings> =>
    readJson<AppSettings>(KEYS.SETTINGS, DEFAULT_SETTINGS),
  setSettings: (settings: AppSettings): Promise<void> =>
    writeJson(KEYS.SETTINGS, settings),

  getDocuments: (): Promise<PrescriptionDocument[]> =>
    readJson<PrescriptionDocument[]>(KEYS.DOCUMENTS, []),
  setDocuments: (docs: PrescriptionDocument[]): Promise<void> =>
    writeJson(KEYS.DOCUMENTS, docs),

  getFolders: (): Promise<DocumentFolder[]> =>
    readJson<DocumentFolder[]>(KEYS.FOLDERS, DEFAULT_FOLDERS),
  setFolders: (folders: DocumentFolder[]): Promise<void> =>
    writeJson(KEYS.FOLDERS, folders),

  getFavoriteMedicineIds: (): Promise<string[]> =>
    readJson<string[]>(KEYS.FAVORITE_MEDS, ['paracetamol-500']),
  setFavoriteMedicineIds: (ids: string[]): Promise<void> =>
    writeJson(KEYS.FAVORITE_MEDS, ids),

  clearDocumentsOnly: async (): Promise<void> => {
    await AsyncStorage.removeItem(KEYS.DOCUMENTS);
  },
};
