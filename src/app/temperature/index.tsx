import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import React, { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { DisclaimerBanner } from '@/components/ui/DisclaimerBanner';
import { useAppTheme } from '@/hooks/use-app-theme';
import {
  configureNativeThermalAlerts,
  getNativeThermalSnapshot,
  requestAndroidNotificationPermission,
  subscribeToNativeThermalChanges,
} from '@/sos/native-sos-bridge';
import { Radii, Spacing, Typography } from '@/theme';
import type { NativeThermalSnapshot, ThermalStatusKey } from '../../../modules/native-sos';

const THRESHOLDS: { id: 'moderate' | 'severe' | 'critical'; label: string }[] = [
  { id: 'moderate', label: 'Moderate+' },
  { id: 'severe', label: 'Severe+' },
  { id: 'critical', label: 'Critical+' },
];

function thermalBadgeTone(key: ThermalStatusKey) {
  switch (key) {
    case 'none':
      return 'success';
    case 'light':
      return 'primary';
    case 'moderate':
    case 'severe':
    case 'critical':
    case 'emergency':
    case 'shutdown':
      return 'warning';
    default:
      return 'neutral';
  }
}

function thermalGuidance(key: ThermalStatusKey): string {
  switch (key) {
    case 'none':
      return 'Device thermal status is normal. No thermal throttling reported by Android.';
    case 'light':
      return 'Device is slightly warm. Normal usage is fine; avoid heavy charging + gaming together.';
    case 'moderate':
      return 'Device is getting warm. Android may begin light performance throttling. Consider closing heavy apps.';
    case 'severe':
      return 'Elevated device heat detected. Android may throttle CPU/charging. Let your phone rest in a cool, shaded place.';
    case 'critical':
    case 'emergency':
    case 'shutdown':
      return 'High overheating risk reported by Android PowerManager. Stop charging if safe, close heavy apps, and allow the phone to cool down.';
    default:
      return 'Android PowerManager thermal status is unavailable on this OS version or device.';
  }
}

export default function TemperatureMonitorScreen() {
  const { colors } = useAppTheme();
  const router = useRouter();

  const [snapshot, setSnapshot] = useState<NativeThermalSnapshot | null>(null);
  const [loading, setLoading] = useState(true);
  const [updatingAlerts, setUpdatingAlerts] = useState(false);

  const refresh = useCallback(async () => {
    setLoading(true);
    try {
      const next = await getNativeThermalSnapshot();
      setSnapshot(next);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let mounted = true;
    void getNativeThermalSnapshot().then((next) => {
      if (mounted) {
        setSnapshot(next);
        setLoading(false);
      }
    });
    const unsub = subscribeToNativeThermalChanges((next) => {
      if (mounted) setSnapshot(next);
    });
    return () => {
      mounted = false;
      unsub();
    };
  }, []);

  const handleToggleAlerts = async (enabled: boolean) => {
    if (!snapshot) return;
    if (enabled) {
      const granted = await requestAndroidNotificationPermission();
      if (!granted) {
        Alert.alert(
          'Notification Permission Denied',
          'Notification permission is required to display elevated thermal warnings.'
        );
        return;
      }
    }
    setUpdatingAlerts(true);
    try {
      const next = await configureNativeThermalAlerts(
        enabled,
        snapshot.alertThreshold
      );
      setSnapshot(next);
    } finally {
      setUpdatingAlerts(false);
    }
  };

  const handleThresholdChange = async (
    threshold: 'moderate' | 'severe' | 'critical'
  ) => {
    if (!snapshot) return;
    setUpdatingAlerts(true);
    try {
      const next = await configureNativeThermalAlerts(
        snapshot.alertsEnabled,
        threshold
      );
      setSnapshot(next);
    } finally {
      setUpdatingAlerts(false);
    }
  };

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: colors.background }]}>
      <View style={styles.header}>
        <Pressable onPress={() => router.back()} style={styles.iconBtn}>
          <Ionicons name="arrow-back" size={22} color={colors.text} />
        </Pressable>
        <View style={{ flex: 1 }}>
          <Text style={[Typography.h2, { color: colors.text }]}>
            Device Thermal Monitor
          </Text>
          <Text style={[Typography.small, { color: colors.textSecondary }]}>
            Android PowerManager thermal status & internal sensor
          </Text>
        </View>
        <Pressable onPress={() => void refresh()} style={styles.iconBtn}>
          <Ionicons name="refresh" size={22} color={colors.primary} />
        </Pressable>
      </View>

      <ScrollView contentContainerStyle={styles.scrollContent}>
        <DisclaimerBanner
          tone="info"
          text="This monitors your phone's internal thermal status and battery sensor—it does NOT measure room/outdoor temperature, is not a fire detector, and never overrides Android's built-in overheating protection."
        />

        {loading && !snapshot ? (
          <Card style={styles.loadingCard}>
            <ActivityIndicator size="small" color={colors.primary} />
            <Text style={[Typography.caption, { color: colors.textSecondary }]}>
              Reading Android thermal status...
            </Text>
          </Card>
        ) : snapshot ? (
          <>
            {/* Thermal Status Card */}
            <Card style={{ gap: Spacing.sm }}>
              <View style={styles.rowBetween}>
                <View style={styles.titleRow}>
                  <Ionicons
                    name="thermometer-outline"
                    size={22}
                    color={colors.primary}
                  />
                  <Text style={[Typography.h3, { color: colors.text }]}>
                    Device Thermal Status
                  </Text>
                </View>
                <Badge
                  label={snapshot.statusLabel}
                  tone={thermalBadgeTone(snapshot.statusKey)}
                />
              </View>

              <Text style={[Typography.body, { color: colors.textSecondary }]}>
                {thermalGuidance(snapshot.statusKey)}
              </Text>

              <View
                style={[
                  styles.sensorBox,
                  {
                    backgroundColor: colors.background,
                    borderColor: colors.border,
                  },
                ]}>
                <Text style={[Typography.small, { color: colors.textSecondary }]}>
                  Internal Battery Sensor Temperature
                </Text>
                {snapshot.sensorAvailable &&
                snapshot.temperatureCelsius !== null ? (
                  <Text style={[Typography.h1, { color: colors.text }]}>
                    {snapshot.temperatureCelsius.toFixed(1)} °C
                  </Text>
                ) : (
                  <Text style={[Typography.bodyMedium, { color: colors.textMuted }]}>
                    Exact Celsius sensor unavailable on this device
                  </Text>
                )}
                <Text style={[Typography.small, { color: colors.textMuted }]}>
                  Last updated:{' '}
                  {new Date(snapshot.updatedAt).toLocaleTimeString()}
                </Text>
              </View>

              <Button
                title={loading ? 'Refreshing...' : 'Refresh Thermal Reading'}
                variant="outline"
                onPress={() => void refresh()}
                disabled={loading}
              />
            </Card>

            {/* Configurable Thermal Warning Notifications */}
            <Card style={{ gap: Spacing.sm }}>
              <View style={styles.rowBetween}>
                <View style={{ flex: 1 }}>
                  <Text style={[Typography.h3, { color: colors.text }]}>
                    Elevated Thermal Warnings
                  </Text>
                  <Text style={[Typography.small, { color: colors.textSecondary }]}>
                    Uses Android&apos;s event-driven PowerManager listener (zero polling) when active.
                  </Text>
                </View>
                <Switch
                  value={snapshot.alertsEnabled}
                  onValueChange={(v) => void handleToggleAlerts(v)}
                  disabled={updatingAlerts || !snapshot.thermalApiSupported}
                  trackColor={{ true: colors.primary }}
                />
              </View>

              <View style={{ gap: 6 }}>
                <Text style={[Typography.small, { color: colors.textSecondary }]}>
                  Alert Threshold
                </Text>
                <View style={styles.chipRow}>
                  {THRESHOLDS.map((t) => {
                    const active = snapshot.alertThreshold === t.id;
                    return (
                      <Pressable
                        key={t.id}
                        onPress={() => void handleThresholdChange(t.id)}
                        disabled={updatingAlerts || !snapshot.thermalApiSupported}
                        style={[
                          styles.chip,
                          {
                            backgroundColor: active
                              ? colors.primarySoft
                              : colors.background,
                            borderColor: active ? colors.primary : colors.border,
                          },
                        ]}>
                        <Text
                          style={[
                            Typography.small,
                            {
                              color: active ? colors.primaryDark : colors.text,
                              fontWeight: active ? '700' : '500',
                            },
                          ]}>
                          {t.label}
                        </Text>
                      </Pressable>
                    );
                  })}
                </View>
              </View>

              {!snapshot.thermalApiSupported && (
                <Text style={[Typography.small, { color: colors.warning }]}>
                  PowerManager thermal status requires Android 10 (API 29) or higher in an installed Android APK.
                </Text>
              )}
            </Card>
          </>
        ) : null}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
    paddingHorizontal: Spacing.base,
    paddingVertical: Spacing.sm,
  },
  iconBtn: { padding: 6 },
  scrollContent: {
    padding: Spacing.base,
    gap: Spacing.md,
    paddingBottom: Spacing.xxl,
  },
  loadingCard: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: Spacing.sm,
    padding: Spacing.lg,
  },
  rowBetween: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.sm,
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.xs,
  },
  sensorBox: {
    borderWidth: 1,
    borderRadius: Radii.md,
    padding: Spacing.md,
    gap: 4,
  },
  chipRow: {
    flexDirection: 'row',
    gap: 8,
  },
  chip: {
    borderWidth: 1,
    borderRadius: Radii.pill,
    paddingHorizontal: 12,
    paddingVertical: 6,
  },
});
