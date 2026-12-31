import { useColorScheme } from 'react-native';

import { useAppState } from '@/hooks/use-app-state';
import { DarkThemeColors, LightThemeColors, type AppColorPalette } from '@/theme';

export function useAppTheme(): {
  isDark: boolean;
  colors: AppColorPalette;
} {
  const systemScheme = useColorScheme();
  const { settings } = useAppState();

  const isDark =
    settings.themeMode === 'system'
      ? systemScheme !== 'light'
      : settings.themeMode === 'dark';

  return {
    isDark,
    colors: isDark ? DarkThemeColors : LightThemeColors,
  };
}
