import { Ionicons } from '@expo/vector-icons';
import { Image } from 'expo-image';
import * as ImagePicker from 'expo-image-picker';
import { useRouter } from 'expo-router';
import React, { useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { DisclaimerBanner } from '@/components/ui/DisclaimerBanner';
import { EmptyState } from '@/components/ui/EmptyState';
import {
  buildFamilyActivityTimeline,
  buildPatientDashboardSummaries,
  buildTodayFamilyReminders,
  summarizeDailyAdherence,
  type TodayReminderStatus,
} from '@/family/family-dashboard';
import { useFamilyState } from '@/family/use-family-state';
import { useReminderState } from '@/family/use-reminder-state';
import { useAppState } from '@/hooks/use-app-state';
import { useAppTheme } from '@/hooks/use-app-theme';
import { persistImageLocally } from '@/scanner/image-processor';
import { Radii, Spacing, Typography } from '@/theme';
import type { PatientProfile, PatientRelationship } from '@/types';

const RELATIONSHIPS: { id: PatientRelationship; label: string }[] = [
  { id: 'self', label: 'Self' },
  { id: 'father', label: 'Father' },
  { id: 'mother', label: 'Mother' },
  { id: 'child', label: 'Child' },
  { id: 'grandfather', label: 'Grandfather' },
  { id: 'grandmother', label: 'Grandmother' },
  { id: 'custom', label: 'Custom' },
];

function reminderStatusTone(status: TodayReminderStatus) {
  switch (status) {
    case 'taken':
      return 'success';
    case 'skipped':
      return 'warning';
    case 'snoozed':
      return 'primary';
    default:
      return 'neutral';
  }
}

export default function FamilyHealthScreen() {
  const { colors } = useAppTheme();
  const { documents } = useAppState();
  const {
    isFamilyLoaded,
    familyError,
    patients,
    defaultPatient,
    medicineHistory,
    addPatient,
    updatePatient,
    deletePatient,
  } = useFamilyState();
  const { isRemindersLoaded, reminders, adherenceLogs, logAdherenceAction } =
    useReminderState();
  const router = useRouter();

  const todayReminders = useMemo(
    () => buildTodayFamilyReminders(patients, reminders, adherenceLogs),
    [patients, reminders, adherenceLogs]
  );

  const dailySummary = useMemo(
    () => summarizeDailyAdherence(todayReminders),
    [todayReminders]
  );

  const patientSummaries = useMemo(
    () =>
      buildPatientDashboardSummaries(
        patients,
        defaultPatient.id,
        documents,
        medicineHistory,
        reminders,
        todayReminders
      ),
    [
      patients,
      defaultPatient.id,
      documents,
      medicineHistory,
      reminders,
      todayReminders,
    ]
  );

  const [activityModalOpen, setActivityModalOpen] = useState(false);
  const [todayExpanded, setTodayExpanded] = useState(false);

  const recentActivity = useMemo(
    () =>
      buildFamilyActivityTimeline(
        patients,
        defaultPatient.id,
        documents,
        medicineHistory,
        adherenceLogs,
        20
      ),
    [patients, defaultPatient.id, documents, medicineHistory, adherenceLogs]
  );

  const visibleRecentActivity = useMemo(
    () => recentActivity.slice(0, 4),
    [recentActivity]
  );

  const adherencePercent =
    dailySummary.total > 0
      ? Math.round((dailySummary.taken / dailySummary.total) * 100)
      : null;

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<PatientProfile | null>(null);
  const [name, setName] = useState('');
  const [relationship, setRelationship] = useState<PatientRelationship>('father');
  const [customRelationship, setCustomRelationship] = useState('');
  const [dateOfBirth, setDateOfBirth] = useState('');
  const [photoUri, setPhotoUri] = useState<string | undefined>(undefined);
  const [notes, setNotes] = useState('');
  const [saving, setSaving] = useState(false);

  const openEditor = (patient?: PatientProfile) => {
    if (patient) {
      setEditing(patient);
      setName(patient.name);
      setRelationship(patient.relationship);
      setCustomRelationship(patient.customRelationship ?? '');
      setDateOfBirth(patient.dateOfBirth ?? '');
      setPhotoUri(patient.photoUri);
      setNotes(patient.notes ?? '');
    } else {
      setEditing(null);
      setName('');
      setRelationship('father');
      setCustomRelationship('');
      setDateOfBirth('');
      setPhotoUri(undefined);
      setNotes('');
    }
    setModalOpen(true);
  };

  const handlePickPhoto = async () => {
    try {
      const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (!perm.granted) {
        Alert.alert(
          'Permission Needed',
          'Please allow photo library access to set a profile photo.'
        );
        return;
      }
      const res = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ['images'],
        allowsEditing: true,
        aspect: [1, 1],
        quality: 0.75,
      });
      if (!res.canceled && res.assets?.[0]?.uri) {
        const persisted = await persistImageLocally(res.assets[0].uri);
        setPhotoUri(persisted);
      }
    } catch (err) {
      Alert.alert(
        'Photo Error',
        err instanceof Error ? err.message : 'Unable to select photo.'
      );
    }
  };

  const handleSave = async () => {
    if (!name.trim()) {
      Alert.alert('Name Required', 'Please enter the patient name.');
      return;
    }
    if (relationship === 'custom' && !customRelationship.trim()) {
      Alert.alert(
        'Relationship Required',
        'Please specify the custom relationship.'
      );
      return;
    }
    setSaving(true);
    try {
      if (editing) {
        await updatePatient(editing.id, {
          name,
          relationship,
          customRelationship,
          dateOfBirth,
          photoUri,
          notes,
        });
      } else {
        await addPatient({
          name,
          relationship,
          customRelationship,
          dateOfBirth,
          photoUri,
          notes,
        });
      }
      setModalOpen(false);
    } catch (err) {
      Alert.alert(
        'Save Failed',
        err instanceof Error ? err.message : 'Unable to save patient profile.'
      );
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = (patient: PatientProfile) => {
    if (patient.isDefault || patients.length <= 1) {
      Alert.alert(
        'Cannot Delete',
        'The default patient profile cannot be deleted.'
      );
      return;
    }
    Alert.alert(
      'Delete Patient Profile',
      `Remove ${patient.name} and their local medicine timeline? Saved prescription PDFs in the Document Library will remain unless deleted there.`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete',
          style: 'destructive',
          onPress: async () => {
            try {
              await deletePatient(patient.id);
              setModalOpen(false);
            } catch (err) {
              Alert.alert(
                'Delete Failed',
                err instanceof Error ? err.message : 'Unable to delete profile.'
              );
            }
          },
        },
      ]
    );
  };

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: colors.background }]}>
      <View style={styles.header}>
        <Pressable
          onPress={() => router.back()}
          accessibilityLabel="Go back"
          style={styles.iconBtn}>
          <Ionicons name="arrow-back" size={22} color={colors.text} />
        </Pressable>
        <View style={{ flex: 1 }}>
          <Text style={[Typography.h2, { color: colors.text }]}>Family Health</Text>
          <Text style={[Typography.small, { color: colors.textSecondary }]}>
            Manage your family&apos;s care
          </Text>
        </View>
        <Pressable
          onPress={() => openEditor()}
          accessibilityLabel="Add Family Member"
          style={[styles.addMemberBtn, { backgroundColor: colors.primary }]}>
          <Ionicons name="person-add-outline" size={16} color="#FFFFFF" />
          <Text style={styles.addMemberBtnText}>Add</Text>
        </Pressable>
      </View>

      <ScrollView
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}>
        {familyError && (
          <DisclaimerBanner tone="warning" text={familyError} />
        )}

        {!isFamilyLoaded || !isRemindersLoaded ? (
          <Card style={styles.loadingCard}>
            <ActivityIndicator size="small" color={colors.primary} />
            <Text style={[Typography.caption, { color: colors.textSecondary }]}>
              Loading family dashboard...
            </Text>
          </Card>
        ) : (
          <>
            {/* Compact Today's Adherence Summary */}
            <Card style={styles.compactSummaryCard}>
              <View style={styles.sectionHeaderRow}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                  <Ionicons name="pulse-outline" size={18} color={colors.primary} />
                  <Text style={[Typography.bodyMedium, { color: colors.text, fontWeight: '700' }]}>
                    Today&apos;s Adherence
                  </Text>
                </View>
                <Badge
                  label={
                    adherencePercent !== null
                      ? `${adherencePercent}% (${dailySummary.taken}/${dailySummary.total})`
                      : 'No doses today'
                  }
                  tone={
                    adherencePercent === 100
                      ? 'success'
                      : adherencePercent !== null
                        ? 'primary'
                        : 'neutral'
                  }
                />
              </View>

              <View style={styles.compactStatRow}>
                {[
                  { label: 'Taken', value: dailySummary.taken, color: '#16A34A' },
                  { label: 'Pending', value: dailySummary.pending, color: colors.primary },
                  { label: 'Skipped', value: dailySummary.skipped, color: '#D97706' },
                  { label: 'Snoozed', value: dailySummary.snoozed, color: colors.textSecondary },
                ].map((stat) => (
                  <View
                    key={stat.label}
                    style={[
                      styles.compactStatItem,
                      { backgroundColor: colors.background },
                    ]}>
                    <Text style={[Typography.h3, { color: stat.color }]}>
                      {stat.value}
                    </Text>
                    <Text style={[Typography.small, { color: colors.textSecondary }]}>
                      {stat.label}
                    </Text>
                  </View>
                ))}
              </View>

              {todayReminders.length > 0 && (
                <Pressable
                  onPress={() => setTodayExpanded((e) => !e)}
                  style={[
                    styles.todayToggleRow,
                    { borderTopColor: colors.border },
                  ]}>
                  <Text style={[Typography.small, { color: colors.primary, fontWeight: '600' }]}>
                    {todayExpanded
                      ? 'Hide today’s doses'
                      : `View today’s ${todayReminders.length} scheduled dose${
                          todayReminders.length === 1 ? '' : 's'
                        }`}
                  </Text>
                  <Ionicons
                    name={todayExpanded ? 'chevron-up' : 'chevron-down'}
                    size={16}
                    color={colors.primary}
                  />
                </Pressable>
              )}

              {todayExpanded &&
                todayReminders.map((item) => (
                  <View
                    key={item.reminder.id}
                    style={[
                      styles.inlineDoseRow,
                      { borderTopColor: colors.border },
                    ]}>
                    <View style={{ flex: 1 }}>
                      <Text
                        style={[Typography.captionMedium, { color: colors.text }]}
                        numberOfLines={1}>
                        {item.patient.name} • {item.reminder.medicineName}
                      </Text>
                      <Text style={[Typography.small, { color: colors.textSecondary }]}>
                        {item.reminder.timeHHmm} ({item.reminder.slot})
                      </Text>
                    </View>
                    <Badge
                      label={
                        item.status.charAt(0).toUpperCase() + item.status.slice(1)
                      }
                      tone={reminderStatusTone(item.status)}
                    />
                    {item.status === 'pending' && (
                      <Pressable
                        onPress={() =>
                          void logAdherenceAction({
                            reminderId: item.reminder.id,
                            patientId: item.patient.id,
                            medicineName: item.reminder.medicineName,
                            action: 'taken',
                            scheduledTime: item.reminder.timeHHmm,
                          })
                        }
                        style={[
                          styles.inlineTakeBtn,
                          { backgroundColor: colors.primarySoft },
                        ]}>
                        <Ionicons
                          name="checkmark"
                          size={14}
                          color={colors.primaryDark}
                        />
                      </Pressable>
                    )}
                  </View>
                ))}
            </Card>

            {/* Family Members Section */}
            <View style={styles.sectionHeaderRow}>
              <Text style={[Typography.h3, { color: colors.text }]}>
                Family Members ({patientSummaries.length})
              </Text>
              <Pressable onPress={() => openEditor()}>
                <Text style={[Typography.small, { color: colors.primary, fontWeight: '700' }]}>
                  + Add Member
                </Text>
              </Pressable>
            </View>

            {patientSummaries.length === 0 ? (
              <EmptyState
                icon="people-outline"
                title="No family profiles yet"
                description="Add a patient profile to organize prescriptions and track separate medicine timelines."
                actionLabel="Add Family Member"
                onAction={() => openEditor()}
              />
            ) : (
              patientSummaries.map((summary) => {
                const { patient } = summary;
                const initials = patient.name
                  .trim()
                  .split(/\s+/)
                  .slice(0, 2)
                  .map((w) => w[0]?.toUpperCase() ?? '')
                  .join('');

                return (
                  <Pressable
                    key={patient.id}
                    onPress={() =>
                      router.push({
                        pathname: '/family/[id]',
                        params: { id: patient.id },
                      })
                    }>
                    <Card style={styles.patientCard}>
                      <View style={styles.patientTopRow}>
                        {patient.photoUri ? (
                          <Image
                            source={{ uri: patient.photoUri }}
                            style={styles.avatarImage}
                            contentFit="cover"
                          />
                        ) : (
                          <View
                            style={[
                              styles.avatarPlaceholder,
                              { backgroundColor: colors.primarySoft },
                            ]}>
                            <Text
                              style={[
                                Typography.h3,
                                { color: colors.primaryDark },
                              ]}>
                              {initials || 'P'}
                            </Text>
                          </View>
                        )}

                        <View style={{ flex: 1, gap: 3 }}>
                          <View style={styles.nameRow}>
                            <Text
                              style={[Typography.h3, { color: colors.text }]}
                              numberOfLines={1}>
                              {patient.name}
                            </Text>
                            {patient.isDefault && (
                              <Badge label="Default" tone="primary" />
                            )}
                          </View>
                          <View style={styles.badgeRow}>
                            <Badge
                              label={summary.relationshipLabel}
                              tone="neutral"
                            />
                            {summary.todayTotalCount > 0 && (
                              <Badge
                                label={`Today ${summary.todayTakenCount}/${summary.todayTotalCount}`}
                                tone={
                                  summary.todayTakenCount ===
                                  summary.todayTotalCount
                                    ? 'success'
                                    : 'primary'
                                }
                              />
                            )}
                          </View>
                        </View>

                        <View style={styles.viewDetailsPill}>
                          <Text
                            style={[
                              Typography.small,
                              { color: colors.primary, fontWeight: '600' },
                            ]}>
                            View Details
                          </Text>
                          <Ionicons
                            name="chevron-forward"
                            size={16}
                            color={colors.primary}
                          />
                        </View>
                      </View>

                      <View
                        style={[
                          styles.statsRow,
                          { borderTopColor: colors.border },
                        ]}>
                        <View style={styles.statItem}>
                          <Ionicons
                            name="medkit-outline"
                            size={14}
                            color={colors.primary}
                          />
                          <Text style={[Typography.small, { color: colors.text }]}>
                            {summary.activeMedicinesCount} Active
                          </Text>
                        </View>
                        <View style={styles.statItem}>
                          <Ionicons
                            name="alarm-outline"
                            size={14}
                            color={colors.primary}
                          />
                          <Text style={[Typography.small, { color: colors.text }]}>
                            {summary.upcomingRemindersCount} Reminders
                          </Text>
                        </View>
                        <View style={styles.statItem}>
                          <Ionicons
                            name="document-text-outline"
                            size={14}
                            color={colors.primary}
                          />
                          <Text style={[Typography.small, { color: colors.text }]}>
                            {summary.prescriptionCount} Rx
                          </Text>
                        </View>
                      </View>
                    </Card>
                  </Pressable>
                );
              })
            )}

            {/* Compact Recent Family Activity */}
            <View style={styles.sectionHeaderRow}>
              <Text style={[Typography.h3, { color: colors.text }]}>
                Recent Family Activity
              </Text>
              {recentActivity.length > 4 && (
                <Pressable onPress={() => setActivityModalOpen(true)}>
                  <Text
                    style={[
                      Typography.small,
                      { color: colors.primary, fontWeight: '700' },
                    ]}>
                    Full History
                  </Text>
                </Pressable>
              )}
            </View>

            {visibleRecentActivity.length === 0 ? (
              <Card>
                <Text
                  style={[
                    Typography.caption,
                    { color: colors.textSecondary },
                  ]}>
                  Prescription scans, medicine updates, and adherence actions will appear here.
                </Text>
              </Card>
            ) : (
              visibleRecentActivity.map((act) => (
                <Pressable
                  key={act.id}
                  onPress={() =>
                    router.push({
                      pathname: '/family/[id]',
                      params: { id: act.patientId },
                    })
                  }>
                  <Card style={styles.activityRow}>
                    <View style={{ flex: 1, gap: 2 }}>
                      <Text
                        style={[Typography.captionMedium, { color: colors.text }]}
                        numberOfLines={1}>
                        {act.title}
                      </Text>
                      <Text
                        style={[
                          Typography.small,
                          { color: colors.textSecondary },
                        ]}
                        numberOfLines={1}>
                        {act.subtitle} • {new Date(act.timestamp).toLocaleDateString()}
                      </Text>
                    </View>
                    <Badge label={act.badgeLabel} tone={act.badgeTone} />
                  </Card>
                </Pressable>
              ))
            )}
          </>
        )}
      </ScrollView>

      {/* Full Activity History Modal */}
      <Modal
        visible={activityModalOpen}
        transparent
        animationType="slide"
        onRequestClose={() => setActivityModalOpen(false)}>
        <View style={styles.modalBackdrop}>
          <View
            style={[
              styles.modalCard,
              {
                backgroundColor: colors.surface,
                borderColor: colors.border,
                maxHeight: '80%',
              },
            ]}>
            <View style={styles.sectionHeaderRow}>
              <Text style={[Typography.h3, { color: colors.text }]}>
                Family Activity History
              </Text>
              <Pressable onPress={() => setActivityModalOpen(false)}>
                <Ionicons name="close" size={22} color={colors.text} />
              </Pressable>
            </View>
            <ScrollView contentContainerStyle={{ gap: 8 }}>
              {recentActivity.map((act) => (
                <Card key={act.id} style={styles.activityRow}>
                  <View style={{ flex: 1, gap: 2 }}>
                    <Text
                      style={[Typography.captionMedium, { color: colors.text }]}
                      numberOfLines={1}>
                      {act.title}
                    </Text>
                    <Text
                      style={[
                        Typography.small,
                        { color: colors.textSecondary },
                      ]}>
                      {act.subtitle} • {new Date(act.timestamp).toLocaleString()}
                    </Text>
                  </View>
                  <Badge label={act.badgeLabel} tone={act.badgeTone} />
                </Card>
              ))}
            </ScrollView>
          </View>
        </View>
      </Modal>

      {/* Add / Edit Patient Modal */}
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
                {editing ? 'Edit Patient Profile' : 'Add Family Member'}
              </Text>

              <View style={styles.photoRow}>
                {photoUri ? (
                  <Image
                    source={{ uri: photoUri }}
                    style={styles.modalAvatar}
                    contentFit="cover"
                  />
                ) : (
                  <View
                    style={[
                      styles.modalAvatarPlaceholder,
                      { backgroundColor: colors.primarySoft },
                    ]}>
                    <Ionicons
                      name="person-outline"
                      size={26}
                      color={colors.primary}
                    />
                  </View>
                )}
                <View style={{ flex: 1, gap: 6 }}>
                  <Button
                    title={photoUri ? 'Change Photo' : 'Add Profile Photo (Optional)'}
                    variant="outline"
                    onPress={handlePickPhoto}
                  />
                  {photoUri && (
                    <Pressable onPress={() => setPhotoUri(undefined)}>
                      <Text style={[Typography.small, { color: colors.error }]}>
                        Remove Photo
                      </Text>
                    </Pressable>
                  )}
                </View>
              </View>

              <View style={{ gap: 4 }}>
                <Text style={[Typography.small, { color: colors.textSecondary }]}>
                  Patient Name *
                </Text>
                <TextInput
                  value={name}
                  onChangeText={setName}
                  placeholder="e.g. Ramesh Kumar"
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

              <View style={{ gap: 6 }}>
                <Text style={[Typography.small, { color: colors.textSecondary }]}>
                  Relationship
                </Text>
                <View style={styles.chipWrap}>
                  {RELATIONSHIPS.map((rel) => {
                    const active = relationship === rel.id;
                    return (
                      <Pressable
                        key={rel.id}
                        onPress={() => setRelationship(rel.id)}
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
                            {
                              color: active ? colors.primaryDark : colors.text,
                              fontWeight: active ? '700' : '500',
                            },
                          ]}>
                          {rel.label}
                        </Text>
                      </Pressable>
                    );
                  })}
                </View>
              </View>

              {relationship === 'custom' && (
                <View style={{ gap: 4 }}>
                  <Text style={[Typography.small, { color: colors.textSecondary }]}>
                    Custom Relationship *
                  </Text>
                  <TextInput
                    value={customRelationship}
                    onChangeText={setCustomRelationship}
                    placeholder="e.g. Spouse, Aunt, Uncle"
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
              )}

              <View style={{ gap: 4 }}>
                <Text style={[Typography.small, { color: colors.textSecondary }]}>
                  Date of Birth (Optional)
                </Text>
                <TextInput
                  value={dateOfBirth}
                  onChangeText={setDateOfBirth}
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

              <View style={{ gap: 4 }}>
                <Text style={[Typography.small, { color: colors.textSecondary }]}>
                  Notes (Optional)
                </Text>
                <TextInput
                  value={notes}
                  onChangeText={setNotes}
                  placeholder="Allergies, conditions, or care notes"
                  placeholderTextColor={colors.textMuted}
                  multiline
                  numberOfLines={3}
                  style={[
                    styles.textArea,
                    {
                      backgroundColor: colors.background,
                      borderColor: colors.border,
                      color: colors.text,
                    },
                  ]}
                />
              </View>

              <View style={styles.modalActions}>
                {editing && !editing.isDefault && patients.length > 1 && (
                  <Button
                    title="Delete"
                    variant="danger"
                    onPress={() => handleDelete(editing)}
                    style={{ flex: 1 }}
                  />
                )}
                <Button
                  title="Cancel"
                  variant="outline"
                  onPress={() => setModalOpen(false)}
                  style={{ flex: 1 }}
                />
                <Button
                  title={saving ? 'Saving...' : 'Save'}
                  onPress={handleSave}
                  disabled={saving}
                  style={{ flex: 1 }}
                />
              </View>
            </View>
          </ScrollView>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
    paddingHorizontal: Spacing.base,
    paddingVertical: Spacing.sm,
  },
  iconBtn: { padding: 6 },
  addMemberBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 12,
    height: 36,
    borderRadius: Radii.pill,
  },
  addMemberBtnText: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '700',
  },
  scrollContent: {
    padding: Spacing.base,
    gap: Spacing.md,
    paddingBottom: 96,
  },
  compactSummaryCard: {
    gap: Spacing.sm,
  },
  compactStatRow: {
    flexDirection: 'row',
    gap: 8,
  },
  compactStatItem: {
    flex: 1,
    alignItems: 'center',
    paddingVertical: 8,
    borderRadius: Radii.md,
  },
  todayToggleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingTop: Spacing.xs,
    borderTopWidth: 1,
  },
  inlineDoseRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingTop: Spacing.xs,
    borderTopWidth: 1,
  },
  inlineTakeBtn: {
    width: 28,
    height: 28,
    borderRadius: Radii.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  viewDetailsPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
  },
  loadingCard: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: Spacing.sm,
    padding: Spacing.lg,
  },
  patientCard: { gap: Spacing.sm },
  patientTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.md,
  },
  avatarImage: {
    width: 52,
    height: 52,
    borderRadius: Radii.pill,
  },
  avatarPlaceholder: {
    width: 52,
    height: 52,
    borderRadius: Radii.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  nameRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.xs,
    flexWrap: 'wrap',
  },
  badgeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
    flexWrap: 'wrap',
  },
  statsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderTopWidth: 1,
    paddingTop: Spacing.sm,
  },
  statItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  sectionHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.sm,
  },
  summaryGrid: {
    flexDirection: 'row',
    gap: Spacing.sm,
  },
  summaryTile: {
    flex: 1,
    alignItems: 'center',
    paddingVertical: Spacing.sm,
    borderRadius: Radii.md,
    borderWidth: 1,
  },
  quickActionRow: {
    flexDirection: 'row',
    gap: 8,
    marginTop: 4,
  },
  miniActionBtn: {
    borderWidth: 1,
    borderRadius: Radii.pill,
    paddingHorizontal: 10,
    paddingVertical: 5,
  },
  activityRow: {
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
    gap: Spacing.md,
  },
  photoRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.md,
  },
  modalAvatar: {
    width: 58,
    height: 58,
    borderRadius: Radii.pill,
  },
  modalAvatarPlaceholder: {
    width: 58,
    height: 58,
    borderRadius: Radii.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  input: {
    borderWidth: 1,
    borderRadius: Radii.md,
    paddingHorizontal: Spacing.md,
    paddingVertical: 10,
    fontSize: 15,
  },
  textArea: {
    borderWidth: 1,
    borderRadius: Radii.md,
    paddingHorizontal: Spacing.md,
    paddingVertical: 10,
    fontSize: 15,
    minHeight: 72,
    textAlignVertical: 'top',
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
  modalActions: {
    flexDirection: 'row',
    gap: Spacing.sm,
    marginTop: Spacing.xs,
  },
});
