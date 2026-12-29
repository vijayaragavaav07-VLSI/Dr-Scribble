/**
 * MediScan AI Design System — Color Tokens
 * Primary medical scanner palette + discreet Hidden SOS palette.
 */

export const BrandColors = {
  primaryTeal: '#0D9488',
  darkTeal: '#115E59',
  lightTeal: '#CCFBF1',
  tealSoft: '#F0FDFA',
  background: '#F8FAFC',
  white: '#FFFFFF',
  text: '#0F172A',
  secondaryText: '#64748B',
  error: '#DC2626',
  success: '#16A34A',
  warning: '#D97706',
  info: '#0284C7',
} as const;

export const LightThemeColors = {
  primary: BrandColors.primaryTeal,
  primaryDark: BrandColors.darkTeal,
  primarySoft: BrandColors.tealSoft,
  primaryLight: BrandColors.lightTeal,
  background: BrandColors.background,
  surface: BrandColors.white,
  surfaceSecondary: '#F1F5F9',
  surfaceElevated: BrandColors.white,
  text: BrandColors.text,
  textSecondary: BrandColors.secondaryText,
  textMuted: '#94A3B8',
  textOnPrimary: BrandColors.white,
  border: '#E2E8F0',
  borderLight: '#F1F5F9',
  error: BrandColors.error,
  errorSoft: '#FEE2E2',
  success: BrandColors.success,
  successSoft: '#DCFCE7',
  warning: BrandColors.warning,
  warningSoft: '#FEF3C7',
  info: BrandColors.info,
  infoSoft: '#E0F2FE',
  tabBarBackground: BrandColors.white,
  tabBarBorder: '#E2E8F0',
  tabInactive: '#64748B',
  tabActive: BrandColors.primaryTeal,
} as const;

export const DarkThemeColors = {
  primary: '#14B8A6',
  primaryDark: BrandColors.primaryTeal,
  primarySoft: '#134E4A',
  primaryLight: '#115E59',
  background: '#0F172A',
  surface: '#1E293B',
  surfaceSecondary: '#334155',
  surfaceElevated: '#1E293B',
  text: '#F8FAFC',
  textSecondary: '#94A3B8',
  textMuted: '#64748B',
  textOnPrimary: '#FFFFFF',
  border: '#334155',
  borderLight: '#1E293B',
  error: '#EF4444',
  errorSoft: '#450A0A',
  success: '#22C55E',
  successSoft: '#052E16',
  warning: '#F59E0B',
  warningSoft: '#451A03',
  info: '#38BDF8',
  infoSoft: '#082F49',
  tabBarBackground: '#1E293B',
  tabBarBorder: '#334155',
  tabInactive: '#94A3B8',
  tabActive: '#14B8A6',
} as const;

/**
 * Separate discreet visual palette for the Hidden SOS module.
 */
export const SOSColors = {
  background: '#070D1F',
  surface: '#111C38',
  surfaceElevated: '#1A2749',
  border: '#25355E',
  text: '#F8FAFC',
  textSecondary: '#94A3B8',
  sosRed: '#DC2626',
  sosRedBright: '#EF4444',
  sosRedDark: '#991B1B',
  sosRedGlow: 'rgba(220, 38, 38, 0.28)',
  safeGreen: '#16A34A',
  warningAmber: '#F59E0B',
  categories: {
    fire: '#EA580C',
    robbery: '#9333EA',
    medical: '#DC2626',
    unsafe: '#D97706',
    road_accident: '#0D9488',
    harassment: '#EF4444',
    natural_disaster: '#3B82F6',
    missing_person: '#EAB308',
    other: '#14B8A6',
    unknown: '#2563EB',
  },
} as const;

export type AppColorPalette = {
  readonly [K in keyof typeof LightThemeColors]: string;
};
