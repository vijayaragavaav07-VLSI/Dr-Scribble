import { Ionicons } from '@expo/vector-icons';
import React, { useEffect, useMemo, useState } from 'react';
import {
  Alert,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';

import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { DisclaimerBanner } from '@/components/ui/DisclaimerBanner';
import { EmptyState } from '@/components/ui/EmptyState';
import { isReminderScheduledToday } from '@/family/family-dashboard';
import {
  DEFAULT_RINGTONE,
  getAdherenceForPatient,
  getRemindersForPatient,
  SLOT_PRESET_TIMES,
} from '@/family/reminder-store';
import { useReminderState } from '@/family/use-reminder-state';
import { useAppTheme } from '@/hooks/use-app-theme';
import {
  getNativeSosStatus,
  getNativeSystemRingtones,
  openNativeExactAlarmSettings,
  pickNativeCustomAudio,
  previewNativeRingtone,
  stopNativeRingtonePreview,
} from '@/sos/native-sos-bridge';
import { Radii, Spacing, Typography } from '@/theme';
import type {
  AdherenceAction,
  MedicineHistoryRecord,
  MedicineReminder,
  PatientProfile,
  ReminderRepeatType,
  ReminderRingtone,
  ReminderScheduleSlot,
  ReminderStatus,
} from '@/types';
import type { NativeSystemRingtone } from '../../../modules/native-sos';

const SLOTS: {
  id: ReminderScheduleSlot;
  label: string;
  time: string;
  icon: keyof typeof Ionicons.glyphMap;
}[] = [
  { id: 'morning', label: 'Morning', time: '08:00', icon: 'sunny-outline' },
  { id: 'afternoon', label: 'Afternoon', time: '13:00', icon: 'partly-sunny-outline' },
  { id: 'evening', label: 'Evening', time: '18:00', icon: 'cloudy-night-outline' },
  { id: 'night', label: 'Night', time: '21:00', icon: 'moon-outline' },
  { id: 'custom', label: 'Custom', time: '', icon: 'time-outline' },
];

const REPEATS: { id: ReminderRepeatType; label: string }[] = [
  { id: 'daily', label: 'Daily' },
  { id: 'weekdays', label: 'Weekdays' },
  { id: 'custom_days', label: 'Custom Days' },
  { id: 'once', label: 'Once' },
];

const WEEKDAYS = [
  { id: 1, label: 'Sun' },
  { id: 2, label: 'Mon' },
  { id: 3, label: 'Tue' },
  { id: 4, label: 'Wed' },
  { id: 5, label: 'Thu' },
  { id: 6, label: 'Fri' },
  { id: 7, label: 'Sat' },
];

const STATUSES: { id: ReminderStatus; label: string }[] = [
  { id: 'active', label: 'Active' },
  { id: 'paused', label: 'Paused' },
  { id: 'completed', label: 'Completed' },
];

type StatusFilter = 'all' | ReminderStatus;

function adherenceTone(action: AdherenceAction) {
  switch (action) {
    case 'taken':
      return 'success';
    case 'skipped':
      return 'warning';
    case 'snoozed':
      return 'primary';
  }
}

function format12Hour(hhmm: string): string {
  const [hRaw, mRaw] = hhmm.split(':');
  const h = Number(hRaw);
  const m = Number(mRaw);
  if (!Number.isFinite(h) || !Number.isFinite(m)) return hhmm;
  const suffix = h >= 12 ? 'PM' : 'AM';
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return `${String(h12).padStart(2, '0')}:${String(m).padStart(2, '0')} ${suffix}`;
}

function stepTime(hhmm: string, deltaMinutes: number): string {
  const [hRaw, mRaw] = hhmm.split(':');
  const h = Number.isFinite(Number(hRaw)) ? Number(hRaw) : 8;
  const m = Number.isFinite(Number(mRaw)) ? Number(mRaw) : 0;
  const total = ((h * 60 + m + deltaMinutes) % 1440 + 1440) % 1440;
  const nextH = Math.floor(total / 60);
  const nextM = total % 60;
  return `${String(nextH).padStart(2, '0')}:${String(nextM).padStart(2, '0')}`;
}

export function PatientRemindersSection({
  patient,
  activeMedicines,
}: {
  patient: PatientProfile;
  activeMedicines: MedicineHistoryRecord[];
}) {
  const { colors } = useAppTheme();
  const {
    reminders,
    adherenceLogs,
    addReminder,
    updateReminder,
    deleteReminder,
    logAdherenceAction,
  } = useReminderState();

  const patientReminders = useMemo(
    () => getRemindersForPatient(reminders, patient.id),
    [reminders, patient.id]
  );

  const patientAdherence = useMemo(
    () => getAdherenceForPatient(adherenceLogs, patient.id),
    [adherenceLogs, patient.id]
  );

  const takenCount = useMemo(
    () => patientAdherence.filter((l) => l.action === 'taken').length,
    [patientAdherence]
  );

  const todayReminders = useMemo(
    () => patientReminders.filter((r) => isReminderScheduledToday(r)),
    [patientReminders]
  );

  const nextUpcoming = useMemo(() => {
    const now = new Date();
    const nowHHmm = `${String(now.getHours()).padStart(2, '0')}:${String(
      now.getMinutes()
    ).padStart(2, '0')}`;
    const activeList = patientReminders.filter((r) => r.status === 'active');
    if (activeList.length === 0) return null;
    return (
      activeList.find((r) => r.timeHHmm >= nowHHmm) ?? activeList[0]
    );
  }, [patientReminders]);

  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');
  const filteredReminders = useMemo(() => {
    if (statusFilter === 'all') return patientReminders;
    return patientReminders.filter((r) => r.status === statusFilter);
  }, [patientReminders, statusFilter]);

  const [exactAlarmOk, setExactAlarmOk] = useState(true);
  const [notifOk, setNotifOk] = useState(true);
  const [systemRingtones, setSystemRingtones] = useState<NativeSystemRingtone[]>([]);

  // Modal state
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<MedicineReminder | null>(null);
  const [medName, setMedName] = useState('');
  const [dosage, setDosage] = useState('');
  const [instructions, setInstructions] = useState('');
  const [slot, setSlot] = useState<ReminderScheduleSlot>('morning');
  const [timeHHmm, setTimeHHmm] = useState('08:00');
  const [startDate, setStartDate] = useState(new Date().toISOString().slice(0, 10));
  const [endDate, setEndDate] = useState('');
  const [repeatType, setRepeatType] = useState<ReminderRepeatType>('daily');
  const [daysOfWeek, setDaysOfWeek] = useState<number[]>([2, 3, 4, 5, 6]);
  const [status, setStatus] = useState<ReminderStatus>('active');
  const [ringtone, setRingtone] = useState<ReminderRingtone>(DEFAULT_RINGTONE);
  const [ringtoneListOpen, setRingtoneListOpen] = useState(false);
  const [isPreviewing, setIsPreviewing] = useState(false);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    void getNativeSosStatus().then((st) => {
      if (st.supported) {
        setExactAlarmOk(st.canScheduleExactAlarms !== false);
        setNotifOk(st.notificationPermissionGranted);
      }
    });
    void getNativeSystemRingtones().then(setSystemRingtones);
    return () => {
      void stopNativeRingtonePreview();
    };
  }, []);

  const openEditor = (rem?: MedicineReminder) => {
    setRingtoneListOpen(false);
    setIsPreviewing(false);
    void stopNativeRingtonePreview();

    if (rem) {
      setEditing(rem);
      setMedName(rem.medicineName);
      setDosage(rem.dosage ?? '');
      setInstructions(rem.instructions ?? '');
      setSlot(rem.slot);
      setTimeHHmm(rem.timeHHmm);
      setStartDate(rem.startDate);
      setEndDate(rem.endDate ?? '');
      setRepeatType(rem.repeatType);
      setDaysOfWeek(rem.daysOfWeek ?? [2, 3, 4, 5, 6]);
      setStatus(rem.status);
      setRingtone(rem.ringtone);
    } else {
      setEditing(null);
      const firstMed = activeMedicines[0];
      setMedName(firstMed?.medicineName ?? '');
      setDosage(firstMed?.dosage ?? firstMed?.strength ?? '');
      setInstructions(firstMed?.instructions ?? '');
      setSlot('morning');
      setTimeHHmm(SLOT_PRESET_TIMES.morning);
      setStartDate(new Date().toISOString().slice(0, 10));
      setEndDate('');
      setRepeatType('daily');
      setDaysOfWeek([2, 3, 4, 5, 6]);
      setStatus('active');
      setRingtone(DEFAULT_RINGTONE);
    }
    setModalOpen(true);
  };

  const handleTogglePreview = async () => {
    if (isPreviewing) {
      await stopNativeRingtonePreview();
      setIsPreviewing(false);
      return;
    }
    const res = await previewNativeRingtone(ringtone.uri);
    if (!res.ok) {
      Alert.alert(
        'Preview Unavailable',
        res.error ?? 'Unable to preview this sound on the current device.'
      );
      return;
    }
    if (res.fallbackUsed) {
      Alert.alert(
        'Audio Fallback',
        'The custom audio file could not be accessed; previewing the default notification sound instead.'
      );
    }
    setIsPreviewing(true);
  };

  const handlePickCustomAudio = async () => {
    const picked = await pickNativeCustomAudio();
    if (picked) {
      setRingtone({
        uri: picked.uri,
        title: picked.title,
        sourceType: 'custom',
      });
    }
  };

  const handleSave = async () => {
    if (!medName.trim()) {
      Alert.alert('Medicine Required', 'Please enter a medicine name.');
      return;
    }
    if (!/^\d{2}:\d{2}$/.test(timeHHmm.trim())) {
      Alert.alert('Invalid Time', 'Enter reminder time in HH:MM format (e.g. 08:30).');
      return;
    }
    setSaving(true);
    await stopNativeRingtonePreview();
    setIsPreviewing(false);
    try {
      const payload = {
        medicineName: medName.trim(),
        dosage: dosage.trim() || undefined,
        instructions: instructions.trim() || undefined,
        slot,
        timeHHmm: timeHHmm.trim(),
        startDate: startDate.trim() || new Date().toISOString().slice(0, 10),
        endDate: endDate.trim() || undefined,
        repeatType,
        daysOfWeek: repeatType === 'custom_days' ? daysOfWeek : undefined,
        status,
        ringtone,
      };
      const res = editing
        ? await updateReminder(editing.id, payload)
        : await addReminder({ patientId: patient.id, ...payload });
      if (res.soundFallback) {
        Alert.alert(
          'Sound Fallback',
          'Selected custom audio was inaccessible; Android will use the default notification sound.'
        );
      }
      setModalOpen(false);
    } catch (err) {
      Alert.alert(
        'Save Failed',
        err instanceof Error ? err.message : 'Unable to save reminder.'
      );
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = (rem: MedicineReminder) => {
    Alert.alert(
      'Delete Reminder',
      `Remove reminder for ${rem.medicineName} (${format12Hour(rem.timeHHmm)})?`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete',
          style: 'destructive',
          onPress: () => void deleteReminder(rem.id),
        },
      ]
    );
  };

  const toggleDay = (dayId: number) => {
    setDaysOfWeek((prev) =>
      prev.includes(dayId) ? prev.filter((d) => d !== dayId) : [...prev, dayId]
    );
  };

  return (
    <View style={{ gap: Spacing.md }}>
      {/* Dashboard Header */}
      <View style={styles.sectionHeader}>
        <View style={{ flex: 1 }}>
          <Text style={[Typography.h2, { color: colors.text }]}>
            Medicine Reminders
          </Text>
          <Text style={[Typography.small, { color: colors.textSecondary }]}>
            {todayReminders.length} scheduled today • {patientReminders.length} total
          </Text>
        </View>
        <Button
          title="+ Add Reminder"
          onPress={() => openEditor()}
          style={{ minHeight: 38, paddingHorizontal: 14 }}
        />
      </View>

      {/* Next Upcoming Alarm Card */}
      {nextUpcoming && (
        <Card
          style={[
            styles.upcomingCard,
            {
              backgroundColor: colors.primarySoft,
              borderColor: colors.primary,
            },
          ]}>
          <View style={styles.upcomingRow}>
            <View
              style={[
                styles.upcomingIcon,
                { backgroundColor: colors.primary },
              ]}>
              <Ionicons name="alarm" size={22} color="#FFFFFF" />
            </View>
            <View style={{ flex: 1, gap: 2 }}>
              <Text
                style={[
                  Typography.small,
                  { color: colors.primaryDark, fontWeight: '700' },
                ]}>
                NEXT UPCOMING ALARM
              </Text>
              <Text style={[Typography.h3, { color: colors.text }]}>
                {format12Hour(nextUpcoming.timeHHmm)} — {nextUpcoming.medicineName}
              </Text>
              <Text style={[Typography.small, { color: colors.textSecondary }]}>
                {patient.name}
                {nextUpcoming.dosage ? ` • ${nextUpcoming.dosage}` : ''} •{' '}
                {nextUpcoming.ringtone.title}
              </Text>
            </View>
          </View>
        </Card>
      )}

      {(!exactAlarmOk || !notifOk) && (
        <Card style={{ gap: Spacing.xs }}>
          <DisclaimerBanner
            tone="warning"
            text={
              !notifOk
                ? 'Notification permission is disabled; medicine alarms will not be visible.'
                : 'Exact alarm permission is restricted on Android 12+; alarms may be delayed by battery optimization.'
            }
          />
          {!exactAlarmOk && (
            <Button
              title="Allow Exact Alarms"
              variant="outline"
              onPress={() => void openNativeExactAlarmSettings()}
            />
          )}
        </Card>
      )}

      {/* Status Filter Pills */}
      {patientReminders.length > 0 && (
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={{ gap: 8 }}>
          {(
            [
              { id: 'all', label: `All (${patientReminders.length})` },
              {
                id: 'active',
                label: `Active (${
                  patientReminders.filter((r) => r.status === 'active').length
                })`,
              },
              {
                id: 'paused',
                label: `Paused (${
                  patientReminders.filter((r) => r.status === 'paused').length
                })`,
              },
              {
                id: 'completed',
                label: `Completed (${
                  patientReminders.filter((r) => r.status === 'completed').length
                })`,
              },
            ] as const
          ).map((f) => {
            const active = statusFilter === f.id;
            return (
              <Pressable
                key={f.id}
                onPress={() => setStatusFilter(f.id)}
                style={[
                  styles.filterPill,
                  {
                    backgroundColor: active ? colors.primary : colors.surface,
                    borderColor: active ? colors.primary : colors.border,
                  },
                ]}>
                <Text
                  style={[
                    Typography.small,
                    {
                      color: active ? '#FFFFFF' : colors.text,
                      fontWeight: '700',
                    },
                  ]}>
                  {f.label}
                </Text>
              </Pressable>
            );
          })}
        </ScrollView>
      )}

      {/* Reminder List */}
      {patientReminders.length === 0 ? (
        <EmptyState
          icon="alarm-outline"
          title="No medicine alarms yet"
          description={`Set up a scheduled medicine alarm with a custom ringtone for ${patient.name}.`}
          actionLabel="+ Add Reminder"
          onAction={() => openEditor()}
        />
      ) : filteredReminders.length === 0 ? (
        <Card>
          <Text style={[Typography.caption, { color: colors.textSecondary }]}>
            No {statusFilter} reminders found for {patient.name}.
          </Text>
        </Card>
      ) : (
        filteredReminders.map((rem) => (
          <Card key={rem.id} style={styles.remCard}>
            <View style={styles.remTop}>
              <View
                style={[
                  styles.timePill,
                  { backgroundColor: colors.primarySoft },
                ]}>
                <Ionicons name="time-outline" size={14} color={colors.primaryDark} />
                <Text
                  style={[
                    Typography.captionMedium,
                    { color: colors.primaryDark, fontWeight: '700' },
                  ]}>
                  {format12Hour(rem.timeHHmm)}
                </Text>
              </View>
              <Badge
                label={rem.status.charAt(0).toUpperCase() + rem.status.slice(1)}
                tone={
                  rem.status === 'active'
                    ? 'success'
                    : rem.status === 'paused'
                      ? 'warning'
                      : 'primary'
                }
              />
            </View>

            <View style={{ gap: 2 }}>
              <Text style={[Typography.h3, { color: colors.text }]}>
                {rem.medicineName}
                {rem.dosage ? ` • ${rem.dosage}` : ''}
              </Text>
              <Text style={[Typography.small, { color: colors.textSecondary }]}>
                {patient.name} • {rem.slot.charAt(0).toUpperCase() + rem.slot.slice(1)} •{' '}
                {rem.repeatType.replace('_', ' ')}
              </Text>
              <Text style={[Typography.small, { color: colors.textMuted }]}>
                {rem.startDate}
                {rem.endDate ? ` → ${rem.endDate}` : ' (ongoing)'}
              </Text>
            </View>

            <View style={styles.ringtoneTagRow}>
              <Ionicons
                name="musical-notes-outline"
                size={14}
                color={colors.primary}
              />
              <Text
                style={[Typography.small, { color: colors.primary }]}
                numberOfLines={1}>
                {rem.ringtone.title}
              </Text>
            </View>

            <View
              style={[
                styles.actionBar,
                { borderTopColor: colors.border },
              ]}>
              <Pressable
                onPress={() =>
                  void logAdherenceAction({
                    reminderId: rem.id,
                    patientId: patient.id,
                    medicineName: rem.medicineName,
                    action: 'taken',
                    scheduledTime: rem.timeHHmm,
                  })
                }
                style={[
                  styles.actionChip,
                  {
                    backgroundColor: colors.primarySoft,
                    borderColor: colors.primary,
                  },
                ]}>
                <Ionicons name="checkmark" size={14} color={colors.primaryDark} />
                <Text
                  style={[
                    Typography.small,
                    { color: colors.primaryDark, fontWeight: '700' },
                  ]}>
                  Taken
                </Text>
              </Pressable>

              <Pressable
                onPress={() =>
                  void logAdherenceAction({
                    reminderId: rem.id,
                    patientId: patient.id,
                    medicineName: rem.medicineName,
                    action: 'skipped',
                    scheduledTime: rem.timeHHmm,
                  })
                }
                style={[styles.actionChip, { borderColor: colors.border }]}>
                <Text style={[Typography.small, { color: colors.textSecondary }]}>
                  Skip
                </Text>
              </Pressable>

              <Pressable
                onPress={() =>
                  void logAdherenceAction({
                    reminderId: rem.id,
                    patientId: patient.id,
                    medicineName: rem.medicineName,
                    action: 'snoozed',
                    scheduledTime: rem.timeHHmm,
                  })
                }
                style={[styles.actionChip, { borderColor: colors.border }]}>
                <Text style={[Typography.small, { color: colors.text }]}>
                  Snooze
                </Text>
              </Pressable>

              <View style={{ flex: 1 }} />

              <Pressable
                onPress={() =>
                  void updateReminder(rem.id, {
                    status: rem.status === 'active' ? 'paused' : 'active',
                  })
                }
                accessibilityLabel={rem.status === 'active' ? 'Pause' : 'Resume'}
                style={styles.iconActionBtn}>
                <Ionicons
                  name={rem.status === 'active' ? 'pause-outline' : 'play-outline'}
                  size={18}
                  color={colors.text}
                />
              </Pressable>

              <Pressable
                onPress={() => openEditor(rem)}
                accessibilityLabel="Edit reminder"
                style={styles.iconActionBtn}>
                <Ionicons
                  name="create-outline"
                  size={18}
                  color={colors.primary}
                />
              </Pressable>

              <Pressable
                onPress={() => handleDelete(rem)}
                accessibilityLabel="Delete reminder"
                style={styles.iconActionBtn}>
                <Ionicons name="trash-outline" size={18} color={colors.error} />
              </Pressable>
            </View>
          </Card>
        ))
      )}

      {/* Adherence History */}
      <View style={styles.sectionHeader}>
        <Text style={[Typography.h3, { color: colors.text }]}>
          Adherence History ({takenCount}/{patientAdherence.length} Taken)
        </Text>
      </View>

      {patientAdherence.length === 0 ? (
        <Card>
          <Text style={[Typography.caption, { color: colors.textSecondary }]}>
            No adherence actions recorded yet. Tap Taken, Skip, or Snooze on a reminder notification or card.
          </Text>
        </Card>
      ) : (
        patientAdherence.slice(0, 15).map((log) => (
          <Card key={log.id} style={styles.logRow}>
            <View style={{ flex: 1 }}>
              <Text style={[Typography.bodyMedium, { color: colors.text }]}>
                {log.medicineName}
              </Text>
              <Text style={[Typography.small, { color: colors.textSecondary }]}>
                {new Date(log.actionTime).toLocaleString()}
              </Text>
            </View>
            <Badge
              label={log.action.toUpperCase()}
              tone={adherenceTone(log.action)}
            />
          </Card>
        ))
      )}

      {/* Redesigned Add / Edit Reminder Modal */}
      <Modal
        visible={modalOpen}
        transparent
        animationType="slide"
        onRequestClose={() => {
          void stopNativeRingtonePreview();
          setIsPreviewing(false);
          setModalOpen(false);
        }}>
        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
          style={styles.modalBackdrop}>
          <View
            style={[
              styles.modalSheet,
              { backgroundColor: colors.surface, borderColor: colors.border },
            ]}>
            {/* Modal Header */}
            <View
              style={[
                styles.modalHeader,
                { borderBottomColor: colors.border },
              ]}>
              <View style={{ flex: 1 }}>
                <Text style={[Typography.h3, { color: colors.text }]}>
                  {editing ? 'Edit Medicine Alarm' : 'New Medicine Alarm'}
                </Text>
                <Text style={[Typography.small, { color: colors.textSecondary }]}>
                  Patient: {patient.name}
                </Text>
              </View>
              <Pressable
                onPress={() => {
                  void stopNativeRingtonePreview();
                  setIsPreviewing(false);
                  setModalOpen(false);
                }}
                style={styles.iconActionBtn}>
                <Ionicons name="close" size={22} color={colors.text} />
              </Pressable>
            </View>

            <ScrollView
              contentContainerStyle={styles.modalScrollContent}
              keyboardShouldPersistTaps="handled">
              {/* Section 1: Medicine & Dosage */}
              <View
                style={[
                  styles.formSection,
                  { backgroundColor: colors.background, borderColor: colors.border },
                ]}>
                <Text style={[Typography.captionMedium, { color: colors.primary }]}>
                  1. Medicine & Dose
                </Text>

                {activeMedicines.length > 0 && !editing && (
                  <ScrollView
                    horizontal
                    showsHorizontalScrollIndicator={false}
                    contentContainerStyle={{ gap: 8 }}>
                    {activeMedicines.slice(0, 8).map((m) => (
                      <Pressable
                        key={m.id}
                        onPress={() => {
                          setMedName(m.medicineName);
                          setDosage(m.dosage ?? m.strength ?? '');
                          setInstructions(m.instructions ?? '');
                        }}
                        style={[
                          styles.chip,
                          {
                            backgroundColor: colors.surface,
                            borderColor: colors.border,
                          },
                        ]}>
                        <Text style={[Typography.small, { color: colors.text }]}>
                          {m.medicineName}
                          {m.strength ? ` ${m.strength}` : ''}
                        </Text>
                      </Pressable>
                    ))}
                  </ScrollView>
                )}

                <TextInput
                  value={medName}
                  onChangeText={setMedName}
                  placeholder="Medicine Name *"
                  placeholderTextColor={colors.textMuted}
                  style={[
                    styles.input,
                    {
                      backgroundColor: colors.surface,
                      borderColor: colors.border,
                      color: colors.text,
                    },
                  ]}
                />

                <TextInput
                  value={dosage}
                  onChangeText={setDosage}
                  placeholder="Dosage (e.g. 500 mg, 1 tablet)"
                  placeholderTextColor={colors.textMuted}
                  style={[
                    styles.input,
                    {
                      backgroundColor: colors.surface,
                      borderColor: colors.border,
                      color: colors.text,
                    },
                  ]}
                />
              </View>

              {/* Section 2: Alarm Time & Quick Slots */}
              <View
                style={[
                  styles.formSection,
                  { backgroundColor: colors.background, borderColor: colors.border },
                ]}>
                <Text style={[Typography.captionMedium, { color: colors.primary }]}>
                  2. Alarm Time
                </Text>

                <View
                  style={[
                    styles.timeDisplayBox,
                    { backgroundColor: colors.surface, borderColor: colors.primary },
                  ]}>
                  <Text style={[Typography.h1, { color: colors.primaryDark }]}>
                    {format12Hour(timeHHmm)}
                  </Text>
                  <View style={styles.stepperRow}>
                    <Pressable
                      onPress={() => {
                        setSlot('custom');
                        setTimeHHmm((t) => stepTime(t, -60));
                      }}
                      style={[styles.stepBtn, { borderColor: colors.border }]}>
                      <Text style={[Typography.small, { color: colors.text }]}>
                        -1h
                      </Text>
                    </Pressable>
                    <Pressable
                      onPress={() => {
                        setSlot('custom');
                        setTimeHHmm((t) => stepTime(t, -5));
                      }}
                      style={[styles.stepBtn, { borderColor: colors.border }]}>
                      <Text style={[Typography.small, { color: colors.text }]}>
                        -5m
                      </Text>
                    </Pressable>
                    <Pressable
                      onPress={() => {
                        setSlot('custom');
                        setTimeHHmm((t) => stepTime(t, 5));
                      }}
                      style={[styles.stepBtn, { borderColor: colors.border }]}>
                      <Text style={[Typography.small, { color: colors.text }]}>
                        +5m
                      </Text>
                    </Pressable>
                    <Pressable
                      onPress={() => {
                        setSlot('custom');
                        setTimeHHmm((t) => stepTime(t, 60));
                      }}
                      style={[styles.stepBtn, { borderColor: colors.border }]}>
                      <Text style={[Typography.small, { color: colors.text }]}>
                        +1h
                      </Text>
                    </Pressable>
                  </View>
                </View>

                <View style={styles.chipWrap}>
                  {SLOTS.map((s) => {
                    const active = slot === s.id;
                    return (
                      <Pressable
                        key={s.id}
                        onPress={() => {
                          setSlot(s.id);
                          if (s.id !== 'custom') {
                            setTimeHHmm(SLOT_PRESET_TIMES[s.id]);
                          }
                        }}
                        style={[
                          styles.slotCard,
                          {
                            backgroundColor: active
                              ? colors.primarySoft
                              : colors.surface,
                            borderColor: active ? colors.primary : colors.border,
                          },
                        ]}>
                        <Ionicons
                          name={s.icon}
                          size={16}
                          color={active ? colors.primaryDark : colors.textSecondary}
                        />
                        <Text
                          style={[
                            Typography.small,
                            {
                              color: active ? colors.primaryDark : colors.text,
                              fontWeight: active ? '700' : '500',
                            },
                          ]}>
                          {s.label}
                        </Text>
                      </Pressable>
                    );
                  })}
                </View>

                <View style={{ gap: 4 }}>
                  <Text style={[Typography.small, { color: colors.textSecondary }]}>
                    Exact Time (24h HH:MM)
                  </Text>
                  <TextInput
                    value={timeHHmm}
                    onChangeText={(v) => {
                      setSlot('custom');
                      setTimeHHmm(v);
                    }}
                    placeholder="08:00"
                    placeholderTextColor={colors.textMuted}
                    style={[
                      styles.input,
                      {
                        backgroundColor: colors.surface,
                        borderColor: colors.border,
                        color: colors.text,
                      },
                    ]}
                  />
                </View>
              </View>

              {/* Section 3: Dates & Repeat */}
              <View
                style={[
                  styles.formSection,
                  { backgroundColor: colors.background, borderColor: colors.border },
                ]}>
                <Text style={[Typography.captionMedium, { color: colors.primary }]}>
                  3. Dates & Repeat Schedule
                </Text>

                <View style={{ flexDirection: 'row', gap: 8 }}>
                  <View style={{ flex: 1, gap: 4 }}>
                    <Text style={[Typography.small, { color: colors.textSecondary }]}>
                      Start Date
                    </Text>
                    <TextInput
                      value={startDate}
                      onChangeText={setStartDate}
                      placeholder="YYYY-MM-DD"
                      placeholderTextColor={colors.textMuted}
                      style={[
                        styles.input,
                        {
                          backgroundColor: colors.surface,
                          borderColor: colors.border,
                          color: colors.text,
                        },
                      ]}
                    />
                  </View>
                  <View style={{ flex: 1, gap: 4 }}>
                    <Text style={[Typography.small, { color: colors.textSecondary }]}>
                      End Date (Optional)
                    </Text>
                    <TextInput
                      value={endDate}
                      onChangeText={setEndDate}
                      placeholder="YYYY-MM-DD"
                      placeholderTextColor={colors.textMuted}
                      style={[
                        styles.input,
                        {
                          backgroundColor: colors.surface,
                          borderColor: colors.border,
                          color: colors.text,
                        },
                      ]}
                    />
                  </View>
                </View>

                <View style={styles.chipWrap}>
                  {REPEATS.map((r) => {
                    const active = repeatType === r.id;
                    return (
                      <Pressable
                        key={r.id}
                        onPress={() => setRepeatType(r.id)}
                        style={[
                          styles.chip,
                          {
                            backgroundColor: active
                              ? colors.primarySoft
                              : colors.surface,
                            borderColor: active ? colors.primary : colors.border,
                          },
                        ]}>
                        <Text
                          style={[
                            Typography.small,
                            { color: active ? colors.primaryDark : colors.text },
                          ]}>
                          {r.label}
                        </Text>
                      </Pressable>
                    );
                  })}
                </View>

                {repeatType === 'custom_days' && (
                  <View style={styles.chipWrap}>
                    {WEEKDAYS.map((d) => {
                      const active = daysOfWeek.includes(d.id);
                      return (
                        <Pressable
                          key={d.id}
                          onPress={() => toggleDay(d.id)}
                          style={[
                            styles.chip,
                            {
                              backgroundColor: active
                                ? colors.primarySoft
                                : colors.surface,
                              borderColor: active ? colors.primary : colors.border,
                            },
                          ]}>
                          <Text
                            style={[
                              Typography.small,
                              { color: active ? colors.primaryDark : colors.text },
                            ]}>
                            {d.label}
                          </Text>
                        </Pressable>
                      );
                    })}
                  </View>
                )}
              </View>

              {/* Section 4: Ringtone & Status */}
              <View
                style={[
                  styles.formSection,
                  { backgroundColor: colors.background, borderColor: colors.border },
                ]}>
                <Text style={[Typography.captionMedium, { color: colors.primary }]}>
                  4. Alarm Ringtone & Status
                </Text>

                <View style={styles.ringtoneTagRow}>
                  <Ionicons
                    name="musical-notes"
                    size={16}
                    color={colors.primary}
                  />
                  <Text style={[Typography.bodyMedium, { color: colors.text, flex: 1 }]}>
                    {ringtone.title}
                  </Text>
                </View>

                <View style={styles.chipWrap}>
                  <Button
                    title={isPreviewing ? 'Stop Preview' : 'Preview'}
                    variant="outline"
                    onPress={() => void handleTogglePreview()}
                    style={{ minHeight: 36, paddingHorizontal: 12 }}
                  />
                  <Button
                    title="System Ringtones"
                    variant="secondary"
                    onPress={() => setRingtoneListOpen((o) => !o)}
                    style={{ minHeight: 36, paddingHorizontal: 12 }}
                  />
                  <Button
                    title="Custom Audio"
                    variant="outline"
                    onPress={() => void handlePickCustomAudio()}
                    style={{ minHeight: 36, paddingHorizontal: 12 }}
                  />
                </View>

                {ringtoneListOpen && (
                  <View style={{ maxHeight: 160, marginTop: 4 }}>
                    <ScrollView nestedScrollEnabled>
                      <Pressable
                        onPress={() => {
                          setRingtone(DEFAULT_RINGTONE);
                          setRingtoneListOpen(false);
                        }}
                        style={styles.ringtoneOption}>
                        <Text style={[Typography.small, { color: colors.text }]}>
                          System Default Sound
                        </Text>
                      </Pressable>
                      {systemRingtones.map((rt) => (
                        <Pressable
                          key={rt.uri}
                          onPress={() => {
                            setRingtone({
                              uri: rt.uri,
                              title: rt.title,
                              sourceType: 'system',
                            });
                            setRingtoneListOpen(false);
                          }}
                          style={styles.ringtoneOption}>
                          <Text
                            style={[Typography.small, { color: colors.text }]}
                            numberOfLines={1}>
                            {rt.title} ({rt.type})
                          </Text>
                        </Pressable>
                      ))}
                    </ScrollView>
                  </View>
                )}

                <View style={styles.chipWrap}>
                  {STATUSES.map((st) => {
                    const active = status === st.id;
                    return (
                      <Pressable
                        key={st.id}
                        onPress={() => setStatus(st.id)}
                        style={[
                          styles.chip,
                          {
                            backgroundColor: active
                              ? colors.primarySoft
                              : colors.surface,
                            borderColor: active ? colors.primary : colors.border,
                          },
                        ]}>
                        <Text
                          style={[
                            Typography.small,
                            { color: active ? colors.primaryDark : colors.text },
                          ]}>
                          {st.label}
                        </Text>
                      </Pressable>
                    );
                  })}
                </View>
              </View>
            </ScrollView>

            {/* Sticky Footer Actions */}
            <View
              style={[
                styles.modalFooter,
                { borderTopColor: colors.border },
              ]}>
              <Button
                title="Cancel"
                variant="outline"
                onPress={() => {
                  void stopNativeRingtonePreview();
                  setIsPreviewing(false);
                  setModalOpen(false);
                }}
                style={{ flex: 1 }}
              />
              <Button
                title={saving ? 'Saving...' : 'Save Reminder'}
                onPress={() => void handleSave()}
                disabled={saving}
                style={{ flex: 2 }}
              />
            </View>
          </View>
        </KeyboardAvoidingView>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.sm,
  },
  upcomingCard: {
    borderWidth: 1,
  },
  upcomingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.md,
  },
  upcomingIcon: {
    width: 44,
    height: 44,
    borderRadius: Radii.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  filterPill: {
    borderWidth: 1,
    borderRadius: Radii.pill,
    paddingHorizontal: 14,
    paddingVertical: 7,
  },
  remCard: {
    gap: Spacing.sm,
  },
  remTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.sm,
  },
  timePill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: Radii.pill,
  },
  ringtoneTagRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  actionBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingTop: Spacing.sm,
    borderTopWidth: 1,
  },
  actionChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    borderWidth: 1,
    borderRadius: Radii.pill,
    paddingHorizontal: 10,
    paddingVertical: 5,
  },
  iconActionBtn: {
    padding: 6,
  },
  logRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(2, 11, 38, 0.55)',
    justifyContent: 'flex-end',
  },
  modalSheet: {
    maxHeight: '90%',
    borderTopLeftRadius: Radii.xl,
    borderTopRightRadius: Radii.xl,
    borderWidth: 1,
    overflow: 'hidden',
  },
  modalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: Spacing.base,
    paddingVertical: Spacing.sm,
    borderBottomWidth: 1,
  },
  modalScrollContent: {
    padding: Spacing.base,
    gap: Spacing.md,
  },
  formSection: {
    borderWidth: 1,
    borderRadius: Radii.lg,
    padding: Spacing.md,
    gap: Spacing.sm,
  },
  timeDisplayBox: {
    borderWidth: 1,
    borderRadius: Radii.md,
    padding: Spacing.sm,
    alignItems: 'center',
    gap: Spacing.xs,
  },
  stepperRow: {
    flexDirection: 'row',
    gap: 8,
  },
  stepBtn: {
    borderWidth: 1,
    borderRadius: Radii.pill,
    paddingHorizontal: 12,
    paddingVertical: 5,
  },
  slotCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    borderWidth: 1,
    borderRadius: Radii.pill,
    paddingHorizontal: 11,
    paddingVertical: 6,
  },
  input: {
    borderWidth: 1,
    borderRadius: Radii.md,
    paddingHorizontal: Spacing.md,
    paddingVertical: 9,
    fontSize: 15,
  },
  chipWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  chip: {
    borderWidth: 1,
    borderRadius: Radii.pill,
    paddingHorizontal: 12,
    paddingVertical: 6,
  },
  ringtoneOption: {
    paddingVertical: 8,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: 'rgba(148,163,184,0.3)',
  },
  modalFooter: {
    flexDirection: 'row',
    gap: Spacing.sm,
    padding: Spacing.base,
    borderTopWidth: 1,
  },
});
