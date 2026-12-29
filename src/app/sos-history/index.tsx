import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import React from 'react';
import {
  Alert,
  Pressable,
  ScrollView,
  Share,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { SOS_CATEGORIES } from '@/sos/sos-constants';
import { useSOSState } from '@/sos/use-sos-state';
import { Radii, SOSColors, Spacing, Typography } from '@/theme';

export default function SOSHistoryScreen() {
  const router = useRouter();
  const { sosHistory, deleteSosEvent, clearSosHistory } = useSOSState();

  const handleShareEvent = async (summary: string) => {
    try {
      await Share.share({
        title: 'MediScan AI SOS Event Summary',
        message: summary,
      });
    } catch (err) {
      Alert.alert(
        'Export Error',
        err instanceof Error ? err.message : 'Unable to share event summary.'
      );
    }
  };

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: SOSColors.background }]}>
      <View style={styles.topBar}>
        <Pressable onPress={() => router.back()} style={styles.iconBtn}>
          <Ionicons name="arrow-back" size={22} color={SOSColors.text} />
        </Pressable>
        <Text style={[Typography.h3, { color: SOSColors.text }]}>SOS History</Text>
        {sosHistory.length > 0 ? (
          <Pressable
            onPress={() =>
              Alert.alert('Clear History', 'Delete all recorded SOS events?', [
                { text: 'Cancel', style: 'cancel' },
                {
                  text: 'Clear',
                  style: 'destructive',
                  onPress: () => void clearSosHistory(),
                },
              ])
            }
            style={styles.iconBtn}>
            <Ionicons name="trash-outline" size={20} color={SOSColors.sosRedBright} />
          </Pressable>
        ) : (
          <View style={{ width: 40 }} />
        )}
      </View>

      <ScrollView contentContainerStyle={styles.scrollContent}>
        {sosHistory.length === 0 ? (
          <View style={[styles.emptyBox, { backgroundColor: SOSColors.surface }]}>
            <Ionicons name="time-outline" size={36} color={SOSColors.textSecondary} />
            <Text style={[Typography.h3, { color: SOSColors.text }]}>
              No SOS events recorded
            </Text>
            <Text
              style={[
                Typography.caption,
                { color: SOSColors.textSecondary, textAlign: 'center' },
              ]}>
              Triggered or test SOS events will appear here with category, timestamp,
              location, and recording status.
            </Text>
          </View>
        ) : (
          sosHistory.map((ev) => {
            const meta =
              SOS_CATEGORIES.find((c) => c.id === ev.category) ??
              SOS_CATEGORIES[SOS_CATEGORIES.length - 1];
            const summaryText =
              ev.customMessage ??
              `Event ${ev.id} | ${meta.name} | ${ev.timestamp} | Trigger: ${ev.triggerSource}`;
            return (
              <View
                key={ev.id}
                style={[styles.eventCard, { backgroundColor: SOSColors.surface }]}>
                <View style={styles.eventHeader}>
                  <View style={[styles.catBadge, { backgroundColor: meta.color }]}>
                    <Ionicons name={meta.icon} size={14} color="#FFFFFF" />
                    <Text style={styles.catBadgeText}>{meta.name}</Text>
                  </View>
                  <Text style={[Typography.small, { color: SOSColors.warningAmber }]}>
                    {ev.isTest ? 'TEST • ' : ''}
                    {ev.deliveryStatus.toUpperCase()}
                  </Text>
                </View>

                <Text style={[Typography.captionMedium, { color: SOSColors.text }]}>
                  ID: {ev.id}
                </Text>
                <Text style={[Typography.small, { color: SOSColors.textSecondary }]}>
                  Time: {ev.timestamp.replace('T', ' ').slice(0, 19)}
                </Text>
                <Text style={[Typography.small, { color: SOSColors.textSecondary }]}>
                  Trigger: {ev.triggerSource} • Audio: {ev.recordingStatus} • Video:{' '}
                  {ev.videoRecordingStatus ?? 'restricted'}
                </Text>
                <Text style={[Typography.small, { color: SOSColors.textSecondary }]}>
                  Location:{' '}
                  {ev.latitude !== undefined && ev.longitude !== undefined
                    ? `${ev.latitude.toFixed(5)}, ${ev.longitude.toFixed(5)}`
                    : ev.locationUnavailableReason ?? 'Unavailable'}
                </Text>

                {ev.contactDeliveries && ev.contactDeliveries.length > 0 && (
                  <View style={{ gap: 4, paddingTop: 4 }}>
                    {ev.contactDeliveries.map((cd, idx) => (
                      <Text
                        key={`${ev.id}-${idx}`}
                        style={[Typography.small, { color: SOSColors.textSecondary }]}>
                        • {cd.contactName} ({cd.phoneNumber}): {cd.status.toUpperCase()}
                        {cd.detail ? ` — ${cd.detail}` : ''}
                      </Text>
                    ))}
                  </View>
                )}

                <View style={styles.actionsRow}>
                  <Pressable
                    onPress={() => handleShareEvent(summaryText)}
                    style={[
                      styles.actionBtn,
                      { backgroundColor: SOSColors.surfaceElevated },
                    ]}>
                    <Ionicons name="share-outline" size={16} color={SOSColors.text} />
                    <Text style={[Typography.small, { color: SOSColors.text }]}>
                      Export
                    </Text>
                  </Pressable>
                  <Pressable
                    onPress={() => void deleteSosEvent(ev.id)}
                    style={[
                      styles.actionBtn,
                      { backgroundColor: SOSColors.sosRedDark },
                    ]}>
                    <Ionicons name="trash-outline" size={16} color="#FFFFFF" />
                    <Text style={[Typography.small, { color: '#FFFFFF' }]}>Delete</Text>
                  </Pressable>
                </View>
              </View>
            );
          })
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: Spacing.sm,
    paddingVertical: Spacing.sm,
  },
  iconBtn: { width: 40, height: 40, alignItems: 'center', justifyContent: 'center' },
  scrollContent: { padding: Spacing.base, gap: Spacing.md, paddingBottom: Spacing.xxxl },
  emptyBox: {
    padding: Spacing.xl,
    borderRadius: Radii.lg,
    alignItems: 'center',
    gap: Spacing.sm,
  },
  eventCard: {
    padding: Spacing.base,
    borderRadius: Radii.lg,
    gap: 6,
  },
  eventHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 4,
  },
  catBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: Spacing.sm,
    paddingVertical: 4,
    borderRadius: Radii.pill,
  },
  catBadgeText: { color: '#FFFFFF', fontSize: 12, fontWeight: '700' },
  actionsRow: { flexDirection: 'row', gap: Spacing.sm, marginTop: Spacing.xs },
  actionBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 8,
    borderRadius: Radii.md,
  },
});
