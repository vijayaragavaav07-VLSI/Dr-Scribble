import React from 'react';
import { StyleSheet, View, type DimensionValue, type StyleProp, type ViewStyle } from 'react-native';

import { useAppTheme } from '@/hooks/use-app-theme';
import { Radii } from '@/theme';

interface SkeletonBlockProps {
  width?: DimensionValue;
  height?: number;
  borderRadius?: number;
  style?: StyleProp<ViewStyle>;
}

export function SkeletonBlock({
  width = '100%',
  height = 14,
  borderRadius = Radii.sm,
  style,
}: SkeletonBlockProps) {
  const { colors } = useAppTheme();

  return (
    <View
      style={[
        styles.block,
        {
          width,
          height,
          borderRadius,
          backgroundColor: colors.surfaceSecondary,
        },
        style,
      ]}
    />
  );
}

const styles = StyleSheet.create({
  block: {
    opacity: 0.72,
  },
});
