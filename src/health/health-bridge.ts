import { PermissionsAndroid, Platform } from 'react-native';

import {
  combineDailySteps,
  computeDailySensorSteps,
  estimateActiveCaloriesFromSteps,
  estimateDistanceMetersFromSteps,
  getLocalDateKey,
} from '@/health/health-calculations';
import { HealthStore, type HealthUserPreferences } from '@/health/health-store';
import {
  NativeSos,
  type NativeHealthCapabilities,
} from '../../modules/native-sos';

export interface HealthDashboardSnapshot {
  capabilities: NativeHealthCapabilities;
  todaySteps: number;
  stepSource: 'health_connect' | 'device_sensor' | 'unavailable';
  distanceMeters: number;
  distanceEstimated: boolean;
  caloriesKcal: number;
  caloriesEstimated: boolean;
  heartRateBpm: number | null;
  heartRateTimestamp: string | null;
  heartRateSource: string | null;
  heartRateAuthorized: boolean;
  heartRateIsRecent: boolean;
  heartRateIsLive: boolean;
  spo2Percent: number | null;
  spo2Timestamp: string | null;
  spo2Source: string | null;
  spo2Authorized: boolean;
  sleepMinutes: number | null;
  sleepDate: string | null;
  sleepSource: string | null;
  sleepAuthorized: boolean;
  weeklySteps: { date: string; steps: number | null }[];
  rawCumulativeSteps: number | null;
  dailyBaselineSteps: number | null;
  lastSensorEventTimestamp: string | null;
  healthConnectRecordsCount: number;
  persistentServiceRunning: boolean;
}

const DEFAULT_CAPABILITIES: NativeHealthCapabilities = {
  androidApiLevel: 0,
  hasStepCounterSensor: false,
  hasHeartRateSensor: false,
  activityRecognitionGranted: false,
  healthConnectSupported: false,
  healthConnectAvailable: false,
  healthConnectAuthorized: false,
};

export async function requestAndroidActivityRecognitionPermission(): Promise<boolean> {
  if (Platform.OS !== 'android') return true;
  if (typeof Platform.Version === 'number' && Platform.Version < 29) {
    return true;
  }
  const perm = PermissionsAndroid.PERMISSIONS.ACTIVITY_RECOGNITION;
  const already = await PermissionsAndroid.check(perm);
  if (already) return true;
  const res = await PermissionsAndroid.request(perm, {
    title: 'Activity Recognition Permission',
    message:
      'MamoriRx AI uses your phone’s step counter sensor to track daily steps privately on your device.',
    buttonPositive: 'Allow',
    buttonNegative: 'Cancel',
  });
  return res === PermissionsAndroid.RESULTS.GRANTED;
}

export async function openNativeHealthConnectPermissions(): Promise<boolean> {
  if (Platform.OS !== 'android' || !NativeSos?.openHealthConnectPermissions) {
    return false;
  }
  try {
    return await NativeSos.openHealthConnectPermissions();
  } catch {
    return false;
  }
}

