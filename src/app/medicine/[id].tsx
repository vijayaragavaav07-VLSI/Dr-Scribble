import { Ionicons } from '@expo/vector-icons';
import { useLocalSearchParams, useRouter } from 'expo-router';
import * as Speech from 'expo-speech';
import React, { useEffect, useState } from 'react';
import { Pressable, ScrollView, Share, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { getMedicineById } from '@/ai/medicine-database';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { DisclaimerBanner } from '@/components/ui/DisclaimerBanner';
import { EmptyState } from '@/components/ui/EmptyState';
import { useAppState } from '@/hooks/use-app-state';
import { useAppTheme } from '@/hooks/use-app-theme';
import type { SupportedLanguage } from '@/types';
import { Radii, Spacing, Typography } from '@/theme';

export default function MedicineDetailsScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { colors } = useAppTheme();
  const {
    settings,
    strings,
    favoriteMedicineIds,
    toggleFavoriteMedicine,
  } = useAppState();
  const router = useRouter();

  const medicine = id ? getMedicineById(id) : undefined;
  const [explainLang, setExplainLang] = useState<SupportedLanguage>(settings.language);
  const [showMore, setShowMore] = useState(false);
  const [isSpeaking, setIsSpeaking] = useState(false);

  const isFavorite = medicine ? favoriteMedicineIds.includes(medicine.id) : false;

  useEffect(() => {
    return () => {
      void Speech.stop();
    };
  }, []);

  if (!medicine) {
    return (
      <SafeAreaView style={[styles.container, { backgroundColor: colors.background }]}>
        <View style={styles.topBar}>
          <Pressable onPress={() => router.back()} style={styles.iconBtn}>
            <Ionicons name="arrow-back" size={24} color={colors.text} />
          </Pressable>
          <Text style={[Typography.h3, { color: colors.text }]}>
            {strings.medicine.detailsTitle}
          </Text>
          <View style={{ width: 40 }} />
        </View>
        <View style={{ padding: Spacing.base }}>
          <EmptyState
            icon="alert-circle-outline"
            title="Medicine not found"
            description="Unable to identify confidently. Please verify manually with a doctor or pharmacist."
            actionLabel={strings.common.back}
            onAction={() => router.back()}
          />
        </View>
      </SafeAreaView>
    );
  }

  const handleToggleSpeak = () => {
    if (isSpeaking) {
      void Speech.stop();
      setIsSpeaking(false);
      return;
    }

    const speechText =
      explainLang === 'ta' && medicine.tamilExplanation
        ? `${medicine.name}. ${medicine.tamilExplanation}`
        : `${medicine.name}. ${medicine.purpose}. ${medicine.generalUsage}. ${medicine.whenToSeekAdvice}`;

    setIsSpeaking(true);
    Speech.speak(speechText, {
      language: explainLang === 'ta' ? 'ta-IN' : 'en-US',
      rate: settings.ttsRate,
      onDone: () => setIsSpeaking(false),
      onStopped: () => setIsSpeaking(false),
      onError: () => setIsSpeaking(false),
    });
  };

  const handleShare = async () => {
    await Share.share({
      title: medicine.name,
      message: `${medicine.name} (${medicine.genericName ?? ''})\n\nPurpose: ${
        medicine.purpose
      }\n\nGeneral Usage: ${medicine.generalUsage}\n\nEducational info from MediScan AI. Always verify with a doctor or pharmacist.`,
    });
  };

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: colors.background }]}>
      <View style={styles.topBar}>
        <Pressable onPress={() => router.back()} style={styles.iconBtn}>
          <Ionicons name="arrow-back" size={24} color={colors.text} />
        </Pressable>
        <Text style={[Typography.h3, { color: colors.text }]}>
          {strings.medicine.detailsTitle}
        </Text>
        <Pressable onPress={handleShare} style={styles.iconBtn}>
          <Ionicons name="share-outline" size={22} color={colors.primary} />
        </Pressable>
      </View>

      <ScrollView contentContainerStyle={styles.scrollContent}>
        {/* Header Card */}
        <Card elevated style={{ gap: Spacing.sm }}>
          <View style={styles.headerRow}>
            <View style={{ flex: 1 }}>
              <Text style={[Typography.display, { color: colors.text }]}>
                {medicine.name}
              </Text>
              {medicine.genericName && (
                <Text style={[Typography.caption, { color: colors.textSecondary }]}>
                  {strings.medicine.genericName}: {medicine.genericName}
                </Text>
              )}
            </View>
            <Pressable
              onPress={() => toggleFavoriteMedicine(medicine.id)}
              style={[styles.favBtn, { backgroundColor: colors.primarySoft }]}>
              <Ionicons
                name={isFavorite ? 'heart' : 'heart-outline'}
                size={22}
                color={isFavorite ? colors.error : colors.primary}
              />
            </Pressable>
          </View>

          {medicine.brandNames.length > 0 && (
            <View style={styles.brandsRow}>
              {medicine.brandNames.map((b) => (
                <Badge key={b} label={b} tone="neutral" />
              ))}
            </View>
          )}

          {/* Language Switch + Read Aloud */}
          <View style={styles.controlsRow}>
            <View
              style={[
                styles.langToggle,
                { backgroundColor: colors.surfaceSecondary },
              ]}>
              {(
                [
                  { code: 'en', label: 'English' },
                  { code: 'ta', label: 'தமிழ்' },
                ] as const
              ).map((l) => {
                const active = explainLang === l.code;
                return (
                  <Pressable
                    key={l.code}
                    onPress={() => {
                      if (isSpeaking) {
                        void Speech.stop();
                        setIsSpeaking(false);
                      }
                      setExplainLang(l.code);
                    }}
                    style={[
                      styles.langBtn,
                      active && { backgroundColor: colors.surface },
                    ]}>
                    <Text
                      style={[
                        Typography.small,
                        { color: active ? colors.primaryDark : colors.textSecondary },
                      ]}>
                      {l.label}
                    </Text>
                  </Pressable>
                );
              })}
            </View>

            <Button
              title={
                isSpeaking ? strings.medicine.stopReading : strings.medicine.readAloud
              }
              variant={isSpeaking ? 'danger' : 'secondary'}
              onPress={handleToggleSpeak}
              icon={
                <Ionicons
                  name={isSpeaking ? 'stop-circle-outline' : 'volume-high-outline'}
                  size={18}
                  color={isSpeaking ? '#FFFFFF' : colors.primaryDark}
                />
              }
              style={{ minHeight: 38, paddingVertical: 6 }}
            />
          </View>
        </Card>

        {medicine.confidence === 'low' && (
          <DisclaimerBanner
            tone="warning"
            text={strings.medicine.lowConfidenceBanner}
          />
        )}

        <DisclaimerBanner text={strings.medicine.disclaimer} />

        {/* Tamil Explanation Card when Tamil selected */}
        {explainLang === 'ta' && medicine.tamilExplanation && (
          <Card style={{ gap: Spacing.xs }}>
            <Text style={[Typography.h3, { color: colors.primaryDark }]}>
              தமிழ் விளக்கம்
            </Text>
            <Text style={[Typography.body, { color: colors.text, lineHeight: 24 }]}>
              {medicine.tamilExplanation}
            </Text>
          </Card>
        )}

        {/* Purpose & Uses */}
        <Card style={{ gap: Spacing.sm }}>
          <Text style={[Typography.h3, { color: colors.text }]}>
            {strings.medicine.purpose}
          </Text>
          <Text style={[Typography.body, { color: colors.textSecondary }]}>
            {medicine.purpose}
          </Text>

          <Text style={[Typography.h3, { color: colors.text, marginTop: Spacing.xs }]}>
            {strings.medicine.commonUses}
          </Text>
          {medicine.commonUses.map((u) => (
            <View key={u} style={styles.bulletRow}>
              <Text style={{ color: colors.primary }}>•</Text>
              <Text style={[Typography.body, { color: colors.textSecondary, flex: 1 }]}>
                {u}
              </Text>
            </View>
          ))}
        </Card>

        {/* General Usage & Precautions */}
        <Card style={{ gap: Spacing.sm }}>
          <Text style={[Typography.h3, { color: colors.text }]}>
            {strings.medicine.generalUsage}
          </Text>
          <Text style={[Typography.body, { color: colors.textSecondary }]}>
            {medicine.generalUsage}
          </Text>

          <Text style={[Typography.h3, { color: colors.text, marginTop: Spacing.xs }]}>
            {strings.medicine.precautions}
          </Text>
          {medicine.precautions.map((p) => (
            <View key={p} style={styles.bulletRow}>
              <Text style={{ color: colors.warning }}>•</Text>
              <Text style={[Typography.body, { color: colors.textSecondary, flex: 1 }]}>
                {p}
              </Text>
            </View>
          ))}
        </Card>

        {/* More Details Expandable */}
        <Button
          title={
            showMore ? strings.medicine.lessDetails : strings.medicine.moreDetails
          }
          variant="outline"
          onPress={() => setShowMore((s) => !s)}
        />

        {showMore && (
          <Card style={{ gap: Spacing.sm }}>
            <Text style={[Typography.h3, { color: colors.text }]}>
              {strings.medicine.howItWorks}
            </Text>
            <Text style={[Typography.body, { color: colors.textSecondary }]}>
              {medicine.howItWorks}
            </Text>

            <Text style={[Typography.h3, { color: colors.text, marginTop: Spacing.xs }]}>
              {strings.medicine.commonSideEffects}
            </Text>
            {medicine.commonSideEffects.map((s) => (
              <Text key={s} style={[Typography.body, { color: colors.textSecondary }]}>
                • {s}
              </Text>
            ))}

            <Text style={[Typography.h3, { color: colors.error, marginTop: Spacing.xs }]}>
              {strings.medicine.seriousSideEffects}
            </Text>
            {medicine.seriousSideEffects.map((s) => (
              <Text key={s} style={[Typography.body, { color: colors.textSecondary }]}>
                • {s}
              </Text>
            ))}

            <Text style={[Typography.h3, { color: colors.text, marginTop: Spacing.xs }]}>
              {strings.medicine.interactions}
            </Text>
            {medicine.potentialInteractions.map((i) => (
              <Text key={i} style={[Typography.body, { color: colors.textSecondary }]}>
                • {i}
              </Text>
            ))}

            <Text style={[Typography.h3, { color: colors.text, marginTop: Spacing.xs }]}>
              {strings.medicine.seekAdvice}
            </Text>
            <Text style={[Typography.body, { color: colors.textSecondary }]}>
              {medicine.whenToSeekAdvice}
            </Text>
          </Card>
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
  headerRow: { flexDirection: 'row', alignItems: 'flex-start', gap: Spacing.sm },
  favBtn: {
    width: 44,
    height: 44,
    borderRadius: Radii.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  brandsRow: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.xs },
  controlsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.sm,
    marginTop: Spacing.xs,
  },
  langToggle: {
    flexDirection: 'row',
    borderRadius: Radii.md,
    padding: 3,
  },
  langBtn: {
    paddingHorizontal: Spacing.md,
    paddingVertical: 6,
    borderRadius: Radii.sm,
  },
  bulletRow: { flexDirection: 'row', gap: Spacing.xs },
});
