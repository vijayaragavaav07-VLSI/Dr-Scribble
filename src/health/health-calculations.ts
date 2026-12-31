export interface DailySensorStepState {
  dateKey: string;
  baselineCounter: number;
  lastCounter: number;
  accumulatedOffset: number;
  dailySteps: number;
}

export function getLocalDateKey(date: Date = new Date()): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function getLast7DateKeys(today: Date = new Date()): string[] {
  const keys: string[] = [];
  for (let i = 6; i >= 0; i -= 1) {
    const dt = new Date(today.getFullYear(), today.getMonth(), today.getDate() - i);
    keys.push(getLocalDateKey(dt));
  }
  return keys;
}

/**
 * Updates daily step count from Android's cumulative TYPE_STEP_COUNTER sample
 * while handling midnight resets and device reboots without negative jumps.
 */
export function computeDailySensorSteps(
  prev: DailySensorStepState | null,
  hardwareSample: number,
  todayKey: string
): DailySensorStepState {
  const safeSample = Math.max(0, Math.floor(hardwareSample));

  if (!prev || prev.dateKey !== todayKey) {
    return {
      dateKey: todayKey,
      baselineCounter: safeSample,
      lastCounter: safeSample,
      accumulatedOffset: 0,
      dailySteps: 0,
    };
  }

  // Device rebooted: hardware step counter reset to a smaller number
  if (safeSample < prev.lastCounter) {
    const nextOffset = prev.dailySteps;
    return {
      dateKey: todayKey,
      baselineCounter: 0,
      lastCounter: safeSample,
      accumulatedOffset: nextOffset,
      dailySteps: nextOffset + safeSample,
    };
  }

  const deltaSinceBaseline = Math.max(0, safeSample - prev.baselineCounter);
  return {
    dateKey: todayKey,
    baselineCounter: prev.baselineCounter,
    lastCounter: safeSample,
    accumulatedOffset: prev.accumulatedOffset,
    dailySteps: prev.accumulatedOffset + deltaSinceBaseline,
  };
}

/**
 * Prevents double-counting when combining Health Connect and hardware sensor steps.
 */
export function combineDailySteps(params: {
  healthConnectAuthorized: boolean;
  healthConnectSteps?: number | null;
  sensorSteps?: number | null;
}): { steps: number; source: 'health_connect' | 'device_sensor' | 'unavailable' } {
  const hc =
    typeof params.healthConnectSteps === 'number' &&
    Number.isFinite(params.healthConnectSteps) &&
    params.healthConnectSteps >= 0
      ? Math.round(params.healthConnectSteps)
      : null;
  const sensor =
    typeof params.sensorSteps === 'number' &&
    Number.isFinite(params.sensorSteps) &&
    params.sensorSteps >= 0
      ? Math.round(params.sensorSteps)
      : null;

  if (params.healthConnectAuthorized && hc !== null && hc > 0) {
    return { steps: hc, source: 'health_connect' };
  }
  if (sensor !== null) {
    return { steps: sensor, source: 'device_sensor' };
  }
  if (params.healthConnectAuthorized && hc !== null) {
    return { steps: hc, source: 'health_connect' };
  }
  return { steps: 0, source: 'unavailable' };
}

export function estimateDistanceMetersFromSteps(
  steps: number,
  heightCm: number = 170
): number {
  if (!Number.isFinite(steps) || steps <= 0) return 0;
  const clampedHeight = Math.max(120, Math.min(220, heightCm || 170));
  const strideMeters = (clampedHeight * 0.415) / 100;
  return Math.round(steps * strideMeters);
}

export function estimateActiveCaloriesFromSteps(
  steps: number,
  weightKg: number = 70,
  heightCm: number = 170
): number {
  if (!Number.isFinite(steps) || steps <= 0) return 0;
  const clampedWeight = Math.max(30, Math.min(200, weightKg || 70));
  const distanceKm = estimateDistanceMetersFromSteps(steps, heightCm) / 1000;
  // Standard net walking energy expenditure (~0.72 kcal per kg per km)
  return Math.round(distanceKm * clampedWeight * 0.72);
}

export function formatSleepDuration(minutes: number): string {
  if (!Number.isFinite(minutes) || minutes <= 0) return '0m';
  const h = Math.floor(minutes / 60);
  const m = Math.round(minutes % 60);
  if (h <= 0) return `${m}m`;
  return `${h}h ${m}m`;
}
