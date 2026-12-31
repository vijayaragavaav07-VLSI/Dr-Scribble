import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect, useRouter } from 'expo-router';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  AppState,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { ScreenHeader } from '@/components/ui/ScreenHeader';
import { SectionHeader } from '@/components/ui/SectionHeader';
import { StatusPill } from '@/components/ui/StatusPill';
import {
  applyLiveStepCounterSample,
  loadHealthDashboardSnapshot,
  openNativeHealthConnectPermissions,
  requestAndroidActivityRecognitionPermission,
  startNativeStepCounter,
  startPersistentStepTracking,
  stopPersistentStepTracking,
  subscribeToNativeStepCounter,
  type HealthDashboardSnapshot,
} from '@/health/health-bridge';
import { formatSleepDuration } from '@/health/health-calculations';
import {
  DEFAULT_HEALTH_PREFS,
  HealthStore,
  type HealthUserPreferences,
} from '@/health/health-store';
import { useAppState } from '@/hooks/use-app-state';
import { useAppTheme } from '@/hooks/use-app-theme';
import { requestAndroidNotificationPermission } from '@/sos/native-sos-bridge';
import { Radii, Spacing, Typography } from '@/theme';

function formatDayShort(isoDate: string): string {
  const parts = isoDate.split('-').map(Number);
  if (parts.length !== 3) return isoDate.slice(-2);
  const dt = new Date(parts[0], parts[1] - 1, parts[2]);
  return dt.toLocaleDateString(undefined, { weekday: 'short' }).slice(0, 3);
}

function formatDistanceLabel(meters: number): string {
  if (meters <= 0) return '0 m';
  if (meters < 1000) return `${meters} m`;
  return `${(meters / 1000).toFixed(2)} km`;
}

