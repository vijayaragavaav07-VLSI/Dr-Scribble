import { Ionicons } from '@expo/vector-icons';
import { Image } from 'expo-image';
import { useIsFocused, useRouter, useSegments } from 'expo-router';
import React, { useEffect, useMemo, useRef } from 'react';
import {
  AppState,
  type GestureResponderEvent,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  Vibration,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { MEDICINE_DATABASE } from '@/ai/medicine-database';
import { Badge } from '@/components/ui/Badge';
import { Card } from '@/components/ui/Card';
import { EmptyState } from '@/components/ui/EmptyState';
import { FadeSlideIn } from '@/components/ui/Motion';
import { StatusPill } from '@/components/ui/StatusPill';
import {
  buildTodayFamilyReminders,
  summarizeDailyAdherence,
} from '@/family/family-dashboard';
import { useFamilyState } from '@/family/use-family-state';
import { useReminderState } from '@/family/use-reminder-state';
import { useAppState } from '@/hooks/use-app-state';
import { useAppTheme } from '@/hooks/use-app-theme';
import { DoubleTapDetector } from '@/sos/double-tap-detector';
import { useSOSState } from '@/sos/use-sos-state';
import { Radii, Spacing, Typography } from '@/theme';

export default function HomeScreen() {
  const { colors } = useAppTheme();
  const { user, strings, documents, favoriteMedicineIds, isAiChatOpen } =
    useAppState();
  const { sosSettings } = useSOSState();
  const { patients } = useFamilyState();
  const { reminders, adherenceLogs } = useReminderState();
  const router = useRouter();
  const isFocused = useIsFocused();
  const segments = useSegments();

  const segmentList = segments as string[];
  const isHomeRouteActive =
    segmentList[0] === '(tabs)' &&
    (!segmentList[1] || segmentList[1] === 'index');

  const doubleTapRef = useRef(
    new DoubleTapDetector({
      maxIntervalMs: 400,
      cooldownMs: 1200,
    })
  );
  const openingSosRef = useRef(false);

  useEffect(() => {
    if (!isFocused || !isHomeRouteActive || isAiChatOpen) {
      doubleTapRef.current.clearPending();
    }
    if (isFocused) {
      openingSosRef.current = false;
    }
  }, [isFocused, isHomeRouteActive, isAiChatOpen]);

  const canHandleHomeDoubleTap = () =>
    isFocused &&
    isHomeRouteActive &&
    !isAiChatOpen &&
    !openingSosRef.current &&
    AppState.currentState === 'active';

  const handleTouchStart = (e: GestureResponderEvent) => {
    if (!canHandleHomeDoubleTap()) return;
    doubleTapRef.current.onTouchStart({
      x: e.nativeEvent.pageX,
      y: e.nativeEvent.pageY,
      timestamp: Date.now(),
    });
  };

  const handleTouchEnd = (e: GestureResponderEvent) => {
    if (!canHandleHomeDoubleTap()) {
      doubleTapRef.current.clearPending();
      return;
    }
    const triggered = doubleTapRef.current.onTouchEnd({
      x: e.nativeEvent.pageX,
      y: e.nativeEvent.pageY,
      timestamp: Date.now(),
    });
    if (triggered) {
      openingSosRef.current = true;
      if (Platform.OS !== 'web') {
        try {
          Vibration.vibrate(25);
        } catch {
          // Ignore devices without vibrator support
        }
      }
      router.push('/hidden-sos');
      setTimeout(() => {
        openingSosRef.current = false;
      }, 1200);
    }
  };

  const handleTouchCancel = () => {
    doubleTapRef.current.onTouchCancel();
  };

  const runInteractiveAction = (action: () => void) => {
    doubleTapRef.current.clearPending();
    action();
  };

  const familyTodaySummary = useMemo(() => {
    const todayItems = buildTodayFamilyReminders(
      patients,
      reminders,
      adherenceLogs
    );
    return summarizeDailyAdherence(todayItems);
  }, [patients, reminders, adherenceLogs]);

  const recentScans = documents.slice(0, 5);
  const savedPrescriptions = documents.filter((d) => d.category === 'prescriptions');
  const featuredMedicines = MEDICINE_DATABASE.slice(0, 4);

  return (
    <SafeAreaView
      edges={['top', 'left', 'right']}
      onTouchStart={handleTouchStart}
      onTouchEnd={handleTouchEnd}
      onTouchCancel={handleTouchCancel}
      style={[styles.container, { backgroundColor: colors.background }]}>
      <ScrollView
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}>
        {/* Compact Brand & Greeting Header */}
        <View style={styles.headerRow}>
          <View style={{ flex: 1 }}>
            <View style={styles.brandBadge}>
              <View style={[styles.brandDot, { backgroundColor: colors.primary }]} />
              <Text
                style={[
                  Typography.small,
                  { color: colors.primaryDark, fontWeight: '700', letterSpacing: 1 },
                ]}>
                MAMORIRX AI
              </Text>
              {sosSettings.voiceSosEnabled && (
                <StatusPill label="Voice SOS" tone="success" />
              )}
            </View>
            <Text
              style={[Typography.h1, { color: colors.text, marginTop: 4 }]}
              numberOfLines={1}>
              {strings.home.welcome}, {user?.name ?? strings.home.guestName}
            </Text>
          </View>
          <View
            style={[
              styles.countPill,
              {
                backgroundColor: colors.surface,
                borderColor: colors.border,
              },
            ]}>
            <Text style={[Typography.h3, { color: colors.primaryDark }]}>
              {documents.length}
            </Text>
            <Text style={[Typography.small, { color: colors.textSecondary }]}>
              Docs
            </Text>
          </View>
        </View>

        {/* Primary Action Cards: Scan & Upload */}
        <FadeSlideIn delay={30} duration={220}>
          <View style={styles.primaryActions}>
            <Pressable
              onPress={() =>
                runInteractiveAction(() =>
                  router.push({ pathname: '/scanner', params: { mode: 'camera' } })
                )
              }
              style={({ pressed }) => [
                styles.scanCard,
                {
                  backgroundColor: colors.primary,
                  opacity: pressed ? 0.92 : 1,
                  transform: [{ scale: pressed ? 0.98 : 1 }],
                },
              ]}>
              <View style={styles.scanIconCircle}>
                <Ionicons name="camera" size={26} color={colors.primary} />
              </View>
              <Text style={[Typography.h3, { color: colors.textOnPrimary }]}>
                {strings.home.scanPrescription}
              </Text>
              <Text style={[Typography.caption, { color: 'rgba(4,16,29,0.78)' }]}>
                {strings.home.scanSubtitle}
              </Text>
            </Pressable>

            <Pressable
              onPress={() =>
                runInteractiveAction(() =>
                  router.push({ pathname: '/scanner', params: { mode: 'gallery' } })
                )
              }
              style={({ pressed }) => [
                styles.uploadCard,
                {
                  backgroundColor: colors.surface,
                  borderColor: colors.border,
                  opacity: pressed ? 0.9 : 1,
                  transform: [{ scale: pressed ? 0.98 : 1 }],
                },
              ]}>
              <View style={[styles.uploadIconCircle, { backgroundColor: colors.primarySoft }]}>
                <Ionicons name="images-outline" size={24} color={colors.primary} />
              </View>
              <Text style={[Typography.h3, { color: colors.text }]}>
                {strings.home.uploadPrescription}
              </Text>
              <Text style={[Typography.caption, { color: colors.textSecondary }]}>
                {strings.home.uploadSubtitle}
              </Text>
            </Pressable>
          </View>
        </FadeSlideIn>

        {/* Quick Actions */}
        <View style={styles.section}>
          <Text style={[Typography.h3, { color: colors.text }]}>
            {strings.home.quickActions}
          </Text>
          <View style={styles.quickGrid}>
            {(
              [
                {
                  label: strings.home.healthFitness,
                  icon: 'fitness-outline' as const,
                  route: '/health',
                },
                {
                  label: strings.home.familyHealth,
                  icon: 'people-outline' as const,
                  route: '/family',
                },
                {
                  label: strings.home.nearbyHospitals,
                  icon: 'medkit-outline' as const,
                  route: '/hospitals',
                },
                {
                  label: strings.tools.medSearchTitle,
                  icon: 'search-outline' as const,
                  route: '/(tabs)/tools',
                },
              ] as const
            ).map((item) => (
              <Pressable
                key={item.label}
                onPress={() =>
                  runInteractiveAction(() => router.push(item.route))
                }
                style={({ pressed }) => [
                  styles.quickItem,
                  {
                    backgroundColor: colors.surface,
                    borderColor: colors.border,
                    opacity: pressed ? 0.8 : 1,
                  },
                ]}>
                <Ionicons name={item.icon} size={22} color={colors.primary} />
                <Text
                  style={[Typography.small, { color: colors.text, textAlign: 'center' }]}
                  numberOfLines={2}>
                  {item.label}
                </Text>
              </Pressable>
            ))}
          </View>
        </View>

        {/* Compact Family Health Overview Card */}
        <Pressable onPress={() => runInteractiveAction(() => router.push('/family'))}>
          <Card style={{ flexDirection: 'row', alignItems: 'center', gap: Spacing.md }}>
            <View
              style={[
                styles.uploadIconCircle,
                { backgroundColor: colors.primarySoft },
              ]}>
              <Ionicons name="people" size={22} color={colors.primary} />
            </View>
            <View style={{ flex: 1, gap: 2 }}>
              <Text style={[Typography.h3, { color: colors.text }]}>
                Family Health ({patients.length}{' '}
                {patients.length === 1 ? 'Member' : 'Members'})
              </Text>
              <Text style={[Typography.caption, { color: colors.textSecondary }]}>
                {familyTodaySummary.total > 0
                  ? `Today: ${familyTodaySummary.taken}/${familyTodaySummary.total} reminders taken • ${familyTodaySummary.pending} pending`
                  : 'View patient timelines, prescriptions & reminders'}
              </Text>
            </View>
            <Ionicons
              name="chevron-forward"
              size={20}
              color={colors.textMuted}
            />
          </Card>
        </Pressable>

        {/* Recent Scans */}
        <View style={styles.section}>
          <View style={styles.sectionHeader}>
            <Text style={[Typography.h3, { color: colors.text }]}>
              {strings.home.recentScans}
            </Text>
            <Pressable
              onPress={() =>
                runInteractiveAction(() => router.push('/(tabs)/library'))
              }>
              <Text style={[Typography.captionMedium, { color: colors.primary }]}>
                {strings.home.viewAll}
              </Text>
            </Pressable>
          </View>

          {recentScans.length === 0 ? (
            <EmptyState
              icon="scan-outline"
              title={strings.home.noScansTitle}
              description={strings.home.noScansDesc}
              actionLabel={strings.home.scanPrescription}
              onAction={() =>
                runInteractiveAction(() => router.push('/scanner'))
              }
            />
          ) : (
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.horizontalList}>
              {recentScans.map((doc) => (
                <Pressable
                  key={doc.id}
                  onPress={() =>
                    runInteractiveAction(() => router.push('/(tabs)/library'))
                  }
                  style={{ width: 170 }}>
                  <Card style={styles.recentCard}>
                    {doc.pages[0]?.imageUri ? (
                      <Image
                        source={{ uri: doc.pages[0].imageUri }}
                        style={styles.thumb}
                        contentFit="cover"
                      />
                    ) : (
                      <View
                        style={[
                          styles.thumb,
                          {
                            backgroundColor: colors.surfaceSecondary,
                            alignItems: 'center',
                            justifyContent: 'center',
                          },
                        ]}>
                        <Ionicons
                          name="document-text-outline"
                          size={28}
                          color={colors.textMuted}
                        />
                      </View>
                    )}
                    <Text
                      style={[Typography.bodyMedium, { color: colors.text }]}
                      numberOfLines={1}>
                      {doc.title}
                    </Text>
                    <Text style={[Typography.small, { color: colors.textSecondary }]}>
                      {doc.pages.length} page(s) • {doc.medicines.length} med(s)
                    </Text>
                  </Card>
                </Pressable>
              ))}
            </ScrollView>
          )}
        </View>

        {/* Saved Prescriptions Summary */}
        <Card style={styles.summaryCard}>
          <View style={styles.summaryRow}>
            <View style={{ flex: 1 }}>
              <Text style={[Typography.h3, { color: colors.text }]}>
                {strings.home.savedPrescriptions}
              </Text>
              <Text style={[Typography.caption, { color: colors.textSecondary, marginTop: 2 }]}>
                {savedPrescriptions.length} prescription(s) • {favoriteMedicineIds.length}{' '}
                favorite medicine(s)
              </Text>
            </View>
            <Badge label={`${documents.length} total`} />
          </View>
        </Card>

        {/* Medicine Information Quick Reference */}
        <View style={styles.section}>
          <View style={styles.sectionHeader}>
            <Text style={[Typography.h3, { color: colors.text }]}>
              {strings.home.medicineInfo}
            </Text>
            <Pressable
              onPress={() =>
                runInteractiveAction(() => router.push('/(tabs)/tools'))
              }>
              <Text style={[Typography.captionMedium, { color: colors.primary }]}>
                {strings.home.viewAll}
              </Text>
            </Pressable>
          </View>
          <View style={styles.medList}>
            {featuredMedicines.map((med) => (
              <Pressable
                key={med.id}
                onPress={() =>
                  runInteractiveAction(() => router.push(`/medicine/${med.id}`))
                }>
                <Card style={styles.medRow}>
                  <View style={[styles.medIcon, { backgroundColor: colors.primarySoft }]}>
                    <Ionicons name="medkit-outline" size={20} color={colors.primary} />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={[Typography.bodyMedium, { color: colors.text }]}>
                      {med.name}
                    </Text>
                    <Text
                      style={[Typography.caption, { color: colors.textSecondary }]}
                      numberOfLines={1}>
                      {med.purpose}
                    </Text>
                  </View>
                  <Ionicons name="chevron-forward" size={18} color={colors.textMuted} />
                </Card>
              </Pressable>
            ))}
          </View>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  scrollContent: {
    padding: Spacing.base,
    gap: Spacing.md,
    paddingBottom: 78,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  brandBadge: { flexDirection: 'row', alignItems: 'center', gap: 6, flexWrap: 'wrap' },
  brandDot: { width: 7, height: 7, borderRadius: 3.5 },
  countPill: {
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.xs,
    borderRadius: Radii.md,
    borderWidth: 1,
    alignItems: 'center',
  },
  primaryActions: { flexDirection: 'row', gap: Spacing.md },
  scanCard: {
    flex: 1.15,
    borderRadius: Radii.lg,
    padding: Spacing.base,
    gap: Spacing.xs,
  },
  scanIconCircle: {
    width: 44,
    height: 44,
    borderRadius: Radii.pill,
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: Spacing.xs,
  },
  uploadCard: {
    flex: 1,
    borderRadius: Radii.lg,
    borderWidth: 1,
    padding: Spacing.base,
    gap: Spacing.xs,
  },
  uploadIconCircle: {
    width: 44,
    height: 44,
    borderRadius: Radii.pill,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: Spacing.xs,
  },
  section: { gap: Spacing.sm },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  quickGrid: { flexDirection: 'row', gap: Spacing.sm },
  quickItem: {
    flex: 1,
    borderRadius: Radii.md,
    borderWidth: 1,
    paddingVertical: Spacing.md,
    paddingHorizontal: Spacing.xs,
    alignItems: 'center',
    gap: 6,
  },
  horizontalList: { gap: Spacing.md },
  recentCard: { padding: Spacing.sm, gap: Spacing.xs },
  thumb: { width: '100%', height: 100, borderRadius: Radii.sm },
  summaryCard: { padding: Spacing.base },
  summaryRow: { flexDirection: 'row', alignItems: 'center', gap: Spacing.sm },
  medList: { gap: Spacing.sm },
  medRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.md,
    padding: Spacing.md,
  },
  medIcon: {
    width: 40,
    height: 40,
    borderRadius: Radii.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
