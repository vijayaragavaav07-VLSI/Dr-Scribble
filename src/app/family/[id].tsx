import { Ionicons } from '@expo/vector-icons';
import { Image } from 'expo-image';
import { useLocalSearchParams, useRouter } from 'expo-router';
import React, { useMemo, useState } from 'react';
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
import { SafeAreaView } from 'react-native-safe-area-context';

import { PatientRemindersSection } from '@/components/family/PatientRemindersSection';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { DisclaimerBanner } from '@/components/ui/DisclaimerBanner';
import { EmptyState } from '@/components/ui/EmptyState';
import {
  formatRelationshipLabel,
  getMedicineTimelineForPatient,
  getPrescriptionsForPatient,
} from '@/family/family-store';
import { getRemindersForPatient } from '@/family/reminder-store';
import { useFamilyState } from '@/family/use-family-state';
import { useReminderState } from '@/family/use-reminder-state';
import { useAppState } from '@/hooks/use-app-state';
import { useAppTheme } from '@/hooks/use-app-theme';
import { generatePrescriptionPdf, shareFileUri } from '@/scanner/pdf-export';
import { Radii, Spacing, Typography } from '@/theme';
import type {
  MedicineHistoryRecord,
  MedicineHistoryStatus,
  PatientRelationship,
} from '@/types';

type PatientTab =
  | 'overview'
  | 'medicines'
  | 'prescriptions'
  | 'reminders'
  | 'timeline';

const RELATIONSHIPS: { id: PatientRelationship; label: string }[] = [
  { id: 'self', label: 'Self' },
  { id: 'father', label: 'Father' },
  { id: 'mother', label: 'Mother' },
  { id: 'child', label: 'Child' },
  { id: 'grandfather', label: 'Grandfather' },
  { id: 'grandmother', label: 'Grandmother' },
  { id: 'custom', label: 'Custom' },
];

const STATUS_OPTIONS: { id: MedicineHistoryStatus; label: string }[] = [
  { id: 'active', label: 'Active' },
  { id: 'completed', label: 'Completed' },
  { id: 'discontinued', label: 'Discontinued' },
];

function statusTone(status: MedicineHistoryStatus) {
  switch (status) {
    case 'active':
      return 'success';
    case 'completed':
      return 'primary';
    case 'discontinued':
      return 'warning';
  }
}

