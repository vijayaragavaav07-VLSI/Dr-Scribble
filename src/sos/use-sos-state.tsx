import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from 'react';

import {
  createSecretAccessConfig,
  verifySosPassword,
} from '@/sos/password-security';
import {
  DEFAULT_SOS_SETTINGS,
  SOSStore,
  type SOSSettings,
} from '@/sos/sos-store';
import type {
  EmergencyProfile,
  SecretAccessConfig,
  SOSEvent,
  TrustedContact,
} from '@/types';

interface SOSContextValue {
  isSosHydrated: boolean;
  secretConfig: SecretAccessConfig | null;
  sosSettings: SOSSettings;
  contacts: TrustedContact[];
  emergencyProfile: EmergencyProfile;
  sosHistory: SOSEvent[];
  configureSecretAccess: (
    triggerItemKey: string,
    gestureType: 'double_tap' | 'long_press',
    password: string
  ) => Promise<void>;
  verifySecretPassword: (password: string) => Promise<boolean>;
  resetSecretAccess: () => Promise<void>;
  updateSosSettings: (partial: Partial<SOSSettings>) => Promise<void>;
  saveContact: (contact: TrustedContact) => Promise<void>;
  deleteContact: (id: string) => Promise<void>;
  toggleContactEnabled: (id: string) => Promise<void>;
  saveEmergencyProfile: (profile: EmergencyProfile) => Promise<void>;
  addSosEvent: (event: SOSEvent) => Promise<void>;
  deleteSosEvent: (id: string) => Promise<void>;
  clearSosHistory: () => Promise<void>;
}

const SOSContext = createContext<SOSContextValue | null>(null);

export function SOSProvider({ children }: { children: React.ReactNode }) {
  const [isSosHydrated, setIsSosHydrated] = useState(false);
  const [secretConfig, setSecretConfig] = useState<SecretAccessConfig | null>(null);
  const [sosSettings, setSosSettings] = useState<SOSSettings>(DEFAULT_SOS_SETTINGS);
  const [contacts, setContacts] = useState<TrustedContact[]>([]);
  const [emergencyProfile, setEmergencyProfile] = useState<EmergencyProfile>({});
  const [sosHistory, setSosHistory] = useState<SOSEvent[]>([]);

  useEffect(() => {
    let mounted = true;
    (async () => {
      const [sec, settings, savedContacts, profile, history] = await Promise.all([
        SOSStore.getSecretConfig(),
        SOSStore.getSosSettings(),
        SOSStore.getContacts(),
        SOSStore.getEmergencyProfile(),
        SOSStore.getHistory(),
      ]);
      if (!mounted) return;
      setSecretConfig(sec);
      setSosSettings({ ...DEFAULT_SOS_SETTINGS, ...settings });
      setContacts(savedContacts);
      setEmergencyProfile(profile);
      setSosHistory(history);
      setIsSosHydrated(true);
    })();
    return () => {
      mounted = false;
    };
  }, []);

  const configureSecretAccess = useCallback(
    async (
      triggerItemKey: string,
      gestureType: 'double_tap' | 'long_press',
      password: string
    ) => {
      const cfg = await createSecretAccessConfig(
        triggerItemKey,
        gestureType,
        password
      );
      setSecretConfig(cfg);
      await SOSStore.setSecretConfig(cfg);
    },
    []
  );

  const verifySecretPassword = useCallback(
    async (password: string): Promise<boolean> => {
      if (!secretConfig) return false;
      return verifySosPassword(password, secretConfig);
    },
    [secretConfig]
  );

  const resetSecretAccess = useCallback(async () => {
    setSecretConfig(null);
    await SOSStore.setSecretConfig(null);
  }, []);

  const updateSosSettings = useCallback(async (partial: Partial<SOSSettings>) => {
    setSosSettings((prev) => {
      const next = { ...prev, ...partial };
      void SOSStore.setSosSettings(next);
      return next;
    });
  }, []);

  const saveContact = useCallback(async (contact: TrustedContact) => {
    setContacts((prev) => {
      const exists = prev.some((c) => c.id === contact.id);
      if (!exists && prev.length >= 4) {
        return prev;
      }
      const next = exists
        ? prev.map((c) => (c.id === contact.id ? contact : c))
        : [...prev, contact];
      void SOSStore.setContacts(next);
      return next;
    });
  }, []);

  const deleteContact = useCallback(async (id: string) => {
    setContacts((prev) => {
      const next = prev.filter((c) => c.id !== id);
      void SOSStore.setContacts(next);
      return next;
    });
  }, []);

  const toggleContactEnabled = useCallback(async (id: string) => {
    setContacts((prev) => {
      const next = prev.map((c) =>
        c.id === id ? { ...c, enabled: !c.enabled } : c
      );
      void SOSStore.setContacts(next);
      return next;
    });
  }, []);

  const saveEmergencyProfile = useCallback(async (profile: EmergencyProfile) => {
    setEmergencyProfile(profile);
    await SOSStore.setEmergencyProfile(profile);
  }, []);

  const addSosEvent = useCallback(async (event: SOSEvent) => {
    setSosHistory((prev) => {
      const next = [event, ...prev];
      void SOSStore.setHistory(next);
      return next;
    });
  }, []);

  const deleteSosEvent = useCallback(async (id: string) => {
    setSosHistory((prev) => {
      const next = prev.filter((e) => e.id !== id);
      void SOSStore.setHistory(next);
      return next;
    });
  }, []);

  const clearSosHistory = useCallback(async () => {
    setSosHistory([]);
    await SOSStore.setHistory([]);
  }, []);

  const value = useMemo<SOSContextValue>(
    () => ({
      isSosHydrated,
      secretConfig,
      sosSettings,
      contacts,
      emergencyProfile,
      sosHistory,
      configureSecretAccess,
      verifySecretPassword,
      resetSecretAccess,
      updateSosSettings,
      saveContact,
      deleteContact,
      toggleContactEnabled,
      saveEmergencyProfile,
      addSosEvent,
      deleteSosEvent,
      clearSosHistory,
    }),
    [
      isSosHydrated,
      secretConfig,
      sosSettings,
      contacts,
      emergencyProfile,
      sosHistory,
      configureSecretAccess,
      verifySecretPassword,
      resetSecretAccess,
      updateSosSettings,
      saveContact,
      deleteContact,
      toggleContactEnabled,
      saveEmergencyProfile,
      addSosEvent,
      deleteSosEvent,
      clearSosHistory,
    ]
  );

  return <SOSContext.Provider value={value}>{children}</SOSContext.Provider>;
}

export function useSOSState(): SOSContextValue {
  const ctx = useContext(SOSContext);
  if (!ctx) {
    throw new Error('useSOSState must be used within SOSProvider');
  }
  return ctx;
}
