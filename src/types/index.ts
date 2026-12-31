/**
 * Core Domain Types for MediScan AI & Hidden SOS
 */

export type SupportedLanguage = 'en' | 'ta' | 'te';

export type DocumentCategory =
  | 'prescriptions'
  | 'medical_reports'
  | 'lab_reports'
  | 'other';

export interface DocumentFolder {
  id: string;
  name: string;
  category?: DocumentCategory;
  createdAt: string;
  updatedAt: string;
}

export interface PrescriptionPage {
  id: string;
  prescriptionId: string;
  pageNumber: number;
  imageUri: string;
  enhancedImageUri?: string;
  filterMode: 'original' | 'enhanced' | 'grayscale' | 'bw';
  rotation: number;
}

export interface ExtractedMedicine {
  id: string;
  name: string;
  brandName?: string;
  dosage?: string;
  strength?: string;
  frequency?: string;
  duration?: string;
  route?: string;
  instructions?: string;
  confidence: 'high' | 'medium' | 'low';
  fieldConfidence?: Record<string, 'high' | 'medium' | 'low'>;
  needsManualVerification: boolean;
}

export interface PrescriptionDocument {
  id: string;
  patientId?: string;
  title: string;
  category: DocumentCategory;
  folderId?: string;
  patientName?: string;
  doctorName?: string;
  hospitalName?: string;
  prescriptionDate?: string;
  notes?: string;
  pages: PrescriptionPage[];
  medicines: ExtractedMedicine[];
  pdfUri?: string;
  isFavorite: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface MedicineInfo {
  id: string;
  name: string;
  genericName?: string;
  brandNames: string[];
  purpose: string;
  commonUses: string[];
  howItWorks: string;
  commonSideEffects: string[];
  seriousSideEffects: string[];
  precautions: string[];
  potentialInteractions: string[];
  generalUsage: string;
  whenToSeekAdvice: string;
  tamilExplanation?: string;
  confidence: 'high' | 'medium' | 'low';
  isFavorite?: boolean;
}

// --- Family Health Types (Phase 3B) ---

export type PatientRelationship =
  | 'self'
  | 'father'
  | 'mother'
  | 'child'
  | 'grandfather'
  | 'grandmother'
  | 'custom';

export interface PatientProfile {
  id: string;
  userId?: string;
  name: string;
  relationship: PatientRelationship;
  customRelationship?: string;
  dateOfBirth?: string;
  photoUri?: string;
  notes?: string;
  isDefault?: boolean;
  createdAt: string;
  updatedAt: string;
}

export type MedicineHistoryStatus = 'active' | 'completed' | 'discontinued';

export interface MedicineHistoryRecord {
  id: string;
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
  createdAt: string;
  updatedAt: string;
}

// --- Medicine Reminder & Adherence Types (Phase 3C) ---

export type ReminderScheduleSlot =
  | 'morning'
  | 'afternoon'
  | 'evening'
  | 'night'
  | 'custom';

export type ReminderRepeatType = 'daily' | 'weekdays' | 'custom_days' | 'once';

export type ReminderStatus = 'active' | 'paused' | 'completed';

export type RingtoneSourceType = 'default' | 'system' | 'custom';

export interface ReminderRingtone {
  uri: string;
  title: string;
  sourceType: RingtoneSourceType;
}

export interface MedicineReminder {
  id: string;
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
  daysOfWeek?: number[]; // 1=Sun..7=Sat
  status: ReminderStatus;
  ringtone: ReminderRingtone;
  channelId: string;
  createdAt: string;
  updatedAt: string;
}

export type AdherenceAction = 'taken' | 'skipped' | 'snoozed';

export interface AdherenceLog {
  id: string;
  reminderId: string;
  patientId: string;
  medicineName: string;
  scheduledTime?: string;
  actionTime: string;
  action: AdherenceAction;
  notes?: string;
}

// --- Hidden SOS Types (Phase 2/3) ---

export type SOSEmergencyCategory =
  | 'fire'
  | 'robbery'
  | 'medical'
  | 'unsafe'
  | 'road_accident'
  | 'harassment'
  | 'natural_disaster'
  | 'missing_person'
  | 'other'
  | 'unknown';

export type SOSTriggerSource = 'manual' | 'category' | 'shake' | 'fall' | 'voice';

export type SOSDeliveryStatus =
  | 'pending'
  | 'sending'
  | 'sent'
  | 'delivered'
  | 'failed'
  | 'delivery_unknown';

export interface TrustedContact {
  id: string;
  name: string;
  phoneNumber: string;
  email?: string;
  relationship: string;
  preferredChannel: 'sms' | 'email' | 'both';
  enabled: boolean;
  verified: boolean;
}

export interface EmergencyProfile {
  displayName?: string;
  emergencyPhone?: string;
  bloodGroup?: string;
  medicalNotes?: string;
  allergies?: string;
  emergencyInstructions?: string;
}

export interface SOSContactDelivery {
  contactName: string;
  phoneNumber: string;
  status: SOSDeliveryStatus;
  detail?: string;
}

export interface SOSEvent {
  id: string;
  category: SOSEmergencyCategory;
  triggerSource: SOSTriggerSource;
  timestamp: string;
  latitude?: number;
  longitude?: number;
  locationAccuracy?: number;
  locationUnavailableReason?: string;
  deliveryStatus: SOSDeliveryStatus;
  contactDeliveries?: SOSContactDelivery[];
  audioRecordingUri?: string;
  videoRecordingUri?: string;
  recordingStatus: 'idle' | 'recording' | 'completed' | 'failed' | 'restricted';
  videoRecordingStatus?: 'idle' | 'recording' | 'completed' | 'failed' | 'restricted';
  isTest?: boolean;
  customMessage?: string;
}

export type ShakeSensitivity = 'low' | 'medium' | 'high';

export interface SecretAccessConfig {
  triggerItemKey: string;
  gestureType: 'double_tap' | 'long_press';
  passwordHash: string;
  passwordSalt: string;
  kdf?: 'pbkdf2-sha256';
  iterations?: number;
}
