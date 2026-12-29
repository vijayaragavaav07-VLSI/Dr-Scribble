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
    id: 'road_accident',
    name: 'Road Accident',
    icon: 'car',
    color: SOSColors.categories.road_accident,
    eventType: 'ROAD_ACCIDENT_EMERGENCY',
    defaultMessage:
      'I am involved in or witnessed a serious road accident and need immediate help.',
  },
  {
    id: 'harassment',
    name: 'Harassment',
    icon: 'hand-left',
    color: SOSColors.categories.harassment,
    eventType: 'HARASSMENT_EMERGENCY',
    defaultMessage:
      'I am facing harassment or feeling threatened and need immediate assistance.',
  },
  {
    id: 'natural_disaster',
    name: 'Natural Disaster',
    icon: 'thunderstorm',
    color: SOSColors.categories.natural_disaster,
    eventType: 'NATURAL_DISASTER_EMERGENCY',
    defaultMessage:
      'I am caught in a natural disaster emergency. Please check my location and help.',
  },
  {
    id: 'missing_person',
    name: 'Missing Person',
    icon: 'people',
    color: SOSColors.categories.missing_person,
    eventType: 'MISSING_PERSON_EMERGENCY',
    defaultMessage:
      'Urgent missing person alert. Please check this location and contact me immediately.',
  },
  {
    id: 'other',
    name: 'Other Emergency',
    icon: 'help-buoy',
    color: SOSColors.categories.other,
    eventType: 'OTHER_EMERGENCY',
    defaultMessage:
      'I am in an urgent emergency and need immediate assistance.',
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
