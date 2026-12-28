import { PermissionsAndroid, Platform } from 'react-native';

import {
  NativeSos,
  type NativeAutoTriggerPayload,
  type NativeCountdownCancelledPayload,
  type NativeCountdownExpiredPayload,
  type NativeCountdownStartedPayload,
  type NativeCountdownTickPayload,
  type NativeCustomAudioResult,
  type NativeReminderActionPayload,
  type NativeScheduleReminderResult,
  type NativeShakeTriggerPayload,
  type NativeSmsDeliveryResult,
  type NativeSosStatus,
  type NativeSystemRingtone,
  type NativeThermalSnapshot,
} from '../../modules/native-sos';
import type { ShakeSensitivity } from '@/types';

const UNSUPPORTED_STATUS: NativeSosStatus = {
  supported: false,
  running: false,
  sensorAvailable: false,
  sensitivity: 'medium',
  startAfterReboot: false,
  notificationPermissionGranted: false,
  smsPermissionGranted: false,
  ignoringBatteryOptimizations: false,
  androidApiLevel: 0,
};

export async function requestAndroidSmsPermission(): Promise<boolean> {
  if (Platform.OS !== 'android') return false;
  const already = await PermissionsAndroid.check(
    PermissionsAndroid.PERMISSIONS.SEND_SMS
  );
  if (already) return true;
  const result = await PermissionsAndroid.request(
    PermissionsAndroid.PERMISSIONS.SEND_SMS,
    {
      title: 'SMS Permission for Emergency SOS',
      message:
        'CareShield AI needs SMS permission to send emergency alerts directly from your SIM card to your trusted contacts when Safe Test Mode is turned off.',
      buttonPositive: 'Allow',
      buttonNegative: 'Cancel',
    }
  );
  return result === PermissionsAndroid.RESULTS.GRANTED;
}

export async function sendNativeSosSms(
  phoneNumbers: string[],
  message: string
): Promise<NativeSmsDeliveryResult[]> {
  if (Platform.OS !== 'android' || !NativeSos) {
    return phoneNumbers.map((phoneNumber) => ({
      phoneNumber,
      status: 'failed',
      detail: 'Native Android SmsManager unavailable (requires Android APK)',
    }));
  }
  return NativeSos.sendSosSms(phoneNumbers, message);
}

export async function requestAndroidNotificationPermission(): Promise<boolean> {
  if (Platform.OS !== 'android') return true;
  if (typeof Platform.Version === 'number' && Platform.Version < 33) {
    return true;
  }
  const result = await PermissionsAndroid.request(
    PermissionsAndroid.PERMISSIONS.POST_NOTIFICATIONS,
    {
      title: 'Notification Permission Required',
      message:
        'CareShield AI needs notification permission to show the required foreground service status while shake monitoring is active.',
      buttonPositive: 'Allow',
      buttonNegative: 'Cancel',
    }
  );
  return result === PermissionsAndroid.RESULTS.GRANTED;
}

export async function getNativeSosStatus(): Promise<NativeSosStatus> {
  if (Platform.OS !== 'android' || !NativeSos) {
    return UNSUPPORTED_STATUS;
  }
  try {
    return await NativeSos.getStatus();
  } catch {
    return UNSUPPORTED_STATUS;
  }
}

export async function startNativeShakeMonitoring(
  sensitivity: ShakeSensitivity
): Promise<NativeSosStatus> {
  if (Platform.OS !== 'android' || !NativeSos) {
    return UNSUPPORTED_STATUS;
  }
  return NativeSos.startMonitoring(sensitivity);
}

export async function stopNativeShakeMonitoring(): Promise<NativeSosStatus> {
  if (Platform.OS !== 'android' || !NativeSos) {
    return UNSUPPORTED_STATUS;
  }
  return NativeSos.stopMonitoring();
}

export async function updateNativeSensitivity(
  sensitivity: ShakeSensitivity
): Promise<NativeSosStatus> {
  if (Platform.OS !== 'android' || !NativeSos) {
    return UNSUPPORTED_STATUS;
  }
  return NativeSos.updateSensitivity(sensitivity);
}

export async function setNativeBootRecovery(enabled: boolean): Promise<boolean> {
  if (Platform.OS !== 'android' || !NativeSos) {
    return false;
  }
  return NativeSos.setStartAfterReboot(enabled);
}

export async function consumePendingNativeShake(): Promise<NativeShakeTriggerPayload | null> {
  if (Platform.OS !== 'android' || !NativeSos) {
    return null;
  }
  try {
    return await NativeSos.consumePendingShakeEvent();
  } catch {
    return null;
  }
}

