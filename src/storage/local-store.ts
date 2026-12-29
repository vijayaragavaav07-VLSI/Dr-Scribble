import AsyncStorage from '@react-native-async-storage/async-storage';

import { multiGetRaw, safeJsonParse } from '@/storage/storage-helpers';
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

async function writeJson<T>(key: string, value: T): Promise<void> {
  await AsyncStorage.setItem(key, JSON.stringify(value));
}

export interface InitialAppStorageState {
  onboardingDone: boolean;
  user: LocalUserProfile | null;
  settings: AppSettings;
  documents: PrescriptionDocument[];
  folders: DocumentFolder[];
  favoriteMedicineIds: string[];
}

export const LocalStore = {
  /**
   * Batches all initial app storage keys into a single AsyncStorage.multiGet
   * bridge call for faster cold start.
   */
  loadInitialState: async (): Promise<InitialAppStorageState> => {
    const raw = await multiGetRaw([
      KEYS.ONBOARDING,
      KEYS.USER,
      KEYS.SETTINGS,
      KEYS.DOCUMENTS,
      KEYS.FOLDERS,
      KEYS.FAVORITE_MEDS,
    ]);
    const parsedFolders = safeJsonParse<DocumentFolder[]>(
      raw[KEYS.FOLDERS],
      DEFAULT_FOLDERS
    );
    const parsedDocs = safeJsonParse<PrescriptionDocument[]>(
      raw[KEYS.DOCUMENTS],
      []
    );
    const parsedFavs = safeJsonParse<string[]>(
      raw[KEYS.FAVORITE_MEDS],
      ['paracetamol-500']
    );
    return {
      onboardingDone: raw[KEYS.ONBOARDING] === 'true',
      user: safeJsonParse<LocalUserProfile | null>(raw[KEYS.USER], null),
      settings: {
        ...DEFAULT_SETTINGS,
        ...safeJsonParse<Partial<AppSettings>>(raw[KEYS.SETTINGS], {}),
      },
      documents: Array.isArray(parsedDocs) ? parsedDocs : [],
      folders:
        Array.isArray(parsedFolders) && parsedFolders.length > 0
          ? parsedFolders
          : DEFAULT_FOLDERS,
      favoriteMedicineIds: Array.isArray(parsedFavs)
        ? parsedFavs
        : ['paracetamol-500'],
    };
  },

  getOnboardingDone: async (): Promise<boolean> => {
    const val = await AsyncStorage.getItem(KEYS.ONBOARDING);
    return val === 'true';
  },
  setOnboardingDone: async (done: boolean): Promise<void> => {
    await AsyncStorage.setItem(KEYS.ONBOARDING, done ? 'true' : 'false');
  },

  getUser: async (): Promise<LocalUserProfile | null> =>
    safeJsonParse<LocalUserProfile | null>(
      await AsyncStorage.getItem(KEYS.USER),
      null
    ),
  setUser: (user: LocalUserProfile | null): Promise<void> =>
    user ? writeJson(KEYS.USER, user) : AsyncStorage.removeItem(KEYS.USER),

  getSettings: async (): Promise<AppSettings> =>
    safeJsonParse<AppSettings>(
      await AsyncStorage.getItem(KEYS.SETTINGS),
      DEFAULT_SETTINGS
    ),
  setSettings: (settings: AppSettings): Promise<void> =>
    writeJson(KEYS.SETTINGS, settings),

  getDocuments: async (): Promise<PrescriptionDocument[]> =>
    safeJsonParse<PrescriptionDocument[]>(
      await AsyncStorage.getItem(KEYS.DOCUMENTS),
      []
    ),
  setDocuments: (docs: PrescriptionDocument[]): Promise<void> =>
    writeJson(KEYS.DOCUMENTS, docs),

  getFolders: async (): Promise<DocumentFolder[]> =>
    safeJsonParse<DocumentFolder[]>(
      await AsyncStorage.getItem(KEYS.FOLDERS),
      DEFAULT_FOLDERS
    ),
  setFolders: (folders: DocumentFolder[]): Promise<void> =>
    writeJson(KEYS.FOLDERS, folders),

  getFavoriteMedicineIds: async (): Promise<string[]> =>
    safeJsonParse<string[]>(
      await AsyncStorage.getItem(KEYS.FAVORITE_MEDS),
      ['paracetamol-500']
    ),
  setFavoriteMedicineIds: (ids: string[]): Promise<void> =>
    writeJson(KEYS.FAVORITE_MEDS, ids),

  clearDocumentsOnly: async (): Promise<void> => {
    await AsyncStorage.removeItem(KEYS.DOCUMENTS);
  },
};
