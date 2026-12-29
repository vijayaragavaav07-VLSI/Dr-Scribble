import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from 'react';
import { AppState } from 'react-native';

import {
  buildReminderChannelId,
  DEFAULT_RINGTONE,
  loadReminderInitialData,
  saveAdherenceLogs,
  saveReminders,
} from '@/family/reminder-store';
import { useFamilyState } from '@/family/use-family-state';
import { useAppState } from '@/hooks/use-app-state';
import {
  cancelNativeMedicineReminder,
  consumePendingNativeReminderActions,
  requestAndroidNotificationPermission,
  scheduleNativeMedicineReminder,
  subscribeToNativeReminderActions,
} from '@/sos/native-sos-bridge';
import type {
  AdherenceAction,
  AdherenceLog,
  MedicineReminder,
  ReminderRepeatType,
  ReminderRingtone,
  ReminderScheduleSlot,
  ReminderStatus,
} from '@/types';

export interface ReminderInput {
  patientId: string;
  medicineHistoryId?: string;
  medicineName: string;
  dosage?: string;
  instructions?: string;
  slot: ReminderScheduleSlot;
  timeHHmm: string;
  startDate: string;
  endDate?: string;
  repeatType: ReminderRepeatType;
  daysOfWeek?: number[];
  status: ReminderStatus;
  ringtone: ReminderRingtone;
}

interface ReminderContextValue {
  isRemindersLoaded: boolean;
  reminders: MedicineReminder[];
  adherenceLogs: AdherenceLog[];
  addReminder: (input: ReminderInput) => Promise<{
    reminder: MedicineReminder;
    soundFallback?: boolean;
  }>;
  updateReminder: (
    id: string,
    updates: Partial<Omit<ReminderInput, 'patientId'>>
  ) => Promise<{ soundFallback?: boolean }>;
  deleteReminder: (id: string) => Promise<void>;
  logAdherenceAction: (params: {
    reminderId: string;
    patientId: string;
    medicineName: string;
    action: AdherenceAction;
    scheduledTime?: string;
    actionTime?: string;
    notes?: string;
  }) => Promise<void>;
}

const ReminderContext = createContext<ReminderContextValue | null>(null);

