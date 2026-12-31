import React from 'react';
import {
  StyleSheet,
  Text,
  TextInput,
  View,
  type TextInputProps,
} from 'react-native';

import { useAppTheme } from '@/hooks/use-app-theme';
import { Radii, Spacing, Typography } from '@/theme';

interface AppInputProps extends TextInputProps {
  label?: string;
  errorText?: string;
}

export function AppInput({ label, errorText, style, ...rest }: AppInputProps) {
  const { colors } = useAppTheme();

  return (
    <View style={styles.wrap}>
      {label ? (
        <Text style={[Typography.small, { color: colors.textSecondary }]}>
          {label}
        </Text>
      ) : null}
      <TextInput
        placeholderTextColor={colors.textMuted}
        style={[
          styles.input,
          {
            backgroundColor: colors.surfaceSecondary,
            borderColor: errorText ? colors.error : colors.border,
            color: colors.text,
          },
          style,
        ]}
        {...rest}
      />
      {errorText ? (
        <Text style={[Typography.small, { color: colors.error }]}>{errorText}</Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    gap: 5,
  },
  input: {
    minHeight: 46,
    borderRadius: Radii.md,
    borderWidth: 1,
    paddingHorizontal: Spacing.md,
    fontSize: 14.5,
  },
});
