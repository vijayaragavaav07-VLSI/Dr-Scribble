/**
 * MamoriRx AI Design System — Unified Color Tokens
 * Refined dark navy healthcare base with controlled teal accents.
 */

export const BrandColors = {
  primaryTeal: '#14B8A6',
  darkTeal: '#0D9488',
  lightTeal: '#2DD4BF',
  tealSoft: 'rgba(20, 184, 166, 0.12)',
  navyBase: '#050C1B',
  navySurface: '#0B1528',
  navyElevated: '#111E36',
  navyBorder: '#1B2B4B',
  background: '#F8FAFC',
  white: '#FFFFFF',
  text: '#0F172A',
  secondaryText: '#64748B',
  error: '#EF4444',
  success: '#22C55E',
  warning: '#F59E0B',
  info: '#38BDF8',
} as const;

export const LightThemeColors = {
  primary: '#0D9488',
  primaryDark: '#115E59',
  primarySoft: '#CCFBF1',
  primaryLight: '#99F6E4',
  background: '#F4F7FA',
  surface: '#FFFFFF',
  surfaceSecondary: '#E9EFF5',
  surfaceElevated: '#FFFFFF',
  text: '#0B1528',
  textSecondary: '#475569',
  textMuted: '#64748B',
  textOnPrimary: '#FFFFFF',
  border: '#DCE4EE',
  borderLight: '#EEF2F6',
  error: '#DC2626',
  errorSoft: '#FEE2E2',
  success: '#16A34A',
  successSoft: '#DCFCE7',
  warning: '#D97706',
  warningSoft: '#FEF3C7',
  info: '#0284C7',
  infoSoft: '#E0F2FE',
  tabBarBackground: '#FFFFFF',
  tabBarBorder: '#DCE4EE',
  tabInactive: '#64748B',
  tabActive: '#0D9488',
} as const;

export const DarkThemeColors = {
  primary: '#14B8A6',
  primaryDark: '#2DD4BF',
  primarySoft: 'rgba(20, 184, 166, 0.14)',
  primaryLight: 'rgba(45, 212, 191, 0.22)',
  background: '#050C1B',
  surface: '#0B1528',
  surfaceSecondary: '#111E36',
  surfaceElevated: '#13223D',
  text: '#F8FAFC',
  textSecondary: '#94A3B8',
  textMuted: '#64748B',
  textOnPrimary: '#04101D',
  border: '#1B2B4B',
  borderLight: '#13203B',
  error: '#EF4444',
  errorSoft: 'rgba(239, 68, 68, 0.14)',
  success: '#22C55E',
  successSoft: 'rgba(34, 197, 94, 0.14)',
  warning: '#F59E0B',
  warningSoft: 'rgba(245, 158, 11, 0.14)',
  info: '#38BDF8',
  infoSoft: 'rgba(56, 189, 248, 0.14)',
  tabBarBackground: '#071022',
  tabBarBorder: '#182745',
  tabInactive: '#64748B',
  tabActive: '#2DD4BF',
} as const;

/**
 * Unified dark navy SOS palette aligned with MamoriRx AI.
 */
export const SOSColors = {
  background: '#050C1B',
  surface: '#0B1528',
  surfaceElevated: '#111E36',
  border: '#1B2B4B',
  text: '#F8FAFC',
  textSecondary: '#94A3B8',
  sosRed: '#DC2626',
  sosRedBright: '#EF4444',
  sosRedDark: '#991B1B',
  sosRedGlow: 'rgba(220, 38, 38, 0.22)',
  safeGreen: '#22C55E',
  warningAmber: '#F59E0B',
  categories: {
    fire: '#EA580C',
    robbery: '#9333EA',
    medical: '#22C55E',
    unsafe: '#D97706',
    road_accident: '#0D9488',
    harassment: '#EF4444',
    natural_disaster: '#3B82F6',
    missing_person: '#EAB308',
    other: '#F59E0B',
    unknown: '#38BDF8',
  },
} as const;

export type AppColorPalette = {
  readonly [K in keyof typeof LightThemeColors]: string;
};
