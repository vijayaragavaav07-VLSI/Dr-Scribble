import { requireOptionalNativeModule } from 'expo-modules-core';

import type { ShakeSensitivity, SOSDeliveryStatus } from '@/types';

export type AutoDetectionSource = 'shake' | 'fall';

export interface NativeSosStatus {
  supported: boolean;
  running: boolean;
  sensorAvailable: boolean;
  sensitivity: ShakeSensitivity;
  shakeEnabled?: boolean;
  fallEnabled?: boolean;
  countdownSeconds?: number;
  activeCountdownSource?: string;
  activeCountdownRemaining?: number;
  startAfterReboot: boolean;
  notificationPermissionGranted: boolean;
  smsPermissionGranted?: boolean;
  ignoringBatteryOptimizations: boolean;
  canScheduleExactAlarms?: boolean;
  androidApiLevel: number;
}

export interface NativeSystemRingtone {
  title: string;
  uri: string;
  type: 'alarm' | 'notification';
}

export interface NativeCustomAudioResult {
  uri: string;
  title: string;
}

export interface NativeReminderActionPayload {
  reminderId: string;
  patientId: string;
  medicineName: string;
  action: 'taken' | 'skipped' | 'snoozed';
  actionTime: string;
}

export interface NativeScheduleReminderResult {
  scheduled: boolean;
  nextTriggerMs?: number;
  exactAlarmGranted?: boolean;
  soundFallback?: boolean;
  reason?: string;
}

export type ThermalStatusKey =
  | 'none'
  | 'light'
  | 'moderate'
  | 'severe'
  | 'critical'
  | 'emergency'
  | 'shutdown'
  | 'unsupported';

export interface NativeThermalSnapshot {
  thermalApiSupported: boolean;
  statusCode: number;
  statusKey: ThermalStatusKey;
  statusLabel: string;
  temperatureCelsius: number | null;
  sensorAvailable: boolean;
  sensorSource: 'battery_sensor' | 'unavailable';
  alertsEnabled: boolean;
  alertThreshold: 'moderate' | 'severe' | 'critical';
  updatedAt: number;
  androidApiLevel: number;
}

export interface NativeShakeTriggerPayload {
  timestamp: number;
  sensitivity: ShakeSensitivity;
}

export interface NativeAutoTriggerPayload {
  source: AutoDetectionSource;
  timestamp: number;
  sensitivity: ShakeSensitivity;
  expired: boolean;
}

export interface NativeCountdownStartedPayload {
  source: AutoDetectionSource;
  timestamp: number;
  remainingSeconds: number;
  sensitivity: ShakeSensitivity;
}

export interface NativeCountdownTickPayload {
  source: AutoDetectionSource;
  remainingSeconds: number;
}

export interface NativeCountdownCancelledPayload {
  source: AutoDetectionSource;
  reason: 'user' | 'pickup';
}

export interface NativeCountdownExpiredPayload {
  source: AutoDetectionSource;
  timestamp: number;
  sensitivity: ShakeSensitivity;
}

export interface NativeSmsDeliveryResult {
  phoneNumber: string;
  status: Extract<
    SOSDeliveryStatus,
    'sent' | 'delivered' | 'failed' | 'delivery_unknown'
  >;
  detail?: string;
}

interface NativeSosModuleInterface {
  startMonitoring(sensitivity: string): Promise<NativeSosStatus>;
  startMonitoringConfig(
    shakeEnabled: boolean,
    fallEnabled: boolean,
    sensitivity: string,
    countdownSeconds: number
  ): Promise<NativeSosStatus>;
  updateMonitoringConfig(
    shakeEnabled: boolean,
    fallEnabled: boolean,
    sensitivity: string,
    countdownSeconds: number
  ): Promise<NativeSosStatus>;
  setConfiguringSettings(configuring: boolean): Promise<boolean>;
  cancelActiveCountdown(): Promise<boolean>;
  sendSosNow(): Promise<boolean>;
  stopMonitoring(): Promise<NativeSosStatus>;
  updateSensitivity(sensitivity: string): Promise<NativeSosStatus>;
  setStartAfterReboot(enabled: boolean): Promise<boolean>;
  getStatus(): Promise<NativeSosStatus>;
  derivePbkdf2Sha256(
    password: string,
    saltHex: string,
    iterations: number
  ): Promise<string>;
  consumePendingShakeEvent(): Promise<NativeShakeTriggerPayload | null>;
  consumePendingAutoTrigger(): Promise<NativeAutoTriggerPayload | null>;
  openBatteryOptimizationSettings(): Promise<boolean>;
  scheduleMedicineReminder(
    reminderJsonString: string
  ): Promise<NativeScheduleReminderResult>;
  cancelMedicineReminder(reminderId: string): Promise<boolean>;
  consumePendingReminderActions(): Promise<NativeReminderActionPayload[]>;
  getSystemRingtones(): Promise<NativeSystemRingtone[]>;
  previewRingtone(
    uri?: string | null
  ): Promise<{ ok: boolean; fallbackUsed?: boolean; error?: string }>;
  stopRingtonePreview(): Promise<boolean>;
  openExactAlarmSettings(): Promise<boolean>;
  pickCustomAudio(): Promise<NativeCustomAudioResult | null>;
  getThermalSnapshot(): Promise<NativeThermalSnapshot>;
  configureThermalAlerts(
    enabled: boolean,
    threshold: string
  ): Promise<NativeThermalSnapshot>;
  sendSosSms(
    phoneNumbers: string[],
    message: string
  ): Promise<NativeSmsDeliveryResult[]>;
  addListener?(
    eventName:
      | 'onShakeDetected'
      | 'onServiceStateChanged'
      | 'onSosCountdownStarted'
      | 'onSosCountdownTick'
      | 'onSosCountdownCancelled'
      | 'onSosCountdownExpired'
      | 'onReminderAction'
      | 'onThermalStatusChanged',
    listener: (event: any) => void
  ): { remove: () => void };
}

export const NativeSos =
  requireOptionalNativeModule<NativeSosModuleInterface>('NativeSos');
