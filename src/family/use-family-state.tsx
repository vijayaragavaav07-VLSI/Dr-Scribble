import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from 'react';

import {
  createDefaultSelfProfile,
  loadMedicineHistory,
  loadPatients,
  saveMedicineHistory,
  savePatients,
} from '@/family/family-store';
import { useAppState } from '@/hooks/use-app-state';
import type {
  MedicineHistoryRecord,
  MedicineHistoryStatus,
  PatientProfile,
  PatientRelationship,
  PrescriptionDocument,
} from '@/types';

export interface PatientDraftInput {
  name: string;
  relationship: PatientRelationship;
  customRelationship?: string;
  dateOfBirth?: string;
  photoUri?: string;
  notes?: string;
}

export interface MedicineHistoryInput {
  patientId: string;
  prescriptionId?: string;
  medicineName: string;
  brandName?: string;
  dosage?: string;
  strength?: string;
  frequency?: string;
  startDate: string;
  endDate?: string;
  prescribingDoctor?: string;
  instructions?: string;
  status: MedicineHistoryStatus;
}

interface FamilyContextValue {
  isFamilyLoaded: boolean;
  familyError: string | null;
  patients: PatientProfile[];
  defaultPatient: PatientProfile;
  medicineHistory: MedicineHistoryRecord[];
  addPatient: (input: PatientDraftInput) => Promise<PatientProfile>;
  updatePatient: (id: string, input: Partial<PatientDraftInput>) => Promise<void>;
  deletePatient: (id: string) => Promise<void>;
  addMedicineHistoryRecord: (
    input: MedicineHistoryInput
  ) => Promise<MedicineHistoryRecord>;
  updateMedicineHistoryRecord: (
    id: string,
    updates: Partial<Omit<MedicineHistoryRecord, 'id' | 'patientId' | 'createdAt'>>
  ) => Promise<void>;
  deleteMedicineHistoryRecord: (id: string) => Promise<void>;
  recordPrescriptionMedicines: (
    doc: PrescriptionDocument,
    patientId: string
  ) => Promise<void>;
}

const FamilyContext = createContext<FamilyContextValue | null>(null);