export async function loadHealthDashboardSnapshot(
  prefs: HealthUserPreferences
): Promise<HealthDashboardSnapshot> {
  const todayKey = getLocalDateKey();

  const capabilities: NativeHealthCapabilities =
    Platform.OS === 'android' && NativeSos?.getHealthCapabilities
      ? await NativeSos.getHealthCapabilities().catch(() => DEFAULT_CAPABILITIES)
      : DEFAULT_CAPABILITIES;

  let hcSummary = null;
  if (
    Platform.OS === 'android' &&
    NativeSos?.readHealthConnectSummary &&
    capabilities.healthConnectAvailable
  ) {
    hcSummary = await NativeSos.readHealthConnectSummary().catch(() => null);
  }

  let sensorDailySteps: number | null = null;
  let rawCumulativeSteps: number | null =
    typeof capabilities.lastRawStepSample === 'number'
      ? capabilities.lastRawStepSample
      : null;
  let dailyBaselineSteps: number | null = null;

  if (
    Platform.OS === 'android' &&
    NativeSos?.readHardwareStepCounter &&
    capabilities.hasStepCounterSensor &&
    capabilities.activityRecognitionGranted
  ) {
    const sample = await NativeSos.readHardwareStepCounter().catch(() => null);
    if (typeof sample === 'number' && Number.isFinite(sample)) {
      rawCumulativeSteps = sample;
      const prevSensor = await HealthStore.getSensorState();
      const nextSensor = computeDailySensorSteps(prevSensor, sample, todayKey);
      await HealthStore.saveSensorState(nextSensor);
      sensorDailySteps = nextSensor.dailySteps;
      dailyBaselineSteps = nextSensor.baselineCounter;
    } else {
      const prevSensor = await HealthStore.getSensorState();
      if (prevSensor && prevSensor.dateKey === todayKey) {
        sensorDailySteps = prevSensor.dailySteps;
        dailyBaselineSteps = prevSensor.baselineCounter;
      }
    }
  }

  const combined = combineDailySteps({
    healthConnectAuthorized: Boolean(hcSummary?.authorized),
    healthConnectSteps: hcSummary?.todaySteps,
    sensorSteps: sensorDailySteps,
  });

  let localHistory = await HealthStore.getDailyHistory();
  if (combined.source !== 'unavailable') {
    localHistory = await HealthStore.upsertDailySteps({
      date: todayKey,
      steps: combined.steps,
      source: combined.source,
    });
  }

  const hcDistance =
    typeof hcSummary?.todayDistanceMeters === 'number' &&
    hcSummary.todayDistanceMeters > 0
      ? Math.round(hcSummary.todayDistanceMeters)
      : null;
  const distanceMeters =
    hcDistance ?? estimateDistanceMetersFromSteps(combined.steps, prefs.heightCm);

  const hcCalories =
    typeof hcSummary?.todayCaloriesKcal === 'number' &&
    hcSummary.todayCaloriesKcal > 0
      ? Math.round(hcSummary.todayCaloriesKcal)
      : null;
  const caloriesKcal =
    hcCalories ??
    estimateActiveCaloriesFromSteps(
      combined.steps,
      prefs.weightKg,
      prefs.heightCm
    );

  const persistentServiceRunning =
    Platform.OS === 'android' && NativeSos?.isPersistentStepTrackingRunning
      ? await NativeSos.isPersistentStepTrackingRunning().catch(() => false)
      : false;

  const heartRateTimestamp = hcSummary?.latestHeartRateTime ?? null;
  const heartRateMs = heartRateTimestamp ? Date.parse(heartRateTimestamp) : NaN;
  const heartRateIsRecent =
    Number.isFinite(heartRateMs) && Date.now() - heartRateMs <= 2 * 60 * 60 * 1000;

  return {
    capabilities,
    todaySteps: combined.steps,
    stepSource: combined.source,
    distanceMeters,
    distanceEstimated: hcDistance === null,
    caloriesKcal,
    caloriesEstimated: hcCalories === null,
    heartRateBpm:
      typeof hcSummary?.latestHeartRateBpm === 'number'
        ? Math.round(hcSummary.latestHeartRateBpm)
        : null,
    heartRateTimestamp,
    heartRateSource: hcSummary?.latestHeartRateSource ?? null,
    heartRateAuthorized: Boolean(hcSummary?.heartRateAuthorized),
    heartRateIsRecent,
    heartRateIsLive: false,
    spo2Percent:
      typeof hcSummary?.latestSpo2Percent === 'number'
        ? Math.round(hcSummary.latestSpo2Percent)
        : null,
    spo2Timestamp: hcSummary?.latestSpo2Time ?? null,
    spo2Source: hcSummary?.latestSpo2Source ?? null,
    spo2Authorized: Boolean(hcSummary?.spo2Authorized),
    sleepMinutes:
      typeof hcSummary?.sleepMinutes === 'number' ? hcSummary.sleepMinutes : null,
    sleepDate: hcSummary?.sleepDate ?? null,
    sleepSource: hcSummary?.sleepSource ?? null,
    sleepAuthorized: Boolean(hcSummary?.sleepAuthorized),
    weeklySteps: HealthStore.buildWeeklySeries(localHistory, hcSummary?.weeklySteps),
    rawCumulativeSteps,
    dailyBaselineSteps,
    lastSensorEventTimestamp: capabilities.lastSensorEventTimestamp ?? null,
    healthConnectRecordsCount: hcSummary?.stepsRecordCount ?? 0,
    persistentServiceRunning,
  };
}

