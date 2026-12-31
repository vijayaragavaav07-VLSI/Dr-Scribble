import { Platform } from 'react-native';

export const FontFamilies = Platform.select({
  ios: {
    sans: 'System',
    medium: 'System',
    serif: 'Georgia',
    rounded: 'System',
    mono: 'Menlo',
  },
  default: {
    sans: 'sans-serif',
    medium: 'sans-serif-medium',
    serif: 'serif',
    rounded: 'sans-serif',
    mono: 'monospace',
  },
  web: {
    sans: 'system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif',
    medium: 'system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif',
    serif: 'Georgia, serif',
    rounded: 'system-ui, sans-serif',
    mono: 'monospace',
  },
});

const sans = FontFamilies?.sans ?? 'sans-serif';
const medium = FontFamilies?.medium ?? 'sans-serif-medium';

export const Typography = {
  display: {
    fontFamily: medium,
    fontSize: 26,
    lineHeight: 32,
    fontWeight: '700' as const,
    letterSpacing: -0.4,
  },
  h1: {
    fontFamily: medium,
    fontSize: 22,
    lineHeight: 28,
    fontWeight: '700' as const,
    letterSpacing: -0.3,
  },
  h2: {
    fontFamily: medium,
    fontSize: 18,
    lineHeight: 24,
    fontWeight: '600' as const,
    letterSpacing: -0.2,
  },
  h3: {
    fontFamily: medium,
    fontSize: 16,
    lineHeight: 22,
    fontWeight: '600' as const,
    letterSpacing: -0.1,
  },
  body: {
    fontFamily: sans,
    fontSize: 14.5,
    lineHeight: 21,
    fontWeight: '400' as const,
  },
  bodyMedium: {
    fontFamily: medium,
    fontSize: 14.5,
    lineHeight: 21,
    fontWeight: '500' as const,
  },
  caption: {
    fontFamily: sans,
    fontSize: 13,
    lineHeight: 18,
    fontWeight: '400' as const,
  },
  captionMedium: {
    fontFamily: medium,
    fontSize: 13,
    lineHeight: 18,
    fontWeight: '600' as const,
  },
  small: {
    fontFamily: medium,
    fontSize: 11.5,
    lineHeight: 16,
    fontWeight: '500' as const,
  },
} as const;