export default function HealthFitnessScreen() {
  const { colors } = useAppTheme();
  const { strings } = useAppState();
  const router = useRouter();

  const [prefs, setPrefs] = useState<HealthUserPreferences>(DEFAULT_HEALTH_PREFS);
  const prefsRef = useRef<HealthUserPreferences>(DEFAULT_HEALTH_PREFS);
  useEffect(() => {
    prefsRef.current = prefs;
  }, [prefs]);
  const [snapshot, setSnapshot] = useState<HealthDashboardSnapshot | null>(null);
  const [loading, setLoading] = useState(true);
  const [permissionDeniedNotice, setPermissionDeniedNotice] = useState(false);

  const [goalModalOpen, setGoalModalOpen] = useState(false);
  const [goalDraft, setGoalDraft] = useState('8000');
  const [heightDraft, setHeightDraft] = useState('');
  const [weightDraft, setWeightDraft] = useState('');

  const refreshHealth = useCallback(async () => {
    setLoading(true);
    try {
      const loadedPrefs = await HealthStore.getPreferences();
      setPrefs(loadedPrefs);
      const data = await loadHealthDashboardSnapshot(loadedPrefs);
      setSnapshot(data);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    const init = async () => {
      const loadedPrefs = await HealthStore.getPreferences();
      if (!active) return;
      setPrefs(loadedPrefs);

      let data = await loadHealthDashboardSnapshot(loadedPrefs);
      if (!active) return;

      if (
        data.capabilities.hasStepCounterSensor &&
        !data.capabilities.activityRecognitionGranted
      ) {
        const granted = await requestAndroidActivityRecognitionPermission();
        if (!active) return;
        setPermissionDeniedNotice(!granted);
        if (granted) {
          data = await loadHealthDashboardSnapshot(loadedPrefs);
          if (!active) return;
        }
      } else {
        setPermissionDeniedNotice(false);
      }

      setSnapshot(data);
      setLoading(false);

      if (
        data.capabilities.hasStepCounterSensor &&
        data.capabilities.activityRecognitionGranted
      ) {
        await startNativeStepCounter();
        const notifOk = await requestAndroidNotificationPermission();
        if (notifOk) {
          await startPersistentStepTracking();
          const refreshed = await loadHealthDashboardSnapshot(loadedPrefs);
          if (active) setSnapshot(refreshed);
        }
      }
    };

    const raf = requestAnimationFrame(() => {
      void init();
    });

    const unsubSteps = subscribeToNativeStepCounter((payload) => {
      if (!active) return;
      setSnapshot((prev) => {
        if (!prev) return prev;
        void applyLiveStepCounterSample(
          prev,
          prefsRef.current,
          payload.rawSteps,
          payload.timestamp
        ).then((updated) => {
          if (active) setSnapshot(updated);
        });
        return prev;
      });
    });

    const appSub = AppState.addEventListener('change', (nextState) => {
      if (nextState === 'active' && active) {
        void refreshHealth();
      }
    });

    return () => {
      active = false;
      cancelAnimationFrame(raf);
      unsubSteps();
      appSub.remove();
    };
  }, [refreshHealth]);

  useFocusEffect(
    useCallback(() => {
      void refreshHealth();
    }, [refreshHealth])
  );

  const handleRequestStepPermission = async () => {
    const granted = await requestAndroidActivityRecognitionPermission();
    if (!granted) {
      Alert.alert(
        strings.health.dataSource,
        strings.health.sourceUnavailable
      );
      return;
    }
    await refreshHealth();
  };

  const handleOpenHealthConnect = async () => {
    const opened = await openNativeHealthConnectPermissions();
    if (!opened) {
      Alert.alert(
        strings.health.sourceHealthConnect,
        strings.health.connectHealthDevice
      );
    }
  };

  const openGoalEditor = () => {
    setGoalDraft(String(prefs.dailyStepGoal));
    setHeightDraft(prefs.heightCm ? String(prefs.heightCm) : '');
    setWeightDraft(prefs.weightKg ? String(prefs.weightKg) : '');
    setGoalModalOpen(true);
  };

  const handleSavePrefs = async () => {
    const parsedGoal = Math.round(Number(goalDraft));
    if (!Number.isFinite(parsedGoal) || parsedGoal < 500 || parsedGoal > 100000) {
      Alert.alert(strings.health.dailyGoal, 'Enter a goal between 500 and 100,000 steps.');
      return;
    }
    const parsedHeight = heightDraft.trim() ? Number(heightDraft) : undefined;
    const parsedWeight = weightDraft.trim() ? Number(weightDraft) : undefined;

    const nextPrefs: HealthUserPreferences = {
      dailyStepGoal: parsedGoal,
      heightCm:
        parsedHeight && Number.isFinite(parsedHeight) && parsedHeight >= 100 && parsedHeight <= 240
          ? Math.round(parsedHeight)
          : undefined,
      weightKg:
        parsedWeight && Number.isFinite(parsedWeight) && parsedWeight >= 25 && parsedWeight <= 250
          ? Math.round(parsedWeight)
          : undefined,
    };
    await HealthStore.savePreferences(nextPrefs);
    setPrefs(nextPrefs);
    setGoalModalOpen(false);
    await refreshHealth();
  };

  const todaySteps = snapshot?.todaySteps ?? 0;
  const goal = prefs.dailyStepGoal || 8000;
  const progressRatio = Math.min(1, todaySteps / goal);
  const progressPct = Math.round(progressRatio * 100);
  const remaining = Math.max(0, goal - todaySteps);

  const weekly = snapshot?.weeklySteps ?? [];
  const maxWeeklySteps = Math.max(
    goal,
    ...weekly.map((w) => w.steps ?? 0),
    1000
  );

  const sourceLabel =
    snapshot?.stepSource === 'health_connect'
      ? strings.health.sourceHealthConnect
      : snapshot?.stepSource === 'device_sensor'
        ? strings.health.sourceDeviceSensor
        : strings.health.sourceUnavailable;

  const sourceTone =
    snapshot?.stepSource === 'health_connect' ||
    snapshot?.stepSource === 'device_sensor'
      ? 'success'
      : 'warning';

  return (
    <SafeAreaView
      edges={['top', 'left', 'right', 'bottom']}
      style={[styles.container, { backgroundColor: colors.background }]}>
      <ScreenHeader
        title={strings.health.title}
        subtitle={strings.health.subtitle}
        onBack={() => router.back()}
        rightSlot={
          <Pressable
            onPress={() => void refreshHealth()}
            disabled={loading}
            style={[
              styles.refreshBtn,
              {
                backgroundColor: colors.surface,
                borderColor: colors.border,
              },
            ]}
            accessibilityLabel={strings.common.refresh}>
            {loading ? (
              <ActivityIndicator size="small" color={colors.primary} />
            ) : (
              <Ionicons name="refresh" size={18} color={colors.primary} />
            )}
          </Pressable>
        }
      />

      <ScrollView
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}>
        {/* Status & Edit Goal Row */}
        <View style={styles.topMetaRow}>
          <StatusPill label={sourceLabel} tone={sourceTone} />
          <Pressable
            onPress={openGoalEditor}
            style={[
              styles.editGoalBtn,
              {
                backgroundColor: colors.primarySoft,
                borderColor: colors.primary,
              },
            ]}>
            <Ionicons name="options-outline" size={14} color={colors.primaryDark} />
            <Text style={[Typography.small, { color: colors.primaryDark }]}>
              {strings.health.editGoal}
            </Text>
          </Pressable>
        </View>

        {permissionDeniedNotice && (
          <Card
            style={{
              borderColor: colors.warning,
              backgroundColor: colors.warningSoft,
              gap: Spacing.xs,
            }}>
            <Text style={[Typography.captionMedium, { color: colors.text }]}>
              {strings.health.sourceUnavailable}
            </Text>
            <Button
              title={strings.health.allowActivityPerm}
              onPress={() => void handleRequestStepPermission()}
              style={{ minHeight: 40 }}
            />
          </Card>
        )}

        {/* Circular Step Progress Hero Card */}
        <Card style={styles.heroCard}>
          <View style={styles.ringWrapper}>
            <View
              style={[
                styles.ringOuter,
                {
                  borderColor: colors.border,
                  backgroundColor: colors.background,
                },
              ]}>
              <View
                style={[
                  styles.ringProgressOverlay,
                  {
                    borderColor:
                      progressPct >= 100 ? colors.success : colors.primary,
                    borderTopColor:
                      progressPct > 0 ? colors.primary : 'transparent',
                    borderRightColor:
                      progressPct >= 25 ? colors.primary : 'transparent',
                    borderBottomColor:
                      progressPct >= 50 ? colors.primary : 'transparent',
                    borderLeftColor:
                      progressPct >= 75 ? colors.primary : 'transparent',
                  },
                ]}
              />
              <Ionicons name="footsteps" size={22} color={colors.primaryDark} />
              <Text style={[Typography.display, { color: colors.text, marginTop: 4 }]}>
                {todaySteps.toLocaleString()}
              </Text>
              <Text style={[Typography.small, { color: colors.textSecondary }]}>
                / {goal.toLocaleString()} {strings.health.stepsLabel}
              </Text>
            </View>
          </View>

          <View style={styles.heroStatsRow}>
            <View style={styles.heroStatItem}>
              <Text style={[Typography.small, { color: colors.textSecondary }]}>
                {strings.health.dailyGoal}
              </Text>
              <Text style={[Typography.h3, { color: colors.primaryDark }]}>
                {progressPct}%
              </Text>
            </View>
            <View style={[styles.statDivider, { backgroundColor: colors.border }]} />
            <View style={styles.heroStatItem}>
              <Text style={[Typography.small, { color: colors.textSecondary }]}>
                {remaining === 0
                  ? strings.health.goalReached
                  : strings.health.remainingSteps}
              </Text>
              <Text style={[Typography.h3, { color: colors.text }]}>
                {remaining === 0 ? '✓' : remaining.toLocaleString()}
              </Text>
            </View>
          </View>
        </Card>

        {/* Heart Rate Card */}
        <Card style={styles.metricWideCard}>
          <View style={styles.metricHeader}>
            <View
              style={[
                styles.metricIconBox,
                { backgroundColor: 'rgba(239, 68, 68, 0.14)' },
              ]}>
              <Ionicons name="heart" size={20} color="#EF4444" />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={[Typography.h3, { color: colors.text }]}>
                {strings.health.heartRate}
              </Text>
              <Text style={[Typography.small, { color: colors.textSecondary }]}>
                {snapshot?.heartRateBpm !== null && snapshot?.heartRateBpm !== undefined
                  ? `${
                      snapshot.heartRateIsLive || snapshot.heartRateIsRecent
                        ? strings.health.liveMeasurement
                        : strings.health.previousMeasurement
                    }${snapshot.heartRateSource ? ` • ${snapshot.heartRateSource}` : ''}${
                      snapshot.heartRateTimestamp
                        ? ` • ${snapshot.heartRateTimestamp.replace('T', ' ').slice(0, 16)}`
                        : ''
                    }`
                  : strings.health.connectHealthDevice}
              </Text>
            </View>
            <View style={{ alignItems: 'flex-end' }}>
              <Text style={[Typography.h2, { color: colors.text }]}>
                {snapshot?.heartRateBpm !== null && snapshot?.heartRateBpm !== undefined
                  ? `${snapshot.heartRateBpm}`
                  : '--'}
              </Text>
              <Text style={[Typography.small, { color: colors.textSecondary }]}>
                {strings.health.bpmUnit}
              </Text>
            </View>
          </View>
        </Card>

        {/* Distance & Active Calories */}
        <View style={styles.twoColRow}>
          <Card style={styles.halfCard}>
            <View style={styles.halfHeader}>
              <Ionicons name="navigate-outline" size={18} color={colors.primary} />
              <Text style={[Typography.captionMedium, { color: colors.textSecondary }]}>
                {strings.health.distance}
              </Text>
            </View>
            <Text style={[Typography.h2, { color: colors.text }]}>
              {formatDistanceLabel(snapshot?.distanceMeters ?? 0)}
            </Text>
            <Text style={[Typography.small, { color: colors.textMuted }]}>
              {snapshot?.distanceEstimated
                ? strings.health.estimatedLabel
                : strings.health.recordedLabel}
            </Text>
          </Card>

          <Card style={styles.halfCard}>
            <View style={styles.halfHeader}>
              <Ionicons name="flame-outline" size={18} color="#F59E0B" />
              <Text style={[Typography.captionMedium, { color: colors.textSecondary }]}>
                {strings.health.calories}
              </Text>
            </View>
            <Text style={[Typography.h2, { color: colors.text }]}>
              {snapshot?.caloriesKcal ?? 0} kcal
            </Text>
            <Text style={[Typography.small, { color: colors.textMuted }]}>
              {snapshot?.caloriesEstimated
                ? strings.health.estimatedLabel
                : strings.health.recordedLabel}
            </Text>
          </Card>
        </View>

        {/* Sleep Duration & Blood Oxygen SpO2 */}
        <View style={styles.twoColRow}>
          <Card style={styles.halfCard}>
            <View style={styles.halfHeader}>
              <Ionicons name="moon-outline" size={18} color="#38BDF8" />
              <Text style={[Typography.captionMedium, { color: colors.textSecondary }]}>
                {strings.health.sleepDuration}
              </Text>
            </View>
            <Text style={[Typography.h2, { color: colors.text }]}>
              {snapshot?.sleepMinutes
                ? formatSleepDuration(snapshot.sleepMinutes)
                : '--'}
            </Text>
            <Text style={[Typography.small, { color: colors.textMuted }]} numberOfLines={2}>
              {snapshot?.sleepMinutes
                ? `${snapshot.sleepSource ? `${snapshot.sleepSource} • ` : ''}${
                    snapshot.sleepDate ?? strings.health.recordedLabel
                  }`
                : snapshot?.capabilities.healthConnectAvailable && !snapshot.sleepAuthorized
                  ? strings.health.connectHealthDevice
                  : strings.health.unavailable}
            </Text>
          </Card>

          <Card style={styles.halfCard}>
            <View style={styles.halfHeader}>
              <Ionicons name="water-outline" size={18} color="#2DD4BF" />
              <Text style={[Typography.captionMedium, { color: colors.textSecondary }]}>
                {strings.health.bloodOxygen}
              </Text>
            </View>
            <Text style={[Typography.h2, { color: colors.text }]}>
              {snapshot?.spo2Percent !== null && snapshot?.spo2Percent !== undefined
                ? `${snapshot.spo2Percent}%`
                : '--'}
            </Text>
            <Text style={[Typography.small, { color: colors.textMuted }]} numberOfLines={2}>
              {snapshot?.spo2Percent !== null && snapshot?.spo2Percent !== undefined
                ? `${snapshot.spo2Source ? `${snapshot.spo2Source} • ` : ''}${
                    snapshot.spo2Timestamp
                      ? snapshot.spo2Timestamp.replace('T', ' ').slice(0, 16)
                      : strings.health.recordedLabel
                  }`
                : snapshot?.capabilities.healthConnectAvailable && !snapshot.spo2Authorized
                  ? strings.health.connectHealthDevice
                  : strings.health.unavailable}
            </Text>
          </Card>
        </View>

        {/* Weekly Activity Chart */}
        <Card style={{ gap: Spacing.md }}>
          <SectionHeader
            title={strings.health.weeklyActivity}
            subtitle={`${strings.health.dailyGoal}: ${goal.toLocaleString()}`}
          />
          <View style={styles.chartRow}>
            {weekly.map((day) => {
              const stepVal = day.steps;
              const barPct =
                stepVal === null
                  ? 0
                  : Math.max(6, Math.round((stepVal / maxWeeklySteps) * 100));
              const hitGoal = stepVal !== null && stepVal >= goal;
              return (
                <View key={day.date} style={styles.chartCol}>
                  <Text
                    style={[Typography.small, { color: colors.textSecondary, fontSize: 10 }]}>
                    {stepVal === null
                      ? '—'
                      : stepVal > 0
                        ? stepVal >= 1000
                          ? `${(stepVal / 1000).toFixed(1)}k`
                          : `${stepVal}`
                        : '0'}
                  </Text>
                  <View
                    style={[
                      styles.chartTrack,
                      { backgroundColor: colors.surfaceSecondary },
                    ]}>
                    {stepVal !== null && (
                      <View
                        style={[
                          styles.chartBar,
                          {
                            height: `${barPct}%`,
                            backgroundColor: hitGoal
                              ? colors.success
                              : stepVal > 0
                                ? colors.primary
                                : colors.border,
                          },
                        ]}
                      />
                    )}
                  </View>
                  <Text style={[Typography.small, { color: colors.textSecondary }]}>
                    {formatDayShort(day.date)}
                  </Text>
                </View>
              );
            })}
          </View>
        </Card>

        {/* Data Source & Permissions */}
        <Card style={{ gap: Spacing.sm }}>
          <Text style={[Typography.h3, { color: colors.text }]}>
            {strings.health.dataSource}
          </Text>
          <Text style={[Typography.caption, { color: colors.textSecondary }]}>
            {strings.health.privacyNote}
          </Text>
          <View style={styles.sourceBtnsRow}>
            {snapshot?.capabilities.hasStepCounterSensor &&
              !snapshot.capabilities.activityRecognitionGranted && (
                <Button
                  title={strings.health.allowActivityPerm}
                  onPress={() => void handleRequestStepPermission()}
                  style={{ flex: 1 }}
                />
              )}
            <Button
              title={strings.health.connectHealthConnect}
              variant="secondary"
              onPress={() => void handleOpenHealthConnect()}
              style={{ flex: 1 }}
            />
          </View>
          {snapshot?.capabilities.hasStepCounterSensor &&
            snapshot.capabilities.activityRecognitionGranted && (
              <Button
                title={
                  snapshot.persistentServiceRunning
                    ? 'Background Step Service: Active (Tap to Stop)'
                    : 'Start Background Step Service'
                }
                variant={snapshot.persistentServiceRunning ? 'outline' : 'primary'}
                onPress={async () => {
                  if (snapshot.persistentServiceRunning) {
                    await stopPersistentStepTracking();
                  } else {
                    const ok = await requestAndroidNotificationPermission();
                    if (ok) await startPersistentStepTracking();
                  }
                  await refreshHealth();
                }}
              />
            )}
        </Card>

        {__DEV__ && snapshot && (
          <Card style={{ gap: 4, borderColor: colors.info }}>
            <Text style={[Typography.captionMedium, { color: colors.info }]}>
              DEBUG DIAGNOSTICS (Dev Build Only)
            </Text>
            <Text style={[Typography.small, { color: colors.textSecondary }]}>
              Step sensor available: {snapshot.capabilities.hasStepCounterSensor ? 'Yes' : 'No'}
            </Text>
            <Text style={[Typography.small, { color: colors.textSecondary }]}>
              Permission granted: {snapshot.capabilities.activityRecognitionGranted ? 'Yes' : 'No'}
            </Text>
            <Text style={[Typography.small, { color: colors.textSecondary }]}>
              Raw cumulative sensor: {snapshot.rawCumulativeSteps ?? 'N/A'}
            </Text>
            <Text style={[Typography.small, { color: colors.textSecondary }]}>
              Daily baseline: {snapshot.dailyBaselineSteps ?? 'N/A'}
            </Text>
            <Text style={[Typography.small, { color: colors.textSecondary }]}>
              Calculated daily steps: {snapshot.todaySteps}
            </Text>
            <Text style={[Typography.small, { color: colors.textSecondary }]}>
              Health Connect available: {snapshot.capabilities.healthConnectAvailable ? 'Yes' : 'No'}
            </Text>
            <Text style={[Typography.small, { color: colors.textSecondary }]}>
              Health Connect records returned: {snapshot.healthConnectRecordsCount}
            </Text>
            <Text style={[Typography.small, { color: colors.textSecondary }]}>
              Selected data source: {snapshot.stepSource}
            </Text>
            <Text style={[Typography.small, { color: colors.textSecondary }]}>
              Last sensor event: {snapshot.lastSensorEventTimestamp ?? 'None'}
            </Text>
          </Card>
        )}
      </ScrollView>

      {/* Edit Goal & Optional Profile Modal */}
      <Modal visible={goalModalOpen} transparent animationType="fade">
        <View style={styles.modalBackdrop}>
          <Card style={{ gap: Spacing.md }}>
            <Text style={[Typography.h3, { color: colors.text }]}>
              {strings.health.editGoal}
            </Text>

            <View style={{ gap: 4 }}>
              <Text style={[Typography.small, { color: colors.textSecondary }]}>
                {strings.health.goalLabel}
              </Text>
              <TextInput
                value={goalDraft}
                onChangeText={setGoalDraft}
                keyboardType="number-pad"
                placeholder="8000"
                placeholderTextColor={colors.textMuted}
                style={[
                  styles.input,
                  {
                    backgroundColor: colors.surfaceSecondary,
                    borderColor: colors.border,
                    color: colors.text,
                  },
                ]}
              />
            </View>

            <View style={styles.twoColRow}>
              <View style={{ flex: 1, gap: 4 }}>
                <Text style={[Typography.small, { color: colors.textSecondary }]}>
                  {strings.health.heightLabel}
                </Text>
                <TextInput
                  value={heightDraft}
                  onChangeText={setHeightDraft}
                  keyboardType="number-pad"
                  placeholder="170"
                  placeholderTextColor={colors.textMuted}
                  style={[
                    styles.input,
                    {
                      backgroundColor: colors.surfaceSecondary,
                      borderColor: colors.border,
                      color: colors.text,
                    },
                  ]}
                />
              </View>
              <View style={{ flex: 1, gap: 4 }}>
                <Text style={[Typography.small, { color: colors.textSecondary }]}>
                  {strings.health.weightLabel}
                </Text>
                <TextInput
                  value={weightDraft}
                  onChangeText={setWeightDraft}
                  keyboardType="number-pad"
                  placeholder="70"
                  placeholderTextColor={colors.textMuted}
                  style={[
                    styles.input,
                    {
                      backgroundColor: colors.surfaceSecondary,
                      borderColor: colors.border,
                      color: colors.text,
                    },
                  ]}
                />
              </View>
            </View>

            <View style={styles.sourceBtnsRow}>
              <Button
                title={strings.common.cancel}
                variant="outline"
                onPress={() => setGoalModalOpen(false)}
                style={{ flex: 1 }}
              />
              <Button
                title={strings.common.save}
                onPress={() => void handleSavePrefs()}
                style={{ flex: 1 }}
              />
            </View>
          </Card>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  refreshBtn: {
    width: 40,
    height: 40,
    borderRadius: Radii.md,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  scrollContent: {
    padding: Spacing.base,
    gap: Spacing.md,
    paddingBottom: Spacing.xl,
  },
  topMetaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.sm,
    flexWrap: 'wrap',
  },
  editGoalBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: Radii.pill,
    borderWidth: 1,
  },
  heroCard: {
    alignItems: 'center',
    gap: Spacing.md,
    paddingVertical: Spacing.lg,
  },
  ringWrapper: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  ringOuter: {
    width: 164,
    height: 164,
    borderRadius: 82,
    borderWidth: 8,
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
  },
  ringProgressOverlay: {
    ...StyleSheet.absoluteFill,
    margin: -8,
    borderRadius: 82,
    borderWidth: 8,
  },
  heroStatsRow: {
    width: '100%',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-around',
    paddingTop: Spacing.xs,
  },
  heroStatItem: {
    alignItems: 'center',
    gap: 2,
  },
  statDivider: {
    width: 1,
    height: 28,
  },
  metricWideCard: {
    padding: Spacing.base,
  },
  metricHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.md,
  },
  metricIconBox: {
    width: 42,
    height: 42,
    borderRadius: Radii.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
  twoColRow: {
    flexDirection: 'row',
    gap: Spacing.md,
  },
  halfCard: {
    flex: 1,
    gap: 6,
  },
  halfHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  chartRow: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    justifyContent: 'space-between',
    height: 132,
    gap: 6,
  },
  chartCol: {
    flex: 1,
    alignItems: 'center',
    gap: 6,
    height: '100%',
    justifyContent: 'flex-end',
  },
  chartTrack: {
    width: 18,
    height: 82,
    borderRadius: Radii.sm,
    justifyContent: 'flex-end',
    overflow: 'hidden',
  },
  chartBar: {
    width: '100%',
    borderRadius: Radii.sm,
  },
  sourceBtnsRow: {
    flexDirection: 'row',
    gap: Spacing.sm,
    marginTop: 4,
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(2, 6, 23, 0.78)',
    justifyContent: 'center',
    padding: Spacing.lg,
  },
  input: {
    minHeight: 44,
    borderWidth: 1,
    borderRadius: Radii.md,
    paddingHorizontal: Spacing.md,
    fontSize: 14.5,
  },
});