export async function startPersistentStepTracking(): Promise<boolean> {
  if (Platform.OS !== 'android' || !NativeSos?.startPersistentStepTracking) {
    return false;
  }
  try {
    return await NativeSos.startPersistentStepTracking();
  } catch {
    return false;
  }
}

export async function stopPersistentStepTracking(): Promise<boolean> {
  if (Platform.OS !== 'android' || !NativeSos?.stopPersistentStepTracking) {
    return false;
  }
  try {
    return await NativeSos.stopPersistentStepTracking();
  } catch {
    return false;
  }
}

export async function startNativeStepCounter(): Promise<boolean> {
  if (Platform.OS !== 'android' || !NativeSos?.startStepCounterUpdates) {
    return false;
  }
  try {
    return await NativeSos.startStepCounterUpdates();
  } catch {
    return false;
  }
}

export async function stopNativeStepCounter(): Promise<void> {
  if (Platform.OS !== 'android' || !NativeSos?.stopStepCounterUpdates) {
    return;
  }
  try {
    await NativeSos.stopStepCounterUpdates();
  } catch {
    // ignore cleanup errors
  }
}

export function subscribeToNativeStepCounter(
  onSample: (payload: { rawSteps: number; timestamp: string }) => void
): () => void {
  if (Platform.OS !== 'android' || !NativeSos?.addListener) {
    return () => {};
  }
  const sub = NativeSos.addListener('onStepCounterUpdate', onSample);
  return () => sub.remove();
}

export async function applyLiveStepCounterSample(
  prevSnapshot: HealthDashboardSnapshot,
  prefs: HealthUserPreferences,
  rawSteps: number,
  timestamp: string
): Promise<HealthDashboardSnapshot> {
  const todayKey = getLocalDateKey();
  const prevSensor = await HealthStore.getSensorState();
  const nextSensor = computeDailySensorSteps(prevSensor, rawSteps, todayKey);
  await HealthStore.saveSensorState(nextSensor);

  const combined = combineDailySteps({
    healthConnectAuthorized: prevSnapshot.stepSource === 'health_connect',
    healthConnectSteps:
      prevSnapshot.stepSource === 'health_connect' ? prevSnapshot.todaySteps : null,
    sensorSteps: nextSensor.dailySteps,
  });

  let localHistory = await HealthStore.getDailyHistory();
  if (combined.source !== 'unavailable') {
    localHistory = await HealthStore.upsertDailySteps({
      date: todayKey,
      steps: combined.steps,
      source: combined.source,
    });
  }

  return {
    ...prevSnapshot,
    todaySteps: combined.steps,
    stepSource: combined.source,
    distanceMeters: prevSnapshot.distanceEstimated
      ? estimateDistanceMetersFromSteps(combined.steps, prefs.heightCm)
      : prevSnapshot.distanceMeters,
    caloriesKcal: prevSnapshot.caloriesEstimated
      ? estimateActiveCaloriesFromSteps(
          combined.steps,
          prefs.weightKg,
          prefs.heightCm
        )
      : prevSnapshot.caloriesKcal,
    weeklySteps: HealthStore.buildWeeklySeries(localHistory),
    rawCumulativeSteps: rawSteps,
    dailyBaselineSteps: nextSensor.baselineCounter,
    lastSensorEventTimestamp: timestamp,
  };
}
