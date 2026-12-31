import assert from 'node:assert/strict';
import test from 'node:test';

import {
  combineDailySteps,
  computeDailySensorSteps,
  estimateActiveCaloriesFromSteps,
  estimateDistanceMetersFromSteps,
  formatSleepDuration,
  getLast7DateKeys,
  getLocalDateKey,
} from './health-calculations.ts';

test('computeDailySensorSteps resets cleanly on a new day and tracks deltas', () => {
  const day1Start = computeDailySensorSteps(null, 5000, '2026-12-30');
  assert.equal(day1Start.dailySteps, 0);

  const day1Later = computeDailySensorSteps(day1Start, 6250, '2026-12-30');
  assert.equal(day1Later.dailySteps, 1250);

  // Reboot resets hardware counter to 300 on the same day
  const day1Reboot = computeDailySensorSteps(day1Later, 300, '2026-12-30');
  assert.equal(day1Reboot.dailySteps, 1550);

  // Midnight boundary resets daily steps to 0
  const day2Start = computeDailySensorSteps(day1Reboot, 400, '2026-12-31');
  assert.equal(day2Start.dailySteps, 0);
});

test('combineDailySteps prevents duplicate counting across Health Connect and sensor', () => {
  const hcPreferred = combineDailySteps({
    healthConnectAuthorized: true,
    healthConnectSteps: 4200,
    sensorSteps: 3900,
  });
  assert.equal(hcPreferred.steps, 4200);
  assert.equal(hcPreferred.source, 'health_connect');

  const sensorFallback = combineDailySteps({
    healthConnectAuthorized: false,
    healthConnectSteps: null,
    sensorSteps: 3100,
  });
  assert.equal(sensorFallback.steps, 3100);
  assert.equal(sensorFallback.source, 'device_sensor');

  const noneAvailable = combineDailySteps({
    healthConnectAuthorized: false,
    healthConnectSteps: null,
    sensorSteps: null,
  });
  assert.equal(noneAvailable.steps, 0);
  assert.equal(noneAvailable.source, 'unavailable');
});

test('distance, calories, sleep, and date helpers return accurate values', () => {
  assert.equal(estimateDistanceMetersFromSteps(1000, 170), 706);
  assert.equal(estimateActiveCaloriesFromSteps(1000, 70, 170), 36);
  assert.equal(formatSleepDuration(435), '7h 15m');
  assert.equal(formatSleepDuration(45), '45m');
  assert.equal(getLast7DateKeys(new Date(2026, 11, 31)).length, 7);
  assert.equal(getLocalDateKey(new Date(2026, 11, 31)), '2026-12-31');
});
