import AsyncStorage from '@react-native-async-storage/async-storage';

import {
  getLast7DateKeys,
  type DailySensorStepState,
} from '@/health/health-calculations';
import { safeJsonParse } from '@/storage/storage-helpers';

const KEYS = {
  PREFS: '@mediscan/health_prefs_v1',
  SENSOR_STATE: '@mediscan/health_sensor_state_v1',
  DAILY_HISTORY: '@mediscan/health_daily_history_v1',
} as const;

export interface HealthUserPreferences {
  dailyStepGoal: number;
  heightCm?: number;
  weightKg?: number;
}

export interface DailyStepRecord {
  date: string;
  steps: number;
  source: 'health_connect' | 'device_sensor';
}

export const DEFAULT_HEALTH_PREFS: HealthUserPreferences = {
  dailyStepGoal: 8000,
};

export const HealthStore = {
  async getPreferences(): Promise<HealthUserPreferences> {
    const raw = await AsyncStorage.getItem(KEYS.PREFS);
    const parsed = safeJsonParse<Partial<HealthUserPreferences>>(raw, {});
    return {
      ...DEFAULT_HEALTH_PREFS,
      ...parsed,
      dailyStepGoal:
        typeof parsed.dailyStepGoal === 'number' && parsed.dailyStepGoal >= 500
          ? Math.round(parsed.dailyStepGoal)
          : DEFAULT_HEALTH_PREFS.dailyStepGoal,
    };
  },

  async savePreferences(prefs: HealthUserPreferences): Promise<void> {
    await AsyncStorage.setItem(KEYS.PREFS, JSON.stringify(prefs));
  },

  async getSensorState(): Promise<DailySensorStepState | null> {
    const raw = await AsyncStorage.getItem(KEYS.SENSOR_STATE);
    return safeJsonParse<DailySensorStepState | null>(raw, null);
  },

  async saveSensorState(state: DailySensorStepState): Promise<void> {
    await AsyncStorage.setItem(KEYS.SENSOR_STATE, JSON.stringify(state));
  },

  async getDailyHistory(): Promise<Record<string, DailyStepRecord>> {
    const raw = await AsyncStorage.getItem(KEYS.DAILY_HISTORY);
    return safeJsonParse<Record<string, DailyStepRecord>>(raw, {});
  },

  async upsertDailySteps(record: DailyStepRecord): Promise<Record<string, DailyStepRecord>> {
    const history = await HealthStore.getDailyHistory();
    history[record.date] = record;

    // Keep last 30 days locally
    const sortedKeys = Object.keys(history).sort().slice(-30);
    const trimmed: Record<string, DailyStepRecord> = {};
    for (const k of sortedKeys) {
      trimmed[k] = history[k];
    }
    await AsyncStorage.setItem(KEYS.DAILY_HISTORY, JSON.stringify(trimmed));
    return trimmed;
  },

  buildWeeklySeries(
    localHistory: Record<string, DailyStepRecord>,
    hcWeekly?: { date: string; steps: number }[]
  ): { date: string; steps: number | null }[] {
    const hcMap = new Map<string, number>();
    for (const item of hcWeekly ?? []) {
      hcMap.set(item.date, item.steps);
    }
    return getLast7DateKeys().map((date) => {
      const hcVal = hcMap.get(date);
      const localVal = localHistory[date]?.steps;
      if (typeof hcVal === 'number' && hcVal > 0) {
        return { date, steps: hcVal };
      }
      if (typeof localVal === 'number') {
        return { date, steps: localVal };
      }
      return { date, steps: null };
    });
  },
};
