import { Ionicons } from '@expo/vector-icons';
import React, { useEffect, useMemo, useState } from 'react';
import {
  Alert,
  Modal,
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

const SLOTS: { id: ReminderScheduleSlot; label: string }[] = [
  { id: 'morning', label: 'Morning' },
  { id: 'afternoon', label: 'Afternoon' },
  { id: 'evening', label: 'Evening' },
  { id: 'night', label: 'Night' },
  { id: 'custom', label: 'Custom' },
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

  const toggleDay = (dayId: number) => {
    setDaysOfWeek((prev) =>
      prev.includes(dayId) ? prev.filter((d) => d !== dayId) : [...prev, dayId]
    );
  };

  return (
    <View style={{ gap: Spacing.md }}>
      <View style={styles.sectionHeader}>
        <Text style={[Typography.h3, { color: colors.text }]}>
          Medicine Reminders
        </Text>
        <Pressable onPress={() => openEditor()}>
          <Text style={[Typography.bodyMedium, { color: colors.primary }]}>
            + Add Reminder
          </Text>
        </Pressable>
      </View>

      {(!exactAlarmOk || !notifOk) && (
        <Card style={{ gap: Spacing.xs }}>
          <DisclaimerBanner
            tone="warning"
            text={
              !notifOk
                ? 'Notification permission is disabled; reminders will not be visible.'
                : 'Exact alarm permission is restricted on Android 12+; reminders may be delayed by battery optimization.'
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

      <DisclaimerBanner
        tone="info"
        text="Each reminder uses its own Android notification channel and ringtone. Delivery can still be affected by OEM battery savers or Do Not Disturb."
      />

      {patientReminders.length === 0 ? (
        <EmptyState
          icon="alarm-outline"
          title="No reminders for this patient"
          description={`Create a schedule with an individual ringtone for ${patient.name}'s medicines.`}
          actionLabel="Add Reminder"
          onAction={() => openEditor()}
        />
      ) : (
        patientReminders.map((rem) => (
          <Card key={rem.id} style={{ gap: Spacing.xs }}>
            <View style={styles.remTop}>
              <View style={{ flex: 1 }}>
                <Text style={[Typography.h3, { color: colors.text }]}>
                  {rem.medicineName}
                  {rem.dosage ? ` • ${rem.dosage}` : ''}
                </Text>
                <Text style={[Typography.caption, { color: colors.textSecondary }]}>
                  {rem.timeHHmm} ({rem.slot}) • {rem.repeatType.replace('_', ' ')}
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

            <Text style={[Typography.small, { color: colors.textSecondary }]}>
              Dates: {rem.startDate}
              {rem.endDate ? ` to ${rem.endDate}` : ' (ongoing)'}
            </Text>

            <View style={styles.ringtoneTagRow}>
              <Ionicons
                name="musical-notes-outline"
                size={14}
                color={colors.primary}
              />
              <Text style={[Typography.small, { color: colors.primary }]}>
                Ringtone: {rem.ringtone.title}
              </Text>
            </View>

            <View style={styles.actionRow}>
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
                style={[styles.miniBtn, { borderColor: colors.primary }]}>
                <Text style={[Typography.small, { color: colors.primary }]}>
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
                style={[styles.miniBtn, { borderColor: colors.border }]}>
                <Text style={[Typography.small, { color: colors.textSecondary }]}>
                  Skip
                </Text>
              </Pressable>
              <Pressable
                onPress={() =>
                  void updateReminder(rem.id, {
                    status: rem.status === 'active' ? 'paused' : 'active',
                  })
                }
                style={[styles.miniBtn, { borderColor: colors.border }]}>
                <Text style={[Typography.small, { color: colors.text }]}>
                  {rem.status === 'active' ? 'Pause' : 'Resume'}
                </Text>
              </Pressable>
              <Pressable
                onPress={() => openEditor(rem)}
                style={[styles.miniBtn, { borderColor: colors.border }]}>
                <Text style={[Typography.small, { color: colors.text }]}>Edit</Text>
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
        patientAdherence.slice(0, 20).map((log) => (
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

      {/* Add / Edit Reminder Modal */}
      <Modal visible={modalOpen} transparent animationType="slide">
        <View style={styles.modalBackdrop}>
          <ScrollView
            contentContainerStyle={styles.modalScroll}
            keyboardShouldPersistTaps="handled">
            <View
              style={[
                styles.modalCard,
                { backgroundColor: colors.surface, borderColor: colors.border },
              ]}>
              <Text style={[Typography.h3, { color: colors.text }]}>
                {editing ? 'Edit Medicine Reminder' : 'New Medicine Reminder'}
              </Text>

              {activeMedicines.length > 0 && !editing && (
                <View style={{ gap: 6 }}>
                  <Text style={[Typography.small, { color: colors.textSecondary }]}>
                    Quick-pick from patient timeline:
                  </Text>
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
                            backgroundColor: colors.background,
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
                </View>
              )}

              <TextInput
                value={medName}
                onChangeText={setMedName}
                placeholder="Medicine Name *"
                placeholderTextColor={colors.textMuted}
                style={[
                  styles.input,
                  {
                    backgroundColor: colors.background,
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
                    backgroundColor: colors.background,
                    borderColor: colors.border,
                    color: colors.text,
                  },
                ]}
              />

              <Text style={[Typography.small, { color: colors.textSecondary }]}>
                Schedule Slot
              </Text>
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
                        styles.chip,
                        {
                          backgroundColor: active
                            ? colors.primarySoft
                            : colors.background,
                          borderColor: active ? colors.primary : colors.border,
                        },
                      ]}>
                      <Text
                        style={[
                          Typography.small,
                          { color: active ? colors.primaryDark : colors.text },
                        ]}>
                        {s.label}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>

              <View style={{ flexDirection: 'row', gap: 8 }}>
                <View style={{ flex: 1, gap: 4 }}>
                  <Text style={[Typography.small, { color: colors.textSecondary }]}>
                    Time (HH:MM)
                  </Text>
                  <TextInput
                    value={timeHHmm}
                    onChangeText={setTimeHHmm}
                    placeholder="08:00"
                    placeholderTextColor={colors.textMuted}
                    style={[
                      styles.input,
                      {
                        backgroundColor: colors.background,
                        borderColor: colors.border,
                        color: colors.text,
                      },
                    ]}
                  />
                </View>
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
                        backgroundColor: colors.background,
                        borderColor: colors.border,
                        color: colors.text,
                      },
                    ]}
                  />
                </View>
              </View>

              <TextInput
                value={endDate}
                onChangeText={setEndDate}
                placeholder="End Date (Optional, YYYY-MM-DD)"
                placeholderTextColor={colors.textMuted}
                style={[
                  styles.input,
                  {
                    backgroundColor: colors.background,
                    borderColor: colors.border,
                    color: colors.text,
                  },
                ]}
              />

              <Text style={[Typography.small, { color: colors.textSecondary }]}>
                Repeat Schedule
              </Text>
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
                            : colors.background,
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
                              : colors.background,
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

              {/* Individual Ringtone Section */}
              <View
                style={[
                  styles.ringtoneBox,
                  {
                    backgroundColor: colors.background,
                    borderColor: colors.border,
                  },
                ]}>
                <Text style={[Typography.bodyMedium, { color: colors.text }]}>
                  Reminder Ringtone: {ringtone.title}
                </Text>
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
                  <View style={{ maxHeight: 160, gap: 6, marginTop: 6 }}>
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
              </View>

              <Text style={[Typography.small, { color: colors.textSecondary }]}>
                Status
              </Text>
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
                            : colors.background,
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

              <View style={styles.modalActions}>
                {editing && (
                  <Button
                    title="Delete"
                    variant="danger"
                    onPress={() => {
                      Alert.alert('Delete Reminder', 'Remove this reminder?', [
                        { text: 'Cancel', style: 'cancel' },
                        {
                          text: 'Delete',
                          style: 'destructive',
                          onPress: async () => {
                            await deleteReminder(editing.id);
                            setModalOpen(false);
                          },
                        },
                      ]);
                    }}
                    style={{ flex: 1 }}
                  />
                )}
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
                  title={saving ? 'Saving...' : 'Save'}
                  onPress={() => void handleSave()}
                  disabled={saving}
                  style={{ flex: 1 }}
                />
              </View>
            </View>
          </ScrollView>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  remTop: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
  },
  ringtoneTagRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  actionRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginTop: 4,
  },
  miniBtn: {
    borderWidth: 1,
    borderRadius: Radii.pill,
    paddingHorizontal: 10,
    paddingVertical: 5,
  },
  logRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.55)',
    justifyContent: 'center',
    padding: Spacing.base,
  },
  modalScroll: {
    flexGrow: 1,
    justifyContent: 'center',
  },
  modalCard: {
    borderRadius: Radii.lg,
    borderWidth: 1,
    padding: Spacing.base,
    gap: Spacing.sm,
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
  ringtoneBox: {
    borderWidth: 1,
    borderRadius: Radii.md,
    padding: Spacing.sm,
    gap: Spacing.xs,
  },
  ringtoneOption: {
    paddingVertical: 8,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: 'rgba(148,163,184,0.3)',
  },
  modalActions: {
    flexDirection: 'row',
    gap: Spacing.sm,
    marginTop: Spacing.xs,
  },
});
