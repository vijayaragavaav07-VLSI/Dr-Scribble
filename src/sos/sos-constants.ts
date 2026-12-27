import { Ionicons } from '@expo/vector-icons';

import { SOSColors } from '@/theme';
import type { ShakeSensitivity, SOSEmergencyCategory } from '@/types';

export interface SOSCategoryMeta {
  id: SOSEmergencyCategory;
  name: string;
  icon: keyof typeof Ionicons.glyphMap;
  color: string;
  eventType: string;
  defaultMessage: string;
}

export const SOS_CATEGORIES: SOSCategoryMeta[] = [
  {
    id: 'fire',
    name: 'Fire',
    icon: 'flame',
    color: SOSColors.categories.fire,
    eventType: 'FIRE_EMERGENCY',
    defaultMessage:
      'I am in a fire emergency and need immediate assistance.',
  },
  {
    id: 'robbery',
    name: 'Robbery',
    icon: 'alert-circle',
    color: SOSColors.categories.robbery,
    eventType: 'ROBBERY_EMERGENCY',
    defaultMessage:
      'I am experiencing a robbery or threat to personal safety.',
  },
  {
    id: 'medical',
    name: 'Medical Emergency',
    icon: 'medkit',
    color: SOSColors.categories.medical,
    eventType: 'MEDICAL_EMERGENCY',
    defaultMessage:
      'I am having an urgent medical emergency and need help.',
  },
  {
    id: 'unsafe',
    name: 'Unsafe Situation',
    icon: 'shield',
    color: SOSColors.categories.unsafe,
    eventType: 'UNSAFE_SITUATION',
    defaultMessage:
      'I am in an unsafe situation. Please check my location and contact me.',
  },
  {
    id: 'unknown',
    name: 'Unknown Emergency',
    icon: 'warning',
    color: SOSColors.categories.unknown,
    eventType: 'UNKNOWN_EMERGENCY',
    defaultMessage:
      'I need urgent assistance. Please contact me or check my location.',
  },
];

export interface SecretTriggerOption {
  key: string;
  label: string;
}

export const SECRET_TRIGGER_OPTIONS: SecretTriggerOption[] = [
  { key: 'version', label: 'App Version' },
  { key: 'language', label: 'Language' },
  { key: 'theme', label: 'Theme' },
  { key: 'notifications', label: 'Notifications' },
  { key: 'storage', label: 'Document Storage' },
  { key: 'privacy', label: 'Privacy & Medical Safety' },
];

export const SHAKE_THRESHOLDS: Record<
  ShakeSensitivity,
  { gForce: number; label: string; description: string }
> = {
  low: {
    gForce: 2.8,
    label: 'Low',
    description: 'Requires strong, deliberate shaking (lowest false triggers)',
  },
  medium: {
    gForce: 2.1,
    label: 'Medium',
    description: 'Balanced sensitivity for rapid shakes',
  },
  high: {
    gForce: 1.5,
    label: 'High',
    description: 'Triggers on lighter shake motion',
  },
};
