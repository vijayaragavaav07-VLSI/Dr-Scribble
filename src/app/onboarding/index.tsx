import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import React, { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Button } from '@/components/ui/Button';
import { useAppState } from '@/hooks/use-app-state';
import { useAppTheme } from '@/hooks/use-app-theme';
import type { ThemePreference } from '@/storage/local-store';
import { Radii, Spacing, Typography } from '@/theme';

const SLIDES: {
  icon: keyof typeof Ionicons.glyphMap;
  titleKey: 'slide1Title' | 'slide2Title' | 'slide3Title' | 'slide4Title';
  descKey: 'slide1Desc' | 'slide2Desc' | 'slide3Desc' | 'slide4Desc';
}[] = [
  { icon: 'scan-outline', titleKey: 'slide1Title', descKey: 'slide1Desc' },
  { icon: 'list-outline', titleKey: 'slide2Title', descKey: 'slide2Desc' },
  { icon: 'medkit-outline', titleKey: 'slide3Title', descKey: 'slide3Desc' },
  { icon: 'folder-open-outline', titleKey: 'slide4Title', descKey: 'slide4Desc' },
];

export default function OnboardingScreen() {
  const { colors } = useAppTheme();
  const { settings, strings, updateSettings, completeOnboarding } = useAppState();
  const router = useRouter();
  const [step, setStep] = useState(0);

  const isLastStep = step === SLIDES.length - 1;
  const current = SLIDES[step];

  const handleFinish = async (target: '/auth' | '/(tabs)') => {
    await completeOnboarding();
    router.replace(target);
  };

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: colors.background }]}>
      <View style={styles.topBar}>
        <View style={styles.brandRow}>
          <View style={[styles.brandIcon, { backgroundColor: colors.primarySoft }]}>
            <Ionicons name="medical" size={18} color={colors.primary} />
          </View>
          <Text style={[Typography.h3, { color: colors.text }]}>{strings.appName}</Text>
        </View>
        {!isLastStep && (
          <Pressable onPress={() => handleFinish('/(tabs)')}>
            <Text style={[Typography.bodyMedium, { color: colors.primary }]}>
              {strings.common.skip}
            </Text>
          </Pressable>
        )}
      </View>

      <ScrollView
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}>
        <View
          style={[
            styles.illustration,
            {
              backgroundColor: colors.primarySoft,
              borderColor: colors.primary,
            },
          ]}>
          <Ionicons name={current.icon} size={46} color={colors.primary} />
        </View>

        <Text style={[Typography.display, { color: colors.text, textAlign: 'center' }]}>
          {strings.onboarding[current.titleKey]}
        </Text>
        <Text
          style={[
            Typography.body,
            { color: colors.textSecondary, textAlign: 'center', marginTop: Spacing.sm },
          ]}>
          {strings.onboarding[current.descKey]}
        </Text>

        {/* Step dots */}
        <View style={styles.dotsRow}>
          {SLIDES.map((_, idx) => (
            <Pressable
              key={idx}
              onPress={() => setStep(idx)}
              style={[
                styles.dot,
                {
                  width: idx === step ? 24 : 8,
                  backgroundColor: idx === step ? colors.primary : colors.border,
                },
              ]}
            />
          ))}
        </View>

        {isLastStep && (
          <View style={styles.prefsBox}>
            <Text style={[Typography.captionMedium, { color: colors.textSecondary }]}>
              {strings.onboarding.chooseLanguage}
            </Text>
            <View style={styles.chipRow}>
              {(
                [
                  { code: 'en', label: 'English' },
                  { code: 'ta', label: 'தமிழ் (Tamil)' },
                  { code: 'te', label: 'తెలుగు (Telugu)' },
                ] as const
              ).map((lang) => {
                const active = settings.language === lang.code;
                return (
                  <Pressable
                    key={lang.code}
                    onPress={() => updateSettings({ language: lang.code })}
                    style={[
                      styles.choiceChip,
                      {
                        backgroundColor: active ? colors.primarySoft : colors.surface,
                        borderColor: active ? colors.primary : colors.border,
                      },
                    ]}>
                    <Text
                      style={[
                        Typography.bodyMedium,
                        { color: active ? colors.primaryDark : colors.text },
                      ]}>
                      {lang.label}
                    </Text>
                  </Pressable>
                );
              })}
            </View>

            <Text
              style={[
                Typography.captionMedium,
                { color: colors.textSecondary, marginTop: Spacing.md },
              ]}>
              {strings.onboarding.chooseTheme}
            </Text>
            <View style={styles.chipRow}>
              {(
                [
                  { mode: 'system', label: strings.settings.themeSystem },
                  { mode: 'light', label: strings.settings.themeLight },
                  { mode: 'dark', label: strings.settings.themeDark },
                ] as { mode: ThemePreference; label: string }[]
              ).map((item) => {
                const active = settings.themeMode === item.mode;
                return (
                  <Pressable
                    key={item.mode}
                    onPress={() => updateSettings({ themeMode: item.mode })}
                    style={[
                      styles.choiceChip,
                      {
                        backgroundColor: active ? colors.primarySoft : colors.surface,
                        borderColor: active ? colors.primary : colors.border,
                      },
                    ]}>
                    <Text
                      style={[
                        Typography.captionMedium,
                        { color: active ? colors.primaryDark : colors.text },
                      ]}>
                      {item.label}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          </View>
        )}
      </ScrollView>

      <View style={styles.footer}>
        {isLastStep ? (
          <>
            <Button
              title={strings.auth.signIn}
              onPress={() => handleFinish('/auth')}
            />
            <Button
              title={strings.onboarding.getStarted}
              variant="secondary"
              onPress={() => handleFinish('/(tabs)')}
            />
          </>
        ) : (
          <Button
            title={strings.common.continue}
            onPress={() => setStep((s) => Math.min(SLIDES.length - 1, s + 1))}
          />
        )}
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: Spacing.base,
    paddingVertical: Spacing.sm,
  },
  brandRow: { flexDirection: 'row', alignItems: 'center', gap: Spacing.sm },
  brandIcon: {
    width: 32,
    height: 32,
    borderRadius: Radii.sm,
    alignItems: 'center',
    justifyContent: 'center',
  },
  scrollContent: {
    flexGrow: 1,
    paddingHorizontal: Spacing.xl,
    paddingTop: Spacing.xl,
    alignItems: 'center',
    justifyContent: 'center',
  },
  illustration: {
    width: 96,
    height: 96,
    borderRadius: Radii.xl,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: Spacing.xl,
  },
  dotsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.xs,
    marginTop: Spacing.xl,
  },
  dot: { height: 8, borderRadius: Radii.pill },
  prefsBox: {
    width: '100%',
    marginTop: Spacing.xl,
  },
  chipRow: {
    flexDirection: 'row',
    gap: Spacing.sm,
    marginTop: Spacing.xs,
  },
  choiceChip: {
    flex: 1,
    paddingVertical: Spacing.sm,
    paddingHorizontal: Spacing.md,
    borderRadius: Radii.md,
    borderWidth: 1.5,
    alignItems: 'center',
  },
  footer: {
    padding: Spacing.base,
    gap: Spacing.sm,
  },
});
