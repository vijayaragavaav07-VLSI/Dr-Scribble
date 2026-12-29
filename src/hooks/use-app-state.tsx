import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from 'react';

import { clearMedicineGuideCache } from '@/ai/medicine-guide';
import { getSupabaseClient } from '@/backend/supabase-client';
import {
  DEFAULT_FOLDERS,
  DEFAULT_SETTINGS,
  LocalStore,
  type AppSettings,
  type LocalUserProfile,
} from '@/storage/local-store';
import type { DocumentFolder, PrescriptionDocument } from '@/types';
import { getStrings, type TranslationKeys } from '@/utils/i18n';

interface AppStateContextValue {
  isHydrated: boolean;
  hasCompletedOnboarding: boolean;
  user: LocalUserProfile | null;
  settings: AppSettings;
  strings: TranslationKeys;
  documents: PrescriptionDocument[];
  folders: DocumentFolder[];
  favoriteMedicineIds: string[];
  isAiChatOpen: boolean;
  setIsAiChatOpen: (open: boolean) => void;
  completeOnboarding: () => Promise<void>;
  setUser: (user: LocalUserProfile | null) => Promise<void>;
  updateSettings: (partial: Partial<AppSettings>) => Promise<void>;
  addDocument: (doc: PrescriptionDocument) => Promise<void>;
  updateDocument: (doc: PrescriptionDocument) => Promise<void>;
  deleteDocuments: (ids: string[]) => Promise<void>;
  toggleDocumentFavorite: (id: string) => Promise<void>;
  addFolder: (name: string) => Promise<DocumentFolder>;
  toggleFavoriteMedicine: (medId: string) => Promise<void>;
  clearAllDocuments: () => Promise<void>;
}

const AppStateContext = createContext<AppStateContextValue | null>(null);

