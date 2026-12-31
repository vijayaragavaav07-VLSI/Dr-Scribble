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

export type VoiceSosStatusKey =
  | 'disabled'
  | 'permission_required'
  | 'active'
  | 'listening'
  | 'language_unavailable'
  | 'error'
  | 'unavailable';

export interface NativeVoiceSosStatus {
  supported: boolean;
  recognitionAvailable: boolean;
  onDeviceAvailable: boolean;
  micPermissionGranted: boolean;
  running: boolean;
  listening: boolean;
  paused: boolean;
  status: VoiceSosStatusKey;
  lastErrorCode?: number;
  phrase: string;
  language: string;
}

export interface NativeVoiceSosDetectedPayload {
  phrase: string;
  transcript: string;
  timestamp: number;
}

export interface NativeVoiceSosStatePayload {
  status: VoiceSosStatusKey;
  running: boolean;
  listening: boolean;
  errorCode?: number;
}

export interface NativeVoiceLanguageSupport {
  checked: boolean;
  available: boolean;
  supportedLanguages: string[];
}

export interface NativeVoiceTestProgressPayload {
  stage: 'initializing' | 'ready' | 'receiving_speech' | 'completed' | 'error';
  transcript?: string;
  errorCode?: number;
}

export interface NativeVoiceTestResult {
  recognizedSpeech: boolean;
  matched: boolean;
  transcript: string;
  errorCode?: number;
  error?: string;
}

export interface NativeSmsDeliveryResult {
  phoneNumber: string;
  status: Extract<
    SOSDeliveryStatus,
    'sent' | 'delivered' | 'failed' | 'delivery_unknown'
  >;
  detail?: string;
}

export interface NativeLiveLocationStatus {
  running: boolean;
  eventId: string | null;
  latitude: number | null;
  longitude: number | null;
  updatesSent: number;
  intervalSeconds: number;
  statusText: string;
  lastUpdatedAt: string | null;
}

export interface NativeHealthCapabilities {
  androidApiLevel: number;
  hasStepCounterSensor: boolean;
  hasHeartRateSensor: boolean;
  activityRecognitionGranted: boolean;
  healthConnectSupported: boolean;
  healthConnectAvailable: boolean;
  healthConnectAuthorized: boolean;
  lastRawStepSample?: number | null;
  lastSensorEventTimestamp?: string | null;
}

export interface NativeHealthConnectSummary {
  available: boolean;
  authorized?: boolean;
  heartRateAuthorized?: boolean;
  spo2Authorized?: boolean;
  sleepAuthorized?: boolean;
  stepsRecordCount?: number;
  reason?: string;
  todaySteps?: number;
  todayDistanceMeters?: number;
  todayCaloriesKcal?: number;
  latestHeartRateBpm?: number | null;
  latestHeartRateTime?: string | null;
  latestHeartRateSource?: string | null;
  latestSpo2Percent?: number | null;
  latestSpo2Time?: string | null;
  latestSpo2Source?: string | null;
  sleepMinutes?: number | null;
  sleepDate?: string | null;
  sleepSource?: string | null;
  weeklySteps?: { date: string; steps: number }[];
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
  getVoiceSosStatus(): Promise<NativeVoiceSosStatus>;
  startVoiceSosMonitoring(
    phrase: string,
    language: string
  ): Promise<NativeVoiceSosStatus>;
  stopVoiceSosMonitoring(): Promise<NativeVoiceSosStatus>;
  updateVoiceSosConfig(
    phrase: string,
    language: string
  ): Promise<NativeVoiceSosStatus>;
  pauseVoiceSosMonitoring(): Promise<boolean>;
  resumeVoiceSosMonitoring(): Promise<boolean>;
  consumePendingVoiceTrigger(): Promise<NativeVoiceSosDetectedPayload | null>;
  checkVoiceLanguageSupport(
    language: string
  ): Promise<NativeVoiceLanguageSupport>;
  openVoiceLanguageSettings(): Promise<boolean>;
  testVoiceSosRecognition(
    phrase: string,
    language: string
  ): Promise<NativeVoiceTestResult>;
  stopVoiceSosTest(): Promise<boolean>;
  sendSosSms(
    phoneNumbers: string[],
    message: string
  ): Promise<NativeSmsDeliveryResult[]>;
  getLiveLocationStatus(): Promise<NativeLiveLocationStatus>;
  startLiveLocationTracking(
    eventId: string,
    intervalSeconds: number,
    testModeEnabled: boolean,
    autoSmsEnabled: boolean,
    senderName: string,
    phoneNumbers: string[],
    initialLat: number | null,
    initialLon: number | null
  ): Promise<NativeLiveLocationStatus>;
  stopLiveLocationTracking(): Promise<NativeLiveLocationStatus>;
  getHealthCapabilities(): Promise<NativeHealthCapabilities>;
  openHealthConnectPermissions(): Promise<boolean>;
  readHardwareStepCounter(): Promise<number | null>;
  readHealthConnectSummary(): Promise<NativeHealthConnectSummary>;
  startStepCounterUpdates(): Promise<boolean>;
  stopStepCounterUpdates(): Promise<boolean>;
  startPersistentStepTracking(): Promise<boolean>;
  stopPersistentStepTracking(): Promise<boolean>;
  isPersistentStepTrackingRunning(): Promise<boolean>;
  showFamilyConnectNotification(
    messageId: string,
    senderName: string,
    messageType: string,
    isEmergency: boolean,
    timestampIso: string,
    previewText: string,
    showLockScreenPreview: boolean
  ): Promise<boolean>;
  showFamilyLinkNotification(
    linkId: string,
    senderName: string,
    showLockScreenPreview: boolean
  ): Promise<boolean>;
  configureFamilyConnectSync(
    supabaseUrl: string,
    anonKey: string,
    accessToken: string,
    userId: string,
    lockScreenPreview: boolean
  ): Promise<boolean>;
  stopFamilyConnectSync(): Promise<boolean>;
  addListener?(
    eventName:
      | 'onShakeDetected'
      | 'onServiceStateChanged'
      | 'onSosCountdownStarted'
      | 'onSosCountdownTick'
      | 'onSosCountdownCancelled'
      | 'onSosCountdownExpired'
      | 'onReminderAction'
      | 'onThermalStatusChanged'
      | 'onVoiceSosDetected'
      | 'onVoiceSosStateChanged'
      | 'onVoiceTestProgress'
      | 'onLiveLocationStateChanged'
      | 'onStepCounterUpdate',
    listener: (event: any) => void
  ): { remove: () => void };
}

export const NativeSos =
  requireOptionalNativeModule<NativeSosModuleInterface>('NativeSos');