export function ReminderProvider({ children }: { children: React.ReactNode }) {
  const { user, isHydrated } = useAppState();
  const { patients } = useFamilyState();
  const userId = user?.id;

  const [isRemindersLoaded, setIsRemindersLoaded] = useState(false);
  const [reminders, setReminders] = useState<MedicineReminder[]>([]);
  const [adherenceLogs, setAdherenceLogs] = useState<AdherenceLog[]>([]);

  const syncNativeReminder = useCallback(
    async (reminder: MedicineReminder) => {
      const patient = patients.find((p) => p.id === reminder.patientId);
      if (reminder.status !== 'active') {
        await cancelNativeMedicineReminder(reminder.id);
        return { soundFallback: false };
      }
      const res = await scheduleNativeMedicineReminder({
        id: reminder.id,
        patientId: reminder.patientId,
        patientName: patient?.name ?? 'Patient',
        medicineName: reminder.medicineName,
        dosage: reminder.dosage,
        instructions: reminder.instructions,
        timeHHmm: reminder.timeHHmm,
        startDate: reminder.startDate,
        endDate: reminder.endDate,
        repeatType: reminder.repeatType,
        daysOfWeek: reminder.daysOfWeek,
        status: reminder.status,
        channelId: reminder.channelId,
        soundUri: reminder.ringtone.uri,
      });
      return { soundFallback: Boolean(res.soundFallback) };
    },
    [patients]
  );

  useEffect(() => {
    if (!isHydrated) return;
    let mounted = true;
    (async () => {
      try {
        const [initialData, pendingActions] = await Promise.all([
          loadReminderInitialData(userId),
          consumePendingNativeReminderActions(),
        ]);
        const loadedReminders = initialData.reminders;
        const loadedLogs = initialData.adherenceLogs;
        if (!mounted) return;

        let mergedLogs = loadedLogs;
        if (pendingActions.length > 0) {
          const converted: AdherenceLog[] = pendingActions.map((p, idx) => ({
            id: `adh-${Date.now()}-${idx}-${Math.floor(Math.random() * 1000)}`,
            reminderId: p.reminderId,
            patientId: p.patientId,
            medicineName: p.medicineName,
            actionTime: p.actionTime,
            action: p.action,
          }));
          mergedLogs = [...converted, ...loadedLogs];
          await saveAdherenceLogs(userId, mergedLogs);
        }

        setReminders(loadedReminders);
        setAdherenceLogs(mergedLogs);
      } finally {
        if (mounted) setIsRemindersLoaded(true);
      }
    })();

    return () => {
      mounted = false;
    };
  }, [isHydrated, userId]);

  const logAdherenceAction = useCallback(
    async (params: {
      reminderId: string;
      patientId: string;
      medicineName: string;
      action: AdherenceAction;
      scheduledTime?: string;
      actionTime?: string;
      notes?: string;
    }) => {
      const entry: AdherenceLog = {
        id: `adh-${Date.now()}-${Math.floor(Math.random() * 10000)}`,
        reminderId: params.reminderId,
        patientId: params.patientId,
        medicineName: params.medicineName,
        scheduledTime: params.scheduledTime,
        actionTime: params.actionTime ?? new Date().toISOString(),
        action: params.action,
        notes: params.notes,
      };
      setAdherenceLogs((prev) => {
        const next = [entry, ...prev];
        void saveAdherenceLogs(userId, next);
        return next;
      });
    },
    [userId]
  );

  // Listen for notification Taken / Skip / Snooze actions while app is open or resumed
  useEffect(() => {
    const unsub = subscribeToNativeReminderActions((payload) => {
      void logAdherenceAction({
        reminderId: payload.reminderId,
        patientId: payload.patientId,
        medicineName: payload.medicineName,
        action: payload.action,
        actionTime: payload.actionTime,
      });
    });

    const appSub = AppState.addEventListener('change', (state) => {
      if (state === 'active') {
        void consumePendingNativeReminderActions().then((pending) => {
          if (pending.length === 0) return;
          pending.forEach((p) => {
            void logAdherenceAction({
              reminderId: p.reminderId,
              patientId: p.patientId,
              medicineName: p.medicineName,
              action: p.action,
              actionTime: p.actionTime,
            });
          });
        });
      }
    });

    return () => {
      unsub();
      appSub.remove();
    };
  }, [logAdherenceAction]);

  const addReminder = useCallback(
    async (input: ReminderInput) => {
      await requestAndroidNotificationPermission();
      const now = new Date().toISOString();
      const id = `rem-${Date.now()}-${Math.floor(Math.random() * 1000)}`;
      const ringtone = input.ringtone ?? DEFAULT_RINGTONE;
      const reminder: MedicineReminder = {
        id,
        patientId: input.patientId,
        medicineHistoryId: input.medicineHistoryId,
        medicineName: input.medicineName.trim(),
        dosage: input.dosage?.trim() || undefined,
        instructions: input.instructions?.trim() || undefined,
        slot: input.slot,
        timeHHmm: input.timeHHmm.trim() || '08:00',
        startDate: input.startDate.trim() || now.slice(0, 10),
        endDate: input.endDate?.trim() || undefined,
        repeatType: input.repeatType,
        daysOfWeek: input.daysOfWeek,
        status: input.status,
        ringtone,
        channelId: buildReminderChannelId(id, ringtone.uri),
        createdAt: now,
        updatedAt: now,
      };
      const next = [reminder, ...reminders];
      setReminders(next);
      await saveReminders(userId, next);
      const syncRes = await syncNativeReminder(reminder);
      return { reminder, soundFallback: syncRes.soundFallback };
    },
    [reminders, userId, syncNativeReminder]
  );

  const updateReminder = useCallback(
    async (
      id: string,
      updates: Partial<Omit<ReminderInput, 'patientId'>>
    ) => {
      const existing = reminders.find((r) => r.id === id);
      if (!existing) return { soundFallback: false };
      const nextRingtone = updates.ringtone ?? existing.ringtone;
      const updated: MedicineReminder = {
        ...existing,
        ...updates,
        medicineName:
          updates.medicineName !== undefined
            ? updates.medicineName.trim()
            : existing.medicineName,
        dosage:
          updates.dosage !== undefined
            ? updates.dosage.trim() || undefined
            : existing.dosage,
        instructions:
          updates.instructions !== undefined
            ? updates.instructions.trim() || undefined
            : existing.instructions,
        endDate:
          updates.endDate !== undefined
            ? updates.endDate.trim() || undefined
            : existing.endDate,
        ringtone: nextRingtone,
        channelId: buildReminderChannelId(id, nextRingtone.uri),
        updatedAt: new Date().toISOString(),
      };
      const next = reminders.map((r) => (r.id === id ? updated : r));
      setReminders(next);
      await saveReminders(userId, next);
      const syncRes = await syncNativeReminder(updated);
      return { soundFallback: syncRes.soundFallback };
    },
    [reminders, userId, syncNativeReminder]
  );

  const deleteReminder = useCallback(
    async (id: string) => {
      const next = reminders.filter((r) => r.id !== id);
      setReminders(next);
      await saveReminders(userId, next);
      await cancelNativeMedicineReminder(id);
    },
    [reminders, userId]
  );

  const value = useMemo(
    () => ({
      isRemindersLoaded,
      reminders,
      adherenceLogs,
      addReminder,
      updateReminder,
      deleteReminder,
      logAdherenceAction,
    }),
    [
      isRemindersLoaded,
      reminders,
      adherenceLogs,
      addReminder,
      updateReminder,
      deleteReminder,
      logAdherenceAction,
    ]
  );

  return (
    <ReminderContext.Provider value={value}>
      {children}
    </ReminderContext.Provider>
  );
}

export function useReminderState() {
  const ctx = useContext(ReminderContext);
  if (!ctx) {
    throw new Error('useReminderState must be used within ReminderProvider');
  }
  return ctx;
}
