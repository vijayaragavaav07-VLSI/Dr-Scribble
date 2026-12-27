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
import { useFamilyState } from '@/family/use-family-state';
import { useAppState } from '@/hooks/use-app-state';
import { useAppTheme } from '@/hooks/use-app-theme';
import { generatePrescriptionPdf, shareFileUri } from '@/scanner/pdf-export';
import { Radii, Spacing, Typography } from '@/theme';
import type { MedicineHistoryRecord, MedicineHistoryStatus } from '@/types';

type PatientTab = 'prescriptions' | 'timeline' | 'reminders';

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
    addMedicineHistoryRecord,
    updateMedicineHistoryRecord,
    deleteMedicineHistoryRecord,
  } = useFamilyState();
  const router = useRouter();

  const patient = useMemo(
    () => patients.find((p) => p.id === id) ?? null,
    [patients, id]
  );

  const [activeTab, setActiveTab] = useState<PatientTab>('timeline');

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

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: colors.background }]}>
      <View style={styles.header}>
        <Pressable onPress={() => router.back()} style={styles.iconBtn}>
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

      {/* Segmented Tabs */}
      <View style={styles.tabRow}>
        {(
          [
            {
              key: 'timeline',
              label: `Timeline (${patientTimeline.length})`,
            },
            {
              key: 'prescriptions',
              label: `Rx (${patientPrescriptions.length})`,
            },
            {
              key: 'reminders',
              label: 'Reminders',
            },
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
      </View>

      <ScrollView contentContainerStyle={styles.scrollContent}>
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

        {activeTab === 'reminders' ? (
          <PatientRemindersSection
            patient={patient}
            activeMedicines={patientTimeline}
          />
        ) : activeTab === 'timeline' ? (
          <>
            <View style={styles.sectionHeader}>
              <Text style={[Typography.h3, { color: colors.text }]}>
                Historical Medicine Timeline
              </Text>
              <Pressable onPress={() => openRecordEditor()}>
                <Text style={[Typography.bodyMedium, { color: colors.primary }]}>
                  + Add Record
                </Text>
              </Pressable>
            </View>

            <DisclaimerBanner
              tone="info"
              text="Older dosage records are preserved separately so you can compare past and current prescriptions over time."
            />

            {patientTimeline.length === 0 ? (
              <EmptyState
                icon="medkit-outline"
                title="No medicine timeline yet"
                description={`Scan a prescription for ${patient.name} or tap + Add Record to log past or current medicines.`}
                actionLabel="Scan Prescription"
                onAction={() =>
                  router.push({
                    pathname: '/scanner',
                    params: { mode: 'camera', patientId: patient.id },
                  })
                }
              />
            ) : (
              patientTimeline.map((item) => {
                const year = item.startDate.slice(0, 4);
                return (
                  <Card key={item.id} style={styles.timelineCard}>
                    <View style={styles.timelineTop}>
                      <View style={styles.yearRow}>
                        <Badge label={year || 'Date'} tone="primary" />
                        <Badge
                          label={
                            item.status.charAt(0).toUpperCase() +
                            item.status.slice(1)
                          }
                          tone={statusTone(item.status)}
                        />
                      </View>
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

                    <Text style={[Typography.h3, { color: colors.text }]}>
                      {item.medicineName}
                      {item.strength ? ` • ${item.strength}` : ''}
                    </Text>

                    <Text style={[Typography.caption, { color: colors.textSecondary }]}>
                      {[
                        item.dosage ? `Dosage: ${item.dosage}` : null,
                        item.frequency ? `Frequency: ${item.frequency}` : null,
                      ]
                        .filter(Boolean)
                        .join(' • ') || 'Dosage/frequency not specified'}
                    </Text>

                    <Text style={[Typography.small, { color: colors.textSecondary }]}>
                      Start: {item.startDate}
                      {item.endDate ? `  •  End: ${item.endDate}` : ''}
                      {item.prescribingDoctor ? `  •  Dr. ${item.prescribingDoctor}` : ''}
                    </Text>

                    {item.instructions && (
                      <Text style={[Typography.small, { color: colors.text }]}>
                        Instructions: {item.instructions}
                      </Text>
                    )}
                  </Card>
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
    gap: Spacing.sm,
    paddingHorizontal: Spacing.base,
    paddingBottom: Spacing.sm,
  },
  tabBtn: {
    flex: 1,
    alignItems: 'center',
    paddingVertical: 10,
    borderRadius: Radii.md,
    borderWidth: 1,
  },
  scrollContent: {
    padding: Spacing.base,
    gap: Spacing.md,
    paddingBottom: Spacing.xxl,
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