export async function openBatterySettings(): Promise<boolean> {
  if (Platform.OS !== 'android' || !NativeSos) {
    return false;
  }
  return NativeSos.openBatteryOptimizationSettings();
}

export function subscribeToNativeShake(
  onShake: (payload: NativeShakeTriggerPayload) => void
): () => void {
  if (Platform.OS !== 'android' || !NativeSos?.addListener) {
    return () => {};
  }
  const sub = NativeSos.addListener('onShakeDetected', onShake);
  return () => sub.remove();
}

export async function startNativeDetectionMonitoring(
  shakeEnabled: boolean,
  fallEnabled: boolean,
  sensitivity: ShakeSensitivity,
  countdownSeconds = 10
): Promise<NativeSosStatus> {
  if (Platform.OS !== 'android' || !NativeSos) {
    return UNSUPPORTED_STATUS;
  }
  if (NativeSos.startMonitoringConfig) {
    return NativeSos.startMonitoringConfig(
      shakeEnabled,
      fallEnabled,
      sensitivity,
      countdownSeconds
    );
  }
  return NativeSos.startMonitoring(sensitivity);
}

export async function updateNativeDetectionConfig(
  shakeEnabled: boolean,
  fallEnabled: boolean,
  sensitivity: ShakeSensitivity,
  countdownSeconds = 10
): Promise<NativeSosStatus> {
  if (Platform.OS !== 'android' || !NativeSos) {
    return UNSUPPORTED_STATUS;
  }
  if (NativeSos.updateMonitoringConfig) {
    return NativeSos.updateMonitoringConfig(
      shakeEnabled,
      fallEnabled,
      sensitivity,
      countdownSeconds
    );
  }
  return NativeSos.updateSensitivity(sensitivity);
}

export async function setNativeConfiguringSettings(
  configuring: boolean
): Promise<boolean> {
  if (Platform.OS !== 'android' || !NativeSos?.setConfiguringSettings) {
    return false;
  }
  return NativeSos.setConfiguringSettings(configuring);
}

export async function cancelNativeActiveCountdown(): Promise<boolean> {
  if (Platform.OS !== 'android' || !NativeSos?.cancelActiveCountdown) {
    return false;
  }
  return NativeSos.cancelActiveCountdown();
}

export async function sendNativeSosNow(): Promise<boolean> {
  if (Platform.OS !== 'android' || !NativeSos?.sendSosNow) {
    return false;
  }
  return NativeSos.sendSosNow();
}

export async function consumePendingNativeAutoTrigger(): Promise<NativeAutoTriggerPayload | null> {
  if (Platform.OS !== 'android' || !NativeSos?.consumePendingAutoTrigger) {
    return null;
  }
  try {
    return await NativeSos.consumePendingAutoTrigger();
  } catch {
    return null;
  }
}

export function subscribeToNativeCountdownEvents(handlers: {
  onStarted?: (payload: NativeCountdownStartedPayload) => void;
  onTick?: (payload: NativeCountdownTickPayload) => void;
  onCancelled?: (payload: NativeCountdownCancelledPayload) => void;
  onExpired?: (payload: NativeCountdownExpiredPayload) => void;
}): () => void {
  if (Platform.OS !== 'android' || !NativeSos?.addListener) {
    return () => {};
  }
  const subs: { remove: () => void }[] = [];
  if (handlers.onStarted) {
    subs.push(NativeSos.addListener('onSosCountdownStarted', handlers.onStarted));
  }
  if (handlers.onTick) {
    subs.push(NativeSos.addListener('onSosCountdownTick', handlers.onTick));
  }
  if (handlers.onCancelled) {
    subs.push(
      NativeSos.addListener('onSosCountdownCancelled', handlers.onCancelled)
    );
  }
  if (handlers.onExpired) {
    subs.push(NativeSos.addListener('onSosCountdownExpired', handlers.onExpired));
  }
  return () => {
    subs.forEach((s) => s.remove());
  };
}

export async function deriveNativePbkdf2Sha256(
  password: string,
  saltHex: string,
  iterations: number
): Promise<string | null> {
  if (Platform.OS !== 'android' || !NativeSos?.derivePbkdf2Sha256) {
    return null;
  }
  try {
    return await NativeSos.derivePbkdf2Sha256(password, saltHex, iterations);
  } catch {
    return null;
  }
}

export function subscribeToServiceState(
  onChange: (running: boolean) => void
): () => void {
  if (Platform.OS !== 'android' || !NativeSos?.addListener) {
    return () => {};
  }
  const sub = NativeSos.addListener('onServiceStateChanged', (ev: { running: boolean }) =>
    onChange(Boolean(ev?.running))
  );
  return () => sub.remove();
}

