import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { DisclaimerBanner } from '@/components/ui/DisclaimerBanner';
import { useAppState } from '@/hooks/use-app-state';
import { useAppTheme } from '@/hooks/use-app-theme';
import { Radii, Spacing, Typography } from '@/theme';

export default function ScanTabScreen() {
  const { colors } = useAppTheme();
  const { strings } = useAppState();
  const router = useRouter();

  return (
    <SafeAreaView
      edges={['top', 'left', 'right']}
      style={[styles.container, { backgroundColor: colors.background }]}>
      <View style={styles.content}>
        <Text style={[Typography.h1, { color: colors.text }]}>{strings.scanner.title}</Text>
        <Text style={[Typography.body, { color: colors.textSecondary }]}>
          Capture single or multi-page prescriptions, enhance readability, extract medicine
          details, and export to PDF.
        </Text>

        <Card elevated style={styles.heroCard}>
          <View style={[styles.iconCircle, { backgroundColor: colors.primarySoft }]}>
            <Ionicons name="scan" size={40} color={colors.primary} />
          </View>
          <Text style={[Typography.h2, { color: colors.text, textAlign: 'center' }]}>
            {strings.home.scanPrescription}
          </Text>
          <Text
            style={[
              Typography.caption,
              { color: colors.textSecondary, textAlign: 'center' },
            ]}>
            Supports multi-page scanning, auto-crop, rotation, grayscale/B&W filters, and
            combined PDF export.
          </Text>
          <View style={styles.actions}>
            <Button
              title={strings.home.scanPrescription}
              icon={<Ionicons name="camera-outline" size={20} color="#FFFFFF" />}
              onPress={() =>
                router.push({ pathname: '/scanner', params: { mode: 'camera' } })
              }
            />
            <Button
              title={strings.home.uploadPrescription}
              variant="outline"
              icon={<Ionicons name="images-outline" size={20} color={colors.primary} />}
              onPress={() =>
                router.push({ pathname: '/scanner', params: { mode: 'gallery' } })
              }
            />
          </View>
        </Card>

        <DisclaimerBanner text={strings.scanner.phase1OcrNotice} />
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  content: { flex: 1, padding: Spacing.base, gap: Spacing.lg, justifyContent: 'center' },
  heroCard: { alignItems: 'center', gap: Spacing.md, padding: Spacing.xl },
  iconCircle: {
    width: 80,
    height: 80,
    borderRadius: Radii.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  actions: { width: '100%', gap: Spacing.sm, marginTop: Spacing.xs },
});