export default function PatientDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { colors } = useAppTheme();
  const { documents } = useAppState();
  const {
    patients,
    defaultPatient,
    medicineHistory,
    updatePatient,
    deletePatient,
    addMedicineHistoryRecord,
    updateMedicineHistoryRecord,
    deleteMedicineHistoryRecord,
  } = useFamilyState();
  const { reminders } = useReminderState();
  const router = useRouter();

  const patient = useMemo(
    () => patients.find((p) => p.id === id) ?? null,
    [patients, id]
  );

  const [activeTab, setActiveTab] = useState<PatientTab>('overview');
  const [timelineStatusFilter, setTimelineStatusFilter] = useState<
    'all' | MedicineHistoryStatus
  >('all');
  const [timelineYearFilter, setTimelineYearFilter] = useState<string>('all');
  const [expandedTimelineId, setExpandedTimelineId] = useState<string | null>(
    null
  );

  // Edit patient modal state
  const [editProfileOpen, setEditProfileOpen] = useState(false);
  const [pName, setPName] = useState('');
  const [pRel, setPRel] = useState<PatientRelationship>('self');
  const [pCustomRel, setPCustomRel] = useState('');
  const [pDob, setPDob] = useState('');
  const [pNotes, setPNotes] = useState('');
  const [savingProfile, setSavingProfile] = useState(false);

  // Medicine history modal state
  const [recordModalOpen, setRecordModalOpen] = useState(false);
  const [editingRecord, setEditingRecord] = useState<MedicineHistoryRecord | null>(
    null
  );
  const [medName, setMedName] = useState('');
  const [strength, setStrength] = useState('');
  const [dosage, setDosage] = useState('');
  const [frequency, setFrequency] = useState('');
  const [startDate, setStartDate] = useState(new Date().toISOString().slice(0, 10));
  const [endDate, setEndDate] = useState('');
  const [doctor, setDoctor] = useState('');
  const [instructions, setInstructions] = useState('');
  const [status, setStatus] = useState<MedicineHistoryStatus>('active');
  const [saving, setSaving] = useState(false);

  const patientPrescriptions = useMemo(() => {
    if (!patient) return [];
    return getPrescriptionsForPatient(documents, patient.id, defaultPatient.id);
  }, [documents, patient, defaultPatient.id]);

  const patientTimeline = useMemo(() => {
    if (!patient) return [];
    return getMedicineTimelineForPatient(medicineHistory, patient.id);
  }, [medicineHistory, patient]);

  const patientReminders = useMemo(() => {
    if (!patient) return [];
    return getRemindersForPatient(reminders, patient.id);
  }, [reminders, patient]);

  const activeMedicines = useMemo(
    () => patientTimeline.filter((m) => m.status === 'active'),
    [patientTimeline]
  );

  const timelineYears = useMemo(() => {
    const years = new Set<string>();
    patientTimeline.forEach((item) => {
      const y = item.startDate.slice(0, 4);
      if (y) years.add(y);
    });
    return Array.from(years).sort((a, b) => b.localeCompare(a));
  }, [patientTimeline]);

  const filteredTimeline = useMemo(() => {
    return patientTimeline.filter((item) => {
      if (
        timelineStatusFilter !== 'all' &&
        item.status !== timelineStatusFilter
      ) {
        return false;
      }
      if (
        timelineYearFilter !== 'all' &&
        item.startDate.slice(0, 4) !== timelineYearFilter
      ) {
        return false;
      }
      return true;
    });
  }, [patientTimeline, timelineStatusFilter, timelineYearFilter]);

  if (!patient) {
    return (
      <SafeAreaView style={[styles.container, { backgroundColor: colors.background }]}>
        <View style={styles.header}>
          <Pressable onPress={() => router.back()} style={styles.iconBtn}>
            <Ionicons name="arrow-back" size={22} color={colors.text} />
          </Pressable>
          <Text style={[Typography.h2, { color: colors.text }]}>Patient Not Found</Text>
        </View>
        <View style={{ padding: Spacing.base }}>
          <EmptyState
            icon="person-outline"
            title="Profile unavailable"
            description="This patient profile could not be found."
            actionLabel="Back to Family Health"
            onAction={() => router.replace('/family')}
          />
        </View>
      </SafeAreaView>
    );
  }

  const relLabel = formatRelationshipLabel(
    patient.relationship,
    patient.customRelationship
  );

  const openRecordEditor = (record?: MedicineHistoryRecord) => {
    if (record) {
      setEditingRecord(record);
      setMedName(record.medicineName);
      setStrength(record.strength ?? '');
      setDosage(record.dosage ?? '');
      setFrequency(record.frequency ?? '');
      setStartDate(record.startDate);
      setEndDate(record.endDate ?? '');
      setDoctor(record.prescribingDoctor ?? '');
      setInstructions(record.instructions ?? '');
      setStatus(record.status);
    } else {
      setEditingRecord(null);
      setMedName('');
      setStrength('');
      setDosage('');
      setFrequency('');
      setStartDate(new Date().toISOString().slice(0, 10));
      setEndDate('');
      setDoctor('');
      setInstructions('');
      setStatus('active');
    }
    setRecordModalOpen(true);
  };

  const handleSaveRecord = async (asNewHistoricalEntry = false) => {
    if (!medName.trim()) {
      Alert.alert('Medicine Required', 'Please enter the medicine name.');
      return;
    }
    setSaving(true);
    try {
      if (editingRecord && !asNewHistoricalEntry) {
        await updateMedicineHistoryRecord(editingRecord.id, {
          medicineName: medName.trim(),
          strength: strength.trim() || undefined,
          dosage: dosage.trim() || undefined,
          frequency: frequency.trim() || undefined,
          startDate: startDate.trim() || editingRecord.startDate,
          endDate: endDate.trim() || undefined,
          prescribingDoctor: doctor.trim() || undefined,
          instructions: instructions.trim() || undefined,
          status,
        });
      } else {
        await addMedicineHistoryRecord({
          patientId: patient.id,
          prescriptionId: editingRecord?.prescriptionId,
          medicineName: medName.trim(),
          strength: strength.trim() || undefined,
          dosage: dosage.trim() || undefined,
          frequency: frequency.trim() || undefined,
          startDate: startDate.trim() || new Date().toISOString().slice(0, 10),
          endDate: endDate.trim() || undefined,
          prescribingDoctor: doctor.trim() || undefined,
          instructions: instructions.trim() || undefined,
          status,
        });
      }
      setRecordModalOpen(false);
    } catch (err) {
      Alert.alert(
        'Save Failed',
        err instanceof Error ? err.message : 'Unable to save medicine record.'
      );
    } finally {
      setSaving(false);
    }
  };

  const handleSharePrescription = async (docId: string) => {
    const doc = patientPrescriptions.find((d) => d.id === docId);
    if (!doc) return;
    try {
      const uri = doc.pdfUri || (await generatePrescriptionPdf(doc));
      await shareFileUri(uri, `Share ${doc.title}`);
    } catch (err) {
      Alert.alert(
        'Share Error',
        err instanceof Error ? err.message : 'Unable to share prescription.'
      );
    }
  };

  const openProfileEditor = () => {
    setPName(patient.name);
    setPRel(patient.relationship);
    setPCustomRel(patient.customRelationship ?? '');
    setPDob(patient.dateOfBirth ?? '');
    setPNotes(patient.notes ?? '');
    setEditProfileOpen(true);
  };

  const handleSaveProfile = async () => {
    if (!pName.trim()) {
      Alert.alert('Name Required', 'Please enter the patient name.');
      return;
    }
    if (pRel === 'custom' && !pCustomRel.trim()) {
      Alert.alert('Relationship Required', 'Please enter a custom relationship.');
      return;
    }
    setSavingProfile(true);
    try {
      await updatePatient(patient.id, {
        name: pName,
        relationship: pRel,
        customRelationship: pCustomRel,
        dateOfBirth: pDob,
        notes: pNotes,
      });
      setEditProfileOpen(false);
    } catch (err) {
      Alert.alert(
        'Save Failed',
        err instanceof Error ? err.message : 'Unable to update patient profile.'
      );
    } finally {
      setSavingProfile(false);
    }
  };

  const handleDeleteProfile = () => {
    if (patient.isDefault || patients.length <= 1) {
      Alert.alert(
        'Cannot Delete',
        'The default patient profile cannot be deleted.'
      );
      return;
    }
    Alert.alert(
      'Delete Patient Profile',
      `Remove ${patient.name} and their local medicine timeline? Saved prescription PDFs in the Document Library remain unless deleted there.`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete',
          style: 'destructive',
          onPress: async () => {
            try {
              await deletePatient(patient.id);
              router.replace('/family');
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
          <Text style={[Typography.h2, { color: colors.text }]} numberOfLines={1}>
            {patient.name}
          </Text>
          <Text style={[Typography.small, { color: colors.textSecondary }]}>
            {relLabel}
            {patient.dateOfBirth ? ` • DOB ${patient.dateOfBirth}` : ''}
          </Text>
        </View>
        <Pressable
          onPress={openProfileEditor}
          accessibilityLabel="Edit patient profile"
          style={styles.iconBtn}>
          <Ionicons name="create-outline" size={20} color={colors.text} />
        </Pressable>
        {!patient.isDefault && patients.length > 1 && (
          <Pressable
            onPress={handleDeleteProfile}
            accessibilityLabel="Delete patient profile"
            style={styles.iconBtn}>
            <Ionicons name="trash-outline" size={20} color={colors.error} />
          </Pressable>
        )}
        <Button
          title="Scan"
          onPress={() =>
            router.push({
              pathname: '/scanner',
              params: { mode: 'camera', patientId: patient.id },
            })
          }
          style={{ paddingHorizontal: 14, minHeight: 36 }}
        />
      </View>

      {/* Scrollable 5-Tab Bar */}
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        style={{ flexGrow: 0 }}
        contentContainerStyle={styles.tabRow}>
        {(
          [
            { key: 'overview', label: 'Overview' },
            { key: 'medicines', label: `Medicines (${activeMedicines.length})` },
            {
              key: 'prescriptions',
              label: `Prescriptions (${patientPrescriptions.length})`,
            },
            { key: 'reminders', label: `Reminders (${patientReminders.length})` },
            { key: 'timeline', label: `Timeline (${patientTimeline.length})` },
          ] as const
        ).map((tab) => {
          const active = activeTab === tab.key;
          return (
            <Pressable
              key={tab.key}
              onPress={() => setActiveTab(tab.key)}
              style={[
                styles.tabBtn,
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
                {tab.label}
              </Text>
            </Pressable>
          );
        })}
      </ScrollView>

      <ScrollView
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}>
        {activeTab === 'overview' ? (
          <>
            <Card style={{ gap: Spacing.sm }}>
              <Text style={[Typography.h3, { color: colors.text }]}>
                Patient Care Overview
              </Text>
              <View style={styles.overviewGrid}>
                {[
                  {
                    label: 'Active Meds',
                    value: activeMedicines.length,
                    onPress: () => setActiveTab('medicines'),
                  },
                  {
                    label: 'Reminders',
                    value: patientReminders.length,
                    onPress: () => setActiveTab('reminders'),
                  },
                  {
                    label: 'Prescriptions',
                    value: patientPrescriptions.length,
                    onPress: () => setActiveTab('prescriptions'),
                  },
                  {
                    label: 'Timeline',
                    value: patientTimeline.length,
                    onPress: () => setActiveTab('timeline'),
                  },
                ].map((stat) => (
                  <Pressable
                    key={stat.label}
                    onPress={stat.onPress}
                    style={[
                      styles.overviewTile,
                      {
                        backgroundColor: colors.background,
                        borderColor: colors.border,
                      },
                    ]}>
                    <Text style={[Typography.h2, { color: colors.primary }]}>
                      {stat.value}
                    </Text>
                    <Text style={[Typography.small, { color: colors.textSecondary }]}>
                      {stat.label}
                    </Text>
                  </Pressable>
                ))}
              </View>
            </Card>

            {patient.notes && (
              <Card style={{ gap: 4 }}>
                <Text style={[Typography.small, { color: colors.textSecondary }]}>
                  Patient Notes
                </Text>
                <Text style={[Typography.caption, { color: colors.text }]}>
                  {patient.notes}
                </Text>
              </Card>
            )}

            <View style={{ flexDirection: 'row', gap: Spacing.sm }}>
              <Button
                title="+ Add Medicine"
                onPress={() => openRecordEditor()}
                style={{ flex: 1 }}
              />
              <Button
                title="+ Add Reminder"
                variant="secondary"
                onPress={() => setActiveTab('reminders')}
                style={{ flex: 1 }}
              />
            </View>

            <View style={styles.sectionHeader}>
              <Text style={[Typography.h3, { color: colors.text }]}>
                Active Medicines
              </Text>
              <Pressable onPress={() => setActiveTab('medicines')}>
                <Text style={[Typography.small, { color: colors.primary, fontWeight: '700' }]}>
                  View All
                </Text>
              </Pressable>
            </View>

            {activeMedicines.length === 0 ? (
              <Card>
                <Text style={[Typography.caption, { color: colors.textSecondary }]}>
                  No active medicines recorded for {patient.name}. Tap + Add Medicine or Scan a prescription.
                </Text>
              </Card>
            ) : (
              activeMedicines.slice(0, 4).map((m) => (
                <Card key={m.id} style={styles.compactRowCard}>
                  <View style={{ flex: 1 }}>
                    <Text style={[Typography.bodyMedium, { color: colors.text }]}>
                      {m.medicineName}
                      {m.strength ? ` • ${m.strength}` : ''}
                    </Text>
                    <Text style={[Typography.small, { color: colors.textSecondary }]}>
                      {[m.dosage, m.frequency].filter(Boolean).join(' • ') ||
                        `Started ${m.startDate}`}
                    </Text>
                  </View>
                  <Badge label="Active" tone="success" />
                </Card>
              ))
            )}
          </>
        ) : activeTab === 'medicines' ? (
          <>
            <View style={styles.sectionHeader}>
              <Text style={[Typography.h3, { color: colors.text }]}>
                Patient Medicines
              </Text>
              <Button
                title="+ Add Medicine"
                onPress={() => openRecordEditor()}
                style={{ minHeight: 36, paddingHorizontal: 12 }}
              />
            </View>

            {patientTimeline.length === 0 ? (
              <EmptyState
                icon="medkit-outline"
                title="No medicines logged"
                description={`Add medicines manually or scan a prescription for ${patient.name}.`}
                actionLabel="+ Add Medicine"
                onAction={() => openRecordEditor()}
              />
            ) : (
              patientTimeline.map((item) => (
                <Card key={item.id} style={{ gap: 6 }}>
                  <View style={styles.timelineTop}>
                    <Text style={[Typography.bodyMedium, { color: colors.text, flex: 1 }]}>
                      {item.medicineName}
                      {item.strength ? ` • ${item.strength}` : ''}
                    </Text>
                    <Badge
                      label={
                        item.status.charAt(0).toUpperCase() + item.status.slice(1)
                      }
                      tone={statusTone(item.status)}
                    />
                    <Pressable
                      onPress={() => openRecordEditor(item)}
                      style={{ padding: 4 }}>
                      <Ionicons
                        name="create-outline"
                        size={18}
                        color={colors.textSecondary}
                      />
                    </Pressable>
                  </View>
                  <Text style={[Typography.small, { color: colors.textSecondary }]}>
                    {[item.dosage, item.frequency, `Start ${item.startDate}`]
                      .filter(Boolean)
                      .join(' • ')}
                  </Text>
                </Card>
              ))
            )}
          </>
        ) : activeTab === 'reminders' ? (
          <PatientRemindersSection
            patient={patient}
            activeMedicines={patientTimeline}
          />
        ) : activeTab === 'timeline' ? (
          <>
            <View style={styles.sectionHeader}>
              <Text style={[Typography.h3, { color: colors.text }]}>
                Medicine Timeline
              </Text>
              <Pressable onPress={() => openRecordEditor()}>
                <Text style={[Typography.bodyMedium, { color: colors.primary }]}>
                  + Add Record
                </Text>
              </Pressable>
            </View>

            <DisclaimerBanner
              tone="info"
              text="Historical dosage records are preserved separately. Tap any entry to expand details."
            />

            {/* Status & Date Filters */}
            {patientTimeline.length > 0 && (
              <View style={{ gap: 8 }}>
                <ScrollView
                  horizontal
                  showsHorizontalScrollIndicator={false}
                  contentContainerStyle={{ gap: 8 }}>
                  {(
                    [
                      { id: 'all', label: 'All Statuses' },
                      { id: 'active', label: 'Active' },
                      { id: 'completed', label: 'Completed' },
                      { id: 'discontinued', label: 'Discontinued' },
                    ] as const
                  ).map((st) => {
                    const active = timelineStatusFilter === st.id;
                    return (
                      <Pressable
                        key={st.id}
                        onPress={() => setTimelineStatusFilter(st.id)}
                        style={[
                          styles.chip,
                          {
                            backgroundColor: active
                              ? colors.primary
                              : colors.surface,
                            borderColor: active ? colors.primary : colors.border,
                          },
                        ]}>
                        <Text
                          style={[
                            Typography.small,
                            {
                              color: active ? '#FFFFFF' : colors.text,
                              fontWeight: '600',
                            },
                          ]}>
                          {st.label}
                        </Text>
                      </Pressable>
                    );
                  })}
                </ScrollView>

                {timelineYears.length > 1 && (
                  <ScrollView
                    horizontal
                    showsHorizontalScrollIndicator={false}
                    contentContainerStyle={{ gap: 8 }}>
                    {['all', ...timelineYears].map((yr) => {
                      const active = timelineYearFilter === yr;
                      return (
                        <Pressable
                          key={yr}
                          onPress={() => setTimelineYearFilter(yr)}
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
                              {
                                color: active ? colors.primaryDark : colors.text,
                              },
                            ]}>
                            {yr === 'all' ? 'All Years' : yr}
                          </Text>
                        </Pressable>
                      );
                    })}
                  </ScrollView>
                )}
              </View>
            )}

            {filteredTimeline.length === 0 ? (
              <EmptyState
                icon="medkit-outline"
                title="No matching timeline entries"
                description={`Scan a prescription for ${patient.name} or adjust filters to view medicine history.`}
                actionLabel="Scan Prescription"
                onAction={() =>
                  router.push({
                    pathname: '/scanner',
                    params: { mode: 'camera', patientId: patient.id },
                  })
                }
              />
            ) : (
              filteredTimeline.map((item) => {
                const expanded = expandedTimelineId === item.id;
                return (
                  <Pressable
                    key={item.id}
                    onPress={() =>
                      setExpandedTimelineId((prev) =>
                        prev === item.id ? null : item.id
                      )
                    }>
                    <Card style={styles.compactTimelineCard}>
                      <View style={styles.timelineTop}>
                        <View style={{ flex: 1, gap: 2 }}>
                          <Text
                            style={[Typography.bodyMedium, { color: colors.text }]}
                            numberOfLines={1}>
                            {item.medicineName}
                            {item.strength ? ` • ${item.strength}` : ''}
                          </Text>
                          <Text
                            style={[
                              Typography.small,
                              { color: colors.textSecondary },
                            ]}>
                            {item.startDate}
                            {item.dosage ? ` • ${item.dosage}` : ''}
                          </Text>
                        </View>
                        <Badge
                          label={
                            item.status.charAt(0).toUpperCase() +
                            item.status.slice(1)
                          }
                          tone={statusTone(item.status)}
                        />
                        <Ionicons
                          name={expanded ? 'chevron-up' : 'chevron-down'}
                          size={16}
                          color={colors.textMuted}
                        />
                      </View>

                      {expanded && (
                        <View
                          style={[
                            styles.expandedDetails,
                            { borderTopColor: colors.border },
                          ]}>
                          <Text
                            style={[
                              Typography.small,
                              { color: colors.textSecondary },
                            ]}>
                            Frequency: {item.frequency || 'Not specified'}
                          </Text>
                          {item.endDate && (
                            <Text
                              style={[
                                Typography.small,
                                { color: colors.textSecondary },
                              ]}>
                              End Date: {item.endDate}
                            </Text>
                          )}
                          {item.prescribingDoctor && (
                            <Text
                              style={[
                                Typography.small,
                                { color: colors.textSecondary },
                              ]}>
                              Doctor: Dr. {item.prescribingDoctor}
                            </Text>
                          )}
                          {item.instructions && (
                            <Text style={[Typography.small, { color: colors.text }]}>
                              Instructions: {item.instructions}
                            </Text>
                          )}
                          <Pressable
                            onPress={() => openRecordEditor(item)}
                            style={{ alignSelf: 'flex-start', paddingTop: 4 }}>
                            <Text
                              style={[
                                Typography.small,
                                { color: colors.primary, fontWeight: '700' },
                              ]}>
                              Edit / Save New Dose
                            </Text>
                          </Pressable>
                        </View>
                      )}
                    </Card>
                  </Pressable>
                );
              })
            )}
          </>
        ) : (
          <>
            <View style={styles.sectionHeader}>
              <Text style={[Typography.h3, { color: colors.text }]}>
                Saved Prescriptions
              </Text>
              <Pressable
                onPress={() =>
                  router.push({
                    pathname: '/scanner',
                    params: { mode: 'camera', patientId: patient.id },
                  })
                }>
                <Text style={[Typography.bodyMedium, { color: colors.primary }]}>
                  + Scan New
                </Text>
              </Pressable>
            </View>

            {patientPrescriptions.length === 0 ? (
              <EmptyState
                icon="document-text-outline"
                title="No prescriptions for this patient"
                description={`Prescriptions scanned or assigned to ${patient.name} will appear here.`}
                actionLabel="Scan Prescription"
                onAction={() =>
                  router.push({
                    pathname: '/scanner',
                    params: { mode: 'camera', patientId: patient.id },
                  })
                }
              />
            ) : (
              patientPrescriptions.map((doc) => (
                <Card key={doc.id} style={styles.rxCard}>
                  <View style={styles.rxRow}>
                    {doc.pages[0]?.imageUri ? (
                      <Image
                        source={{ uri: doc.pages[0].imageUri }}
                        style={styles.rxThumb}
                        contentFit="cover"
                      />
                    ) : (
                      <View
                        style={[
                          styles.rxThumb,
                          {
                            backgroundColor: colors.primarySoft,
                            alignItems: 'center',
                            justifyContent: 'center',
                          },
                        ]}>
                        <Ionicons
                          name="document-text-outline"
                          size={24}
                          color={colors.primary}
                        />
                      </View>
                    )}
                    <View style={{ flex: 1, gap: 4 }}>
                      <Text
                        style={[Typography.bodyMedium, { color: colors.text }]}
                        numberOfLines={1}>
                        {doc.title}
                      </Text>
                      <Text
                        style={[
                          Typography.small,
                          { color: colors.textSecondary },
                        ]}>
                        {doc.prescriptionDate ?? doc.createdAt.slice(0, 10)}
                        {doc.doctorName ? ` • ${doc.doctorName}` : ''}
                      </Text>
                      <Text style={[Typography.small, { color: colors.primary }]}>
                        {doc.medicines.length}{' '}
                        {doc.medicines.length === 1 ? 'medicine' : 'medicines'} •{' '}
                        {doc.pages.length}{' '}
                        {doc.pages.length === 1 ? 'page' : 'pages'}
                      </Text>
                    </View>
                    <Pressable
                      onPress={() => void handleSharePrescription(doc.id)}
                      style={styles.iconBtn}>
                      <Ionicons
                        name="share-outline"
                        size={20}
                        color={colors.primary}
                      />
                    </Pressable>
                  </View>
                </Card>
              ))
            )}
          </>
        )}
      </ScrollView>

      {/* Add / Edit Medicine History Modal */}
      <Modal visible={recordModalOpen} transparent animationType="slide">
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
                {editingRecord
                  ? 'Edit Medicine History Record'
                  : 'Add Medicine History Record'}
              </Text>

              {[
                {
                  label: 'Medicine Name *',
                  value: medName,
                  setter: setMedName,
                  placeholder: 'e.g. Paracetamol',
                },
                {
                  label: 'Strength',
                  value: strength,
                  setter: setStrength,
                  placeholder: 'e.g. 500 mg or 650 mg',
                },
                {
                  label: 'Dosage',
                  value: dosage,
                  setter: setDosage,
                  placeholder: 'e.g. 1 tablet',
                },
                {
                  label: 'Frequency',
                  value: frequency,
                  setter: setFrequency,
                  placeholder: 'e.g. Twice daily (1-0-1)',
                },
                {
                  label: 'Start Date (YYYY-MM-DD)',
                  value: startDate,
                  setter: setStartDate,
                  placeholder: '2026-12-27',
                },
                {
                  label: 'End Date (Optional)',
                  value: endDate,
                  setter: setEndDate,
                  placeholder: 'YYYY-MM-DD',
                },
                {
                  label: 'Prescribing Doctor (Optional)',
                  value: doctor,
                  setter: setDoctor,
                  placeholder: 'Dr. ...',
                },
                {
                  label: 'Instructions (Optional)',
                  value: instructions,
                  setter: setInstructions,
                  placeholder: 'After food, etc.',
                },
              ].map((f) => (
                <View key={f.label} style={{ gap: 4 }}>
                  <Text style={[Typography.small, { color: colors.textSecondary }]}>
                    {f.label}
                  </Text>
                  <TextInput
                    value={f.value}
                    onChangeText={f.setter}
                    placeholder={f.placeholder}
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
              ))}

              <View style={{ gap: 6 }}>
                <Text style={[Typography.small, { color: colors.textSecondary }]}>
                  Status
                </Text>
                <View style={styles.chipWrap}>
                  {STATUS_OPTIONS.map((opt) => {
                    const active = status === opt.id;
                    return (
                      <Pressable
                        key={opt.id}
                        onPress={() => setStatus(opt.id)}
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
                          {opt.label}
                        </Text>
                      </Pressable>
                    );
                  })}
                </View>
              </View>

              {editingRecord && (
                <Button
                  title="Save as New Dosage Record (Preserve Old)"
                  variant="secondary"
                  onPress={() => void handleSaveRecord(true)}
                  disabled={saving}
                />
              )}

              <View style={styles.modalActions}>
                {editingRecord && (
                  <Button
                    title="Delete"
                    variant="danger"
                    onPress={() => {
                      Alert.alert(
                        'Delete Record',
                        'Remove this medicine history entry?',
                        [
                          { text: 'Cancel', style: 'cancel' },
                          {
                            text: 'Delete',
                            style: 'destructive',
                            onPress: async () => {
                              await deleteMedicineHistoryRecord(editingRecord.id);
                              setRecordModalOpen(false);
                            },
                          },
                        ]
                      );
                    }}
                    style={{ flex: 1 }}
                  />
                )}
                <Button
                  title="Cancel"
                  variant="outline"
                  onPress={() => setRecordModalOpen(false)}
                  style={{ flex: 1 }}
                />
                <Button
                  title={saving ? 'Saving...' : 'Save'}
                  onPress={() => void handleSaveRecord(false)}
                  disabled={saving}
                  style={{ flex: 1 }}
                />
              </View>
            </View>
          </ScrollView>
        </View>
      </Modal>
      {/* Edit Patient Profile Modal */}
      <Modal
        visible={editProfileOpen}
        transparent
        animationType="slide"
        onRequestClose={() => setEditProfileOpen(false)}>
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
                Edit Patient Profile
              </Text>
              <TextInput
                value={pName}
                onChangeText={setPName}
                placeholder="Patient Name *"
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
              <View style={styles.chipWrap}>
                {RELATIONSHIPS.map((rel) => {
                  const active = pRel === rel.id;
                  return (
                    <Pressable
                      key={rel.id}
                      onPress={() => setPRel(rel.id)}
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
                        {rel.label}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
              {pRel === 'custom' && (
                <TextInput
                  value={pCustomRel}
                  onChangeText={setPCustomRel}
                  placeholder="Custom Relationship *"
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
              )}
              <TextInput
                value={pDob}
                onChangeText={setPDob}
                placeholder="Date of Birth (YYYY-MM-DD)"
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
                value={pNotes}
                onChangeText={setPNotes}
                placeholder="Patient notes (allergies, conditions)"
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
              <View style={styles.modalActions}>
                <Button
                  title="Cancel"
                  variant="outline"
                  onPress={() => setEditProfileOpen(false)}
                  style={{ flex: 1 }}
                />
                <Button
                  title={savingProfile ? 'Saving...' : 'Save'}
                  onPress={() => void handleSaveProfile()}
                  disabled={savingProfile}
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
  tabRow: {
    flexDirection: 'row',
    gap: 8,
    paddingHorizontal: Spacing.base,
    paddingBottom: Spacing.sm,
  },
  tabBtn: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: Radii.pill,
    borderWidth: 1,
  },
  scrollContent: {
    padding: Spacing.base,
    gap: Spacing.md,
    paddingBottom: 96,
  },
  overviewGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  overviewTile: {
    width: '48%',
    padding: Spacing.sm,
    borderRadius: Radii.md,
    borderWidth: 1,
    alignItems: 'center',
  },
  compactRowCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
  },
  compactTimelineCard: {
    gap: 6,
  },
  expandedDetails: {
    gap: 4,
    paddingTop: Spacing.xs,
    borderTopWidth: 1,
  },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  timelineCard: { gap: 6 },
  timelineTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  yearRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.xs,
  },
  rxCard: { gap: Spacing.sm },
  rxRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.md,
  },
  rxThumb: {
    width: 56,
    height: 70,
    borderRadius: Radii.sm,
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
  modalActions: {
    flexDirection: 'row',
    gap: Spacing.sm,
    marginTop: Spacing.xs,
  },
});
