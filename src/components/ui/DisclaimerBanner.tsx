import { Ionicons } from '@expo/vector-icons';
import React from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { useAppTheme } from '@/hooks/use-app-theme';
import { Radii, Spacing, Typography } from '@/theme';

interface DisclaimerBannerProps {
  text: string;
  tone?: 'info' | 'warning';
}

export function DisclaimerBanner({
  text,
  tone = 'info',
}: DisclaimerBannerProps) {
  const { colors } = useAppTheme();
  const isWarning = tone === 'warning';

  return (
    <View
      style={[
        styles.banner,
        {
          backgroundColor: isWarning ? colors.warningSoft : colors.infoSoft,
          borderColor: isWarning ? colors.warning : colors.info,
        },
      ]}>
      <Ionicons
        name={isWarning ? 'warning-outline' : 'information-circle-outline'}
        size={20}
        color={isWarning ? colors.warning : colors.info}
      />
      <Text
        style={[
          Typography.caption,
          { color: colors.text, flex: 1, lineHeight: 18 },
        ]}>
        {text}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  banner: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: Spacing.sm,
    padding: Spacing.md,
    borderRadius: Radii.md,
    borderWidth: 1,
  },
});