export async function scheduleNativeMedicineReminder(payload: {
  id: string;
  patientId: string;
  patientName: string;
  medicineName: string;
  dosage?: string;
  instructions?: string;
  timeHHmm: string;
  startDate: string;
  endDate?: string;
  repeatType: string;
  daysOfWeek?: number[];
  status: string;
  channelId: string;
  soundUri: string;
}): Promise<NativeScheduleReminderResult> {
  if (Platform.OS !== 'android' || !NativeSos?.scheduleMedicineReminder) {
    return {
      scheduled: false,
      reason: 'Native Android scheduler unavailable (requires Android APK)',
    };
  }
  return NativeSos.scheduleMedicineReminder(JSON.stringify(payload));
}

export async function cancelNativeMedicineReminder(
  reminderId: string
): Promise<boolean> {
  if (Platform.OS !== 'android' || !NativeSos?.cancelMedicineReminder) {
    return false;
  }
  return NativeSos.cancelMedicineReminder(reminderId);
}

export async function consumePendingNativeReminderActions(): Promise<
  NativeReminderActionPayload[]
> {
  if (Platform.OS !== 'android' || !NativeSos?.consumePendingReminderActions) {
    return [];
  }
  try {
    return await NativeSos.consumePendingReminderActions();
  } catch {
    return [];
  }
}

export function subscribeToNativeReminderActions(
  onAction: (payload: NativeReminderActionPayload) => void
): () => void {
  if (Platform.OS !== 'android' || !NativeSos?.addListener) {
    return () => {};
  }
  const sub = NativeSos.addListener('onReminderAction', onAction);
  return () => sub.remove();
}

export async function getNativeSystemRingtones(): Promise<NativeSystemRingtone[]> {
  if (Platform.OS !== 'android' || !NativeSos?.getSystemRingtones) {
    return [];
  }
  try {
    return await NativeSos.getSystemRingtones();
  } catch {
    return [];
  }
}

export async function previewNativeRingtone(
  uri?: string | null
): Promise<{ ok: boolean; fallbackUsed?: boolean; error?: string }> {
  if (Platform.OS !== 'android' || !NativeSos?.previewRingtone) {
    return { ok: false, error: 'Ringtone preview requires Android APK' };
  }
  return NativeSos.previewRingtone(uri ?? '');
}

export async function stopNativeRingtonePreview(): Promise<boolean> {
  if (Platform.OS !== 'android' || !NativeSos?.stopRingtonePreview) {
    return false;
  }
  return NativeSos.stopRingtonePreview();
}

export async function openNativeExactAlarmSettings(): Promise<boolean> {
  if (Platform.OS !== 'android' || !NativeSos?.openExactAlarmSettings) {
    return false;
  }
  return NativeSos.openExactAlarmSettings();
}

export async function pickNativeCustomAudio(): Promise<NativeCustomAudioResult | null> {
  if (Platform.OS !== 'android' || !NativeSos?.pickCustomAudio) {
    return null;
  }
  return NativeSos.pickCustomAudio();
}

export async function getNativeThermalSnapshot(): Promise<NativeThermalSnapshot> {
  if (Platform.OS !== 'android' || !NativeSos?.getThermalSnapshot) {
    return {
      thermalApiSupported: false,
      statusCode: -1,
      statusKey: 'unsupported',
      statusLabel: 'Unavailable (requires Android APK)',
      temperatureCelsius: null,
      sensorAvailable: false,
      sensorSource: 'unavailable',
      alertsEnabled: false,
      alertThreshold: 'severe',
      updatedAt: Date.now(),
      androidApiLevel: 0,
    };
  }
  return NativeSos.getThermalSnapshot();
}

export async function configureNativeThermalAlerts(
  enabled: boolean,
  threshold: 'moderate' | 'severe' | 'critical'
): Promise<NativeThermalSnapshot> {
  if (Platform.OS !== 'android' || !NativeSos?.configureThermalAlerts) {
    return getNativeThermalSnapshot();
  }
  return NativeSos.configureThermalAlerts(enabled, threshold);
}

export function subscribeToNativeThermalChanges(
  onChanged: (snapshot: NativeThermalSnapshot) => void
): () => void {
  if (Platform.OS !== 'android' || !NativeSos?.addListener) {
    return () => {};
  }
  const sub = NativeSos.addListener('onThermalStatusChanged', onChanged);
  return () => sub.remove();
}