export function FamilyProvider({ children }: { children: React.ReactNode }) {
  const { user, isHydrated } = useAppState();
  const userId = user?.id;
  const userName = user?.name;

  const [isFamilyLoaded, setIsFamilyLoaded] = useState(false);
  const [familyError, setFamilyError] = useState<string | null>(null);
  const [patients, setPatients] = useState<PatientProfile[]>(() => [
    createDefaultSelfProfile(userId, userName),
  ]);
  const [medicineHistory, setMedicineHistory] = useState<MedicineHistoryRecord[]>(
    []
  );

  useEffect(() => {
    if (!isHydrated) return;
    let mounted = true;

    (async () => {
      try {
        const [loadedPatients, loadedHistory] = await Promise.all([
          loadPatients(userId, userName),
          loadMedicineHistory(userId),
        ]);
        if (!mounted) return;
        setFamilyError(null);
        setPatients(loadedPatients);
        setMedicineHistory(loadedHistory);
      } catch (err) {
        if (!mounted) return;
        setFamilyError(
          err instanceof Error
            ? err.message
            : 'Unable to load Family Health data.'
        );
      } finally {
        if (mounted) setIsFamilyLoaded(true);
      }
    })();

    return () => {
      mounted = false;
    };
  }, [isHydrated, userId, userName]);

  const defaultPatient = useMemo(
    () =>
      patients.find((p) => p.isDefault) ??
      patients[0] ??
      createDefaultSelfProfile(userId, userName),
    [patients, userId, userName]
  );

  const addPatient = useCallback(
    async (input: PatientDraftInput): Promise<PatientProfile> => {
      const now = new Date().toISOString();
      const created: PatientProfile = {
        id: `patient-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
        userId: userId ?? 'local',
        name: input.name.trim(),
        relationship: input.relationship,
        customRelationship: input.customRelationship?.trim() || undefined,
        dateOfBirth: input.dateOfBirth?.trim() || undefined,
        photoUri: input.photoUri || undefined,
        notes: input.notes?.trim() || undefined,
        isDefault: false,
        createdAt: now,
        updatedAt: now,
      };
      const next = [...patients, created];
      setPatients(next);
      await savePatients(userId, next);
      return created;
    },
    [patients, userId]
  );

  const updatePatient = useCallback(
    async (id: string, input: Partial<PatientDraftInput>) => {
      const now = new Date().toISOString();
      const next = patients.map((p) =>
        p.id === id
          ? {
              ...p,
              ...(input.name !== undefined ? { name: input.name.trim() } : {}),
              ...(input.relationship !== undefined
                ? { relationship: input.relationship }
                : {}),
              ...(input.customRelationship !== undefined
                ? {
                    customRelationship:
                      input.customRelationship.trim() || undefined,
                  }
                : {}),
              ...(input.dateOfBirth !== undefined
                ? { dateOfBirth: input.dateOfBirth.trim() || undefined }
                : {}),
              ...(input.photoUri !== undefined
                ? { photoUri: input.photoUri || undefined }
                : {}),
              ...(input.notes !== undefined
                ? { notes: input.notes.trim() || undefined }
                : {}),
              updatedAt: now,
            }
          : p
      );
      setPatients(next);
      await savePatients(userId, next);
    },
    [patients, userId]
  );

  const deletePatient = useCallback(
    async (id: string) => {
      const target = patients.find((p) => p.id === id);
      if (!target || target.isDefault || patients.length <= 1) {
        throw new Error('The default patient profile cannot be deleted.');
      }
      const nextPatients = patients.filter((p) => p.id !== id);
      const nextHistory = medicineHistory.filter((h) => h.patientId !== id);
      setPatients(nextPatients);
      setMedicineHistory(nextHistory);
      await Promise.all([
        savePatients(userId, nextPatients),
        saveMedicineHistory(userId, nextHistory),
      ]);
    },
    [patients, medicineHistory, userId]
  );

  const addMedicineHistoryRecord = useCallback(
    async (input: MedicineHistoryInput): Promise<MedicineHistoryRecord> => {
      const now = new Date().toISOString();
      const record: MedicineHistoryRecord = {
        id: `medhist-${Date.now()}-${Math.floor(Math.random() * 10000)}`,
        patientId: input.patientId,
        prescriptionId: input.prescriptionId,
        medicineName: input.medicineName.trim(),
        brandName: input.brandName?.trim() || undefined,
        dosage: input.dosage?.trim() || undefined,
        strength: input.strength?.trim() || undefined,
        frequency: input.frequency?.trim() || undefined,
        startDate: input.startDate.trim() || now.slice(0, 10),
        endDate: input.endDate?.trim() || undefined,
        prescribingDoctor: input.prescribingDoctor?.trim() || undefined,
        instructions: input.instructions?.trim() || undefined,
        status: input.status,
        createdAt: now,
        updatedAt: now,
      };
      const next = [record, ...medicineHistory];
      setMedicineHistory(next);
      await saveMedicineHistory(userId, next);
      return record;
    },
    [medicineHistory, userId]
  );

  const updateMedicineHistoryRecord = useCallback(
    async (
      id: string,
      updates: Partial<
        Omit<MedicineHistoryRecord, 'id' | 'patientId' | 'createdAt'>
      >
    ) => {
      const now = new Date().toISOString();
      const next = medicineHistory.map((r) =>
        r.id === id
          ? {
              ...r,
              ...updates,
              updatedAt: now,
            }
          : r
      );
      setMedicineHistory(next);
      await saveMedicineHistory(userId, next);
    },
    [medicineHistory, userId]
  );

  const deleteMedicineHistoryRecord = useCallback(
    async (id: string) => {
      const next = medicineHistory.filter((r) => r.id !== id);
      setMedicineHistory(next);
      await saveMedicineHistory(userId, next);
    },
    [medicineHistory, userId]
  );

  /**
   * Appends each extracted medicine from a saved prescription as its own
   * historical record so older dosages/prescriptions are never overwritten.
   */
  const recordPrescriptionMedicines = useCallback(
    async (doc: PrescriptionDocument, patientId: string) => {
      if (!doc.medicines || doc.medicines.length === 0) return;
      const now = new Date().toISOString();
      const startDate =
        doc.prescriptionDate?.trim() || doc.createdAt.slice(0, 10) || now.slice(0, 10);

      const newRecords: MedicineHistoryRecord[] = doc.medicines
        .filter((m) => m.name.trim().length > 0)
        .map((m, idx) => ({
          id: `medhist-${Date.now()}-${idx}-${Math.floor(Math.random() * 1000)}`,
          patientId,
          prescriptionId: doc.id,
          medicineName: m.name.trim(),
          brandName: m.brandName?.trim() || undefined,
          dosage: m.dosage?.trim() || undefined,
          strength: m.strength?.trim() || undefined,
          frequency: m.frequency?.trim() || undefined,
          startDate,
          prescribingDoctor: doc.doctorName?.trim() || undefined,
          instructions: m.instructions?.trim() || undefined,
          status: 'active',
          createdAt: now,
          updatedAt: now,
        }));

      if (newRecords.length === 0) return;
      const next = [...newRecords, ...medicineHistory];
      setMedicineHistory(next);
      await saveMedicineHistory(userId, next);
    },
    [medicineHistory, userId]
  );

  const value = useMemo(
    () => ({
      isFamilyLoaded,
      familyError,
      patients,
      defaultPatient,
      medicineHistory,
      addPatient,
      updatePatient,
      deletePatient,
      addMedicineHistoryRecord,
      updateMedicineHistoryRecord,
      deleteMedicineHistoryRecord,
      recordPrescriptionMedicines,
    }),
    [
      isFamilyLoaded,
      familyError,
      patients,
      defaultPatient,
      medicineHistory,
      addPatient,
      updatePatient,
      deletePatient,
      addMedicineHistoryRecord,
      updateMedicineHistoryRecord,
      deleteMedicineHistoryRecord,
      recordPrescriptionMedicines,
    ]
  );

  return (
    <FamilyContext.Provider value={value}>{children}</FamilyContext.Provider>
  );
}

export function useFamilyState() {
  const ctx = useContext(FamilyContext);
  if (!ctx) {
    throw new Error('useFamilyState must be used within FamilyProvider');
  }
  return ctx;
}