export function AppStateProvider({ children }: { children: React.ReactNode }) {
  const [isHydrated, setIsHydrated] = useState(false);
  const [hasCompletedOnboarding, setHasCompletedOnboarding] = useState(false);
  const [user, setUserState] = useState<LocalUserProfile | null>(null);
  const [settings, setSettingsState] = useState<AppSettings>(DEFAULT_SETTINGS);
  const [documents, setDocumentsState] = useState<PrescriptionDocument[]>([]);
  const [folders, setFoldersState] = useState<DocumentFolder[]>(DEFAULT_FOLDERS);
  const [favoriteMedicineIds, setFavoriteMedicineIds] = useState<string[]>([]);
  const [isAiChatOpen, setIsAiChatOpen] = useState(false);

  useEffect(() => {
    let mounted = true;
    (async () => {
      try {
        const initial = await LocalStore.loadInitialState();
        if (!mounted) return;
        setHasCompletedOnboarding(initial.onboardingDone);
        setUserState(initial.user);
        setSettingsState(initial.settings);
        setDocumentsState(initial.documents);
        setFoldersState(initial.folders);
        setFavoriteMedicineIds(initial.favoriteMedicineIds);
      } catch {
        // Fall back to default state on storage read error so splash never hangs
      } finally {
        if (mounted) {
          setIsHydrated(true);
        }
      }

      // Sync Supabase session asynchronously after UI is hydrated so network never blocks splash
      try {
        const supabase = getSupabaseClient();
        if (supabase) {
          const { data } = await supabase.auth.getSession();
          if (mounted && data.session?.user) {
            const sbUser = data.session.user;
            const metaName = sbUser.user_metadata?.full_name as
              | string
              | undefined;
            const synced: LocalUserProfile = {
              id: sbUser.id,
              name:
                metaName?.trim() ||
                sbUser.email?.split('@')[0] ||
                'User',
              email: sbUser.email ?? '',
              isGuest: false,
            };
            setUserState(synced);
            await LocalStore.setUser(synced);
          }
        }
      } catch {
        // Offline or Supabase unreachable; preserve locally hydrated session
      }
    })();
    return () => {
      mounted = false;
    };
  }, []);

  useEffect(() => {
    const supabase = getSupabaseClient();
    if (!supabase) return;
    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((event, session) => {
      if (event === 'SIGNED_OUT') {
        clearMedicineGuideCache();
        setUserState(null);
        void LocalStore.setUser(null);
      } else if (session?.user) {
        const sbUser = session.user;
        const metaName = sbUser.user_metadata?.full_name as string | undefined;
        const nextUser: LocalUserProfile = {
          id: sbUser.id,
          name: metaName?.trim() || sbUser.email?.split('@')[0] || 'User',
          email: sbUser.email ?? '',
          isGuest: false,
        };
        setUserState(nextUser);
        void LocalStore.setUser(nextUser);
      }
    });
    return () => {
      subscription.unsubscribe();
    };
  }, []);

  const completeOnboarding = useCallback(async () => {
    setHasCompletedOnboarding(true);
    await LocalStore.setOnboardingDone(true);
  }, []);

  const setUser = useCallback(async (nextUser: LocalUserProfile | null) => {
    setUserState(nextUser);
    await LocalStore.setUser(nextUser);
  }, []);

  const updateSettings = useCallback(async (partial: Partial<AppSettings>) => {
    setSettingsState((prev) => {
      const next = { ...prev, ...partial };
      void LocalStore.setSettings(next);
      return next;
    });
  }, []);

  const addDocument = useCallback(async (doc: PrescriptionDocument) => {
    setDocumentsState((prev) => {
      const next = [doc, ...prev];
      void LocalStore.setDocuments(next);
      return next;
    });
  }, []);

  const updateDocument = useCallback(async (doc: PrescriptionDocument) => {
    setDocumentsState((prev) => {
      const next = prev.map((item) => (item.id === doc.id ? doc : item));
      void LocalStore.setDocuments(next);
      return next;
    });
  }, []);

  const deleteDocuments = useCallback(async (ids: string[]) => {
    const idSet = new Set(ids);
    setDocumentsState((prev) => {
      const next = prev.filter((item) => !idSet.has(item.id));
      void LocalStore.setDocuments(next);
      return next;
    });
  }, []);

  const toggleDocumentFavorite = useCallback(async (id: string) => {
    setDocumentsState((prev) => {
      const next = prev.map((item) =>
        item.id === id
          ? { ...item, isFavorite: !item.isFavorite, updatedAt: new Date().toISOString() }
          : item
      );
      void LocalStore.setDocuments(next);
      return next;
    });
  }, []);

  const addFolder = useCallback(async (name: string) => {
    const now = new Date().toISOString();
    const folder: DocumentFolder = {
      id: `folder-${Date.now()}`,
      name: name.trim(),
      createdAt: now,
      updatedAt: now,
    };
    setFoldersState((prev) => {
      const next = [...prev, folder];
      void LocalStore.setFolders(next);
      return next;
    });
    return folder;
  }, []);

  const toggleFavoriteMedicine = useCallback(async (medId: string) => {
    setFavoriteMedicineIds((prev) => {
      const exists = prev.includes(medId);
      const next = exists ? prev.filter((id) => id !== medId) : [medId, ...prev];
      void LocalStore.setFavoriteMedicineIds(next);
      return next;
    });
  }, []);

  const clearAllDocuments = useCallback(async () => {
    setDocumentsState([]);
    await LocalStore.clearDocumentsOnly();
  }, []);

  const strings = useMemo(() => getStrings(settings.language), [settings.language]);

  const value = useMemo<AppStateContextValue>(
    () => ({
      isHydrated,
      hasCompletedOnboarding,
      user,
      settings,
      strings,
      documents,
      folders,
      favoriteMedicineIds,
      isAiChatOpen,
      setIsAiChatOpen,
      completeOnboarding,
      setUser,
      updateSettings,
      addDocument,
      updateDocument,
      deleteDocuments,
      toggleDocumentFavorite,
      addFolder,
      toggleFavoriteMedicine,
      clearAllDocuments,
    }),
    [
      isHydrated,
      hasCompletedOnboarding,
      user,
      settings,
      strings,
      documents,
      folders,
      favoriteMedicineIds,
      isAiChatOpen,
      completeOnboarding,
      setUser,
      updateSettings,
      addDocument,
      updateDocument,
      deleteDocuments,
      toggleDocumentFavorite,
      addFolder,
      toggleFavoriteMedicine,
      clearAllDocuments,
    ]
  );

  return <AppStateContext.Provider value={value}>{children}</AppStateContext.Provider>;
}

export function useAppState(): AppStateContextValue {
  const ctx = useContext(AppStateContext);
  if (!ctx) {
    throw new Error('useAppState must be used within AppStateProvider');
  }
  return ctx;
}
