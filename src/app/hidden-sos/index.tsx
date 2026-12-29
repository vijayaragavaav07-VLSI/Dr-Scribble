import { Ionicons } from '@expo/vector-icons';
import {
  RecordingPresets,
  requestRecordingPermissionsAsync,
  setAudioModeAsync,
  useAudioRecorder,
} from 'expo-audio';
import { Camera } from 'expo-camera';
import * as Location from 'expo-location';
import { useRouter } from 'expo-router';
import { Accelerometer } from 'expo-sensors';
import React, { useEffect, useRef, useState } from 'react';
import {
  Alert,
  AppState,
  Modal,
  Pressable,
  ScrollView,
  Share,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  View,
} from 'react-native';
import {
  SafeAreaView,
  useSafeAreaInsets,
} from 'react-native-safe-area-context';

import {
  cancelNativeActiveCountdown,
  consumePendingNativeAutoTrigger,
  consumePendingNativeShake,
  getNativeSosStatus,
  openBatterySettings,
  requestAndroidNotificationPermission,
  requestAndroidSmsPermission,
  sendNativeSosNow,
  sendNativeSosSms,
  setNativeBootRecovery,
  setNativeConfiguringSettings,
  startNativeDetectionMonitoring,
  stopNativeShakeMonitoring,
  subscribeToNativeCountdownEvents,
  subscribeToNativeShake,
  subscribeToServiceState,
  updateNativeDetectionConfig,
} from '@/sos/native-sos-bridge';
import { SHAKE_THRESHOLDS, SOS_CATEGORIES } from '@/sos/sos-constants';
import { buildSosAlertMessage } from '@/sos/sos-store';
import { useSOSState } from '@/sos/use-sos-state';
import { Radii, SOSColors, Spacing, Typography } from '@/theme';
import type {
  EmergencyProfile,
  ShakeSensitivity,
  SOSContactDelivery,
  SOSDeliveryStatus,
  SOSEmergencyCategory,
  SOSEvent,
  SOSTriggerSource,
  TrustedContact,
} from '@/types';

type SOSTab = 'home' | 'history' | 'settings';

async function getLocationWithTimeout(): Promise<{
  latitude?: number;
  longitude?: number;
  accuracy?: number;
  reason?: string;
}> {
  try {
    const { status } = await Location.requestForegroundPermissionsAsync();
    if (status !== 'granted') {
      return { reason: 'Location permission denied' };
    }
    const enabled = await Location.hasServicesEnabledAsync();
    if (!enabled) {
      return { reason: 'GPS services disabled' };
    }
    const pos = await Promise.race([
      Location.getCurrentPositionAsync({
        accuracy: Location.Accuracy.Balanced,
      }),
      new Promise<null>((resolve) => setTimeout(() => resolve(null), 4000)),
    ]);
    if (!pos) {
      return { reason: 'Location request timed out' };
    }
    return {
      latitude: pos.coords.latitude,
      longitude: pos.coords.longitude,
      accuracy: pos.coords.accuracy ?? undefined,
    };
  } catch {
    return { reason: 'Unable to obtain location' };
  }
}

function summarizeOverallDeliveryStatus(
  deliveries: SOSContactDelivery[]
): SOSDeliveryStatus {
  if (deliveries.length === 0) return 'pending';
  if (deliveries.some((d) => d.status === 'delivered')) return 'delivered';
  if (deliveries.some((d) => d.status === 'sent')) return 'sent';
  if (deliveries.every((d) => d.status === 'failed')) return 'failed';
  if (deliveries.some((d) => d.status === 'delivery_unknown')) {
    return 'delivery_unknown';
  }
  return 'pending';
}

export function formatDeliveryLabel(status: SOSDeliveryStatus): string {
  switch (status) {
    case 'delivered':
      return 'Delivered';
    case 'sent':
      return 'Sent';
    case 'failed':
      return 'Failed';
    case 'delivery_unknown':
      return 'Delivery Unknown';
    case 'sending':
      return 'Sending';
    default:
      return 'Pending';
  }
}

const GRID_CATEGORIES: {
  id: SOSEmergencyCategory;
  label: string;
  icon: keyof typeof Ionicons.glyphMap;
  iconColor: string;
}[] = [
  { id: 'fire', label: 'Fire', icon: 'flame', iconColor: '#EF4444' },
  { id: 'robbery', label: 'Robbery', icon: 'shield', iconColor: '#3B82F6' },
  { id: 'medical', label: 'Medical', icon: 'medkit', iconColor: '#22C55E' },
  { id: 'unsafe', label: 'Unsafe', icon: 'eye', iconColor: '#EAB308' },
];

const EXTRA_GRID_CATEGORIES: {
  id: SOSEmergencyCategory;
  label: string;
  icon: keyof typeof Ionicons.glyphMap;
  iconColor: string;
}[] = [
  { id: 'road_accident', label: 'Road Accident', icon: 'car', iconColor: '#14B8A6' },
  { id: 'harassment', label: 'Harassment', icon: 'hand-left', iconColor: '#EF4444' },
  {
    id: 'natural_disaster',
    label: 'Natural Disaster',
    icon: 'thunderstorm',
    iconColor: '#3B82F6',
  },
  { id: 'missing_person', label: 'Missing Person', icon: 'people', iconColor: '#EAB308' },
  { id: 'other', label: 'Other Emergency', icon: 'help-buoy', iconColor: '#22C55E' },
];

export default function HiddenSOSScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const {
    sosSettings,
    contacts,
    emergencyProfile,
    sosHistory,
    updateSosSettings,
    saveContact,
    deleteContact,
    toggleContactEnabled,
    saveEmergencyProfile,
    addSosEvent,
    deleteSosEvent,
    clearSosHistory,
  } = useSOSState();

  const audioRecorder = useAudioRecorder(RecordingPresets.HIGH_QUALITY);

  const [activeTab, setActiveTab] = useState<SOSTab>('home');
  const [selectedCategory, setSelectedCategory] =
    useState<SOSEmergencyCategory>('unknown');
  const selectedCategoryRef = useRef<SOSEmergencyCategory>('unknown');
  useEffect(() => {
    selectedCategoryRef.current = selectedCategory;
  }, [selectedCategory]);

  // 1-second hold state (shared by central SOS button & 4 category cards)
  const [holdTarget, setHoldTarget] = useState<SOSEmergencyCategory | 'center' | null>(
    null
  );
  const [holdProgress, setHoldProgress] = useState(0);
  const holdTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);

  // Cancellation countdown state
  const [pendingTrigger, setPendingTrigger] = useState<{
    category: SOSEmergencyCategory;
    source: SOSTriggerSource;
    isNative?: boolean;
  } | null>(null);
  const [countdownLeft, setCountdownLeft] = useState(0);

  // Active SOS execution status
  const [recordingStatus, setRecordingStatus] = useState<
    'idle' | 'recording' | 'completed' | 'failed' | 'restricted'
  >('idle');
  const [isExecutingSos, setIsExecutingSos] = useState(false);
  const [locationLabel, setLocationLabel] = useState('Getting location...');
  const [lastResultBanner, setLastResultBanner] = useState<string | null>(null);

  // Contact editor modal
  const [contactModalOpen, setContactModalOpen] = useState(false);
  const [editingContact, setEditingContact] = useState<TrustedContact | null>(null);
  const [cName, setCName] = useState('');
  const [cPhone, setCPhone] = useState('');
  const [cEmail, setCEmail] = useState('');
  const [cRelation, setCRelation] = useState('');
  const [cChannel, setCChannel] = useState<'sms' | 'email' | 'both'>('sms');
  const [cVerified, setCVerified] = useState(false);

  // Emergency Profile draft in Settings tab
  const [pDraft, setPDraft] = useState<EmergencyProfile>(emergencyProfile);

  // Shake test & native status
  const [shakeTestActive, setShakeTestActive] = useState(false);
  const [shakeTestDetected, setShakeTestDetected] = useState(false);
  const [nativeStatus, setNativeStatus] = useState<{
    supported: boolean;
    running: boolean;
    sensorAvailable: boolean;
    notificationPermissionGranted: boolean;
    smsPermissionGranted?: boolean;
    ignoringBatteryOptimizations: boolean;
  }>({
    supported: false,
    running: false,
    sensorAvailable: false,
    notificationPermissionGranted: false,
    smsPermissionGranted: false,
    ignoringBatteryOptimizations: false,
  });
  const lastHandledShakeTsRef = useRef<number>(0);

  const attemptAudioRecording5s = async (): Promise<{
    uri?: string;
    status: SOSEvent['recordingStatus'];
  }> => {
    if (!sosSettings.audioRecordingEnabled) {
      return { status: 'restricted' };
    }
    let started = false;
    try {
      const perm = await requestRecordingPermissionsAsync();
      if (!perm.granted) {
        return { status: 'restricted' };
      }
      await setAudioModeAsync({
        allowsRecording: true,
        playsInSilentMode: true,
      });
      await audioRecorder.prepareToRecordAsync();
      audioRecorder.record();
      started = true;
      await new Promise((resolve) => setTimeout(resolve, 5000));
      await audioRecorder.stop();
      started = false;
      return {
        uri: audioRecorder.uri ?? undefined,
        status: audioRecorder.uri ? 'completed' : 'failed',
      };
    } catch {
      if (started) {
        try {
          await audioRecorder.stop();
        } catch {
          // ignore cleanup failure
        }
      }
      return { status: 'failed' };
    }
  };

  const checkVideoCapability = async (): Promise<SOSEvent['recordingStatus']> => {
    if (!sosSettings.videoRecordingEnabled) return 'restricted';
    try {
      const perm = await Camera.requestCameraPermissionsAsync();
      if (!perm.granted) return 'restricted';
      return 'restricted';
    } catch {
      return 'failed';
    }
  };

  const executeSosWorkflow = async (
    category: SOSEmergencyCategory,
    source: SOSTriggerSource
  ) => {
    if (isExecutingSos) return;
    setIsExecutingSos(true);
    const eventId = `SOS-${Date.now()}-${Math.floor(Math.random() * 900 + 100)}`;
    const timestamp = new Date().toISOString();
    setRecordingStatus('recording');
    setLastResultBanner(null);

    try {
      const loc = sosSettings.locationSharingEnabled
        ? await getLocationWithTimeout()
        : { reason: 'Location sharing disabled' };

      setLocationLabel(
        loc.latitude !== undefined && loc.longitude !== undefined
          ? `${loc.latitude.toFixed(4)}, ${loc.longitude.toFixed(4)}`
          : loc.reason ?? 'Unavailable'
      );

      const alertMessage = buildSosAlertMessage({
        category,
        timestamp,
        eventId,
        profile: emergencyProfile,
        latitude: loc.latitude,
        longitude: loc.longitude,
        customMessage: sosSettings.customAlertMessage,
        isTest: sosSettings.testModeEnabled,
      });

      const smsTargets = contacts.filter(
        (c) =>
          c.enabled &&
          (c.preferredChannel === 'sms' || c.preferredChannel === 'both')
      );

      const dispatchSms = async (): Promise<{
        deliveries: SOSContactDelivery[];
        overall: SOSDeliveryStatus;
      }> => {
        if (sosSettings.testModeEnabled) {
          return {
            deliveries: smsTargets.map((c) => ({
              contactName: c.name,
              phoneNumber: c.phoneNumber,
              status: 'pending',
              detail: 'Safe Test Mode ON — real SMS not sent',
            })),
            overall: 'pending',
          };
        }
        if (!sosSettings.autoSmsEnabled) {
          return {
            deliveries: smsTargets.map((c) => ({
              contactName: c.name,
              phoneNumber: c.phoneNumber,
              status: 'pending',
              detail: 'Auto SMS to Contacts is disabled in Settings',
            })),
            overall: 'pending',
          };
        }
        if (smsTargets.length === 0) {
          return { deliveries: [], overall: 'failed' };
        }
        const hasPerm = await requestAndroidSmsPermission();
        if (!hasPerm) {
          return {
            deliveries: smsTargets.map((c) => ({
              contactName: c.name,
              phoneNumber: c.phoneNumber,
              status: 'failed',
              detail: 'SEND_SMS permission denied',
            })),
            overall: 'failed',
          };
        }
        const nativeResults = await sendNativeSosSms(
          smsTargets.map((c) => c.phoneNumber),
          alertMessage
        );
        const deliveries: SOSContactDelivery[] = smsTargets.map((c, idx) => {
          const res = nativeResults[idx];
          return {
            contactName: c.name,
            phoneNumber: c.phoneNumber,
            status: res?.status ?? 'delivery_unknown',
            detail: res?.detail,
          };
        });
        return {
          deliveries,
          overall: summarizeOverallDeliveryStatus(deliveries),
        };
      };

      // Start SMS immediately in parallel with audio/video attempt (never wait 5s for audio)
      const [smsResult, audioResult, videoStatus] = await Promise.all([
        dispatchSms(),
        attemptAudioRecording5s(),
        checkVideoCapability(),
      ]);

      setRecordingStatus(audioResult.status);
      const contactDeliveries = smsResult.deliveries;
      const overallDeliveryStatus = smsResult.overall;

      const newEvent: SOSEvent = {
        id: eventId,
        category,
        triggerSource: source,
        timestamp,
        latitude: loc.latitude,
        longitude: loc.longitude,
        locationAccuracy: loc.accuracy,
        locationUnavailableReason: loc.reason,
        deliveryStatus: overallDeliveryStatus,
        contactDeliveries,
        audioRecordingUri: audioResult.uri,
        recordingStatus: audioResult.status,
        videoRecordingStatus: videoStatus,
        isTest: sosSettings.testModeEnabled,
        customMessage: alertMessage,
      };

      await addSosEvent(newEvent);

      if (sosSettings.testModeEnabled) {
        setLastResultBanner(
          `[SAFE TEST MODE] Event ${eventId} logged locally. Real SMS is disabled while Safe Test Mode is ON.`
        );
      } else if (!sosSettings.autoSmsEnabled) {
        setLastResultBanner(
          `Event ${eventId} logged (${formatDeliveryLabel(overallDeliveryStatus)}). Enable "Auto SMS to Contacts" in Settings to send SMS.`
        );
      } else if (smsTargets.length === 0) {
        setLastResultBanner(
          `Event ${eventId} logged, but no enabled SMS contacts are configured.`
        );
      } else {
        const sentOrDelivered = contactDeliveries.filter(
          (d) => d.status === 'sent' || d.status === 'delivered'
        ).length;
        setLastResultBanner(
          `Event ${eventId}: ${formatDeliveryLabel(overallDeliveryStatus)} (${sentOrDelivered}/${contactDeliveries.length} SMS accepted by carrier).`
        );
      }
    } finally {
      setIsExecutingSos(false);
    }
  };

  // Cancellation countdown timer (JS-driven for manual/category triggers;
  // native-driven triggers tick from SOSShakeService so background & notification stay in sync)
  useEffect(() => {
    if (!pendingTrigger || pendingTrigger.isNative) return;
    if (countdownLeft <= 0) {
      const trigger = pendingTrigger;
      const timer = setTimeout(() => {
        setPendingTrigger(null);
        void executeSosWorkflow(trigger.category, trigger.source);
      }, 0);
      return () => clearTimeout(timer);
    }
    const timer = setTimeout(() => setCountdownLeft((c) => c - 1), 1000);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pendingTrigger, countdownLeft]);

  const startCancellationCountdown = (
    category: SOSEmergencyCategory,
    source: SOSTriggerSource,
    isNative = false,
    initialSeconds?: number
  ) => {
    if (isExecutingSos || pendingTrigger) return;
    if (!sosSettings.sosEnabled) {
      Alert.alert('SOS Disabled', 'Enable SOS in Settings to trigger alerts.');
      return;
    }
    setPendingTrigger({ category, source, isNative });
    setCountdownLeft(
      initialSeconds ?? sosSettings.cancellationCountdownSeconds ?? 10
    );
  };

  // Pause automatic shake/fall detection while user is actively configuring settings
  useEffect(() => {
    void setNativeConfiguringSettings(activeTab === 'settings');
    return () => {
      if (activeTab === 'settings') {
        void setNativeConfiguringSettings(false);
      }
    };
  }, [activeTab]);

  // Native status + shake/fall listeners + deferred foreground location check
  useEffect(() => {
    let mounted = true;
    const refreshStatus = async () => {
      const st = await getNativeSosStatus();
      if (mounted) setNativeStatus(st);
    };
    const checkPendingTrigger = async () => {
      const autoPending = await consumePendingNativeAutoTrigger();
      if (
        mounted &&
        autoPending &&
        autoPending.timestamp > lastHandledShakeTsRef.current
      ) {
        lastHandledShakeTsRef.current = autoPending.timestamp;
        if (autoPending.expired) {
          void executeSosWorkflow(selectedCategoryRef.current, autoPending.source);
        } else {
          startCancellationCountdown(
            selectedCategoryRef.current,
            autoPending.source,
            true
          );
        }
        return;
      }

      const pending = await consumePendingNativeShake();
      if (
        mounted &&
        pending &&
        pending.timestamp > lastHandledShakeTsRef.current
      ) {
        lastHandledShakeTsRef.current = pending.timestamp;
        startCancellationCountdown(selectedCategoryRef.current, 'shake', true);
      }
    };

    // Defer native status & GPS lookup until after initial frame paints
    const rafId = requestAnimationFrame(() => {
      if (!mounted) return;
      void refreshStatus();
      void checkPendingTrigger();

      if (sosSettings.locationSharingEnabled) {
        void getLocationWithTimeout().then((loc) => {
          if (!mounted) return;
          setLocationLabel(
            loc.latitude !== undefined && loc.longitude !== undefined
              ? `${loc.latitude.toFixed(4)}, ${loc.longitude.toFixed(4)}`
              : loc.reason ?? 'Location unavailable'
          );
        });
      } else {
        setLocationLabel('Location sharing disabled');
      }
    });

    const unsubCountdown = subscribeToNativeCountdownEvents({
      onStarted: (payload) => {
        if (payload.timestamp > lastHandledShakeTsRef.current) {
          lastHandledShakeTsRef.current = payload.timestamp;
          startCancellationCountdown(
            selectedCategoryRef.current,
            payload.source,
            true,
            payload.remainingSeconds
          );
        }
      },
      onTick: (payload) => {
        setCountdownLeft(payload.remainingSeconds);
      },
      onCancelled: (payload) => {
        setPendingTrigger(null);
        if (payload.reason === 'pickup') {
          setLastResultBanner(
            'Fall SOS countdown cancelled automatically after phone pickup.'
          );
        }
      },
      onExpired: (payload) => {
        lastHandledShakeTsRef.current = payload.timestamp;
        setPendingTrigger(null);
        void executeSosWorkflow(selectedCategoryRef.current, payload.source);
      },
    });

    const unsubShake = subscribeToNativeShake((payload) => {
      if (payload.timestamp > lastHandledShakeTsRef.current) {
        lastHandledShakeTsRef.current = payload.timestamp;
        startCancellationCountdown(selectedCategoryRef.current, 'shake', true);
      }
    });
    const unsubState = subscribeToServiceState((running) => {
      if (mounted) setNativeStatus((prev) => ({ ...prev, running }));
    });
    const appSub = AppState.addEventListener('change', (nextState) => {
      if (nextState === 'active') {
        void refreshStatus();
        void checkPendingTrigger();
      }
    });

    return () => {
      mounted = false;
      cancelAnimationFrame(rafId);
      unsubCountdown();
      unsubShake();
      unsubState();
      appSub.remove();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sosSettings.locationSharingEnabled]);

  // Safe Foreground Shake Test
  useEffect(() => {
    if (!shakeTestActive) return;
    Accelerometer.setUpdateInterval(120);
    let consecutiveHits = 0;
    const threshold = SHAKE_THRESHOLDS[sosSettings.shakeSensitivity].gForce;

    const sub = Accelerometer.addListener(({ x, y, z }) => {
      const gForce = Math.sqrt(x * x + y * y + z * z);
      if (gForce >= threshold) {
        consecutiveHits += 1;
        if (consecutiveHits >= 2) {
          setShakeTestDetected(true);
          setShakeTestActive(false);
        }
      } else {
        consecutiveHits = Math.max(0, consecutiveHits - 1);
      }
    });
    return () => {
      sub.remove();
    };
  }, [shakeTestActive, sosSettings.shakeSensitivity]);

  useEffect(() => {
    return () => {
      if (holdTimerRef.current) {
        clearInterval(holdTimerRef.current);
      }
    };
  }, []);

  const beginHold = (target: SOSEmergencyCategory | 'center') => {
    if (!sosSettings.sosEnabled || pendingTrigger || isExecutingSos) return;
    if (holdTimerRef.current) clearInterval(holdTimerRef.current);
    setHoldTarget(target);
    setHoldProgress(0);
    let elapsed = 0;
    holdTimerRef.current = setInterval(() => {
      elapsed += 50;
      const pct = Math.min(1, elapsed / 1000);
      setHoldProgress(pct);
      if (pct >= 1) {
        if (holdTimerRef.current) clearInterval(holdTimerRef.current);
        holdTimerRef.current = null;
        setHoldTarget(null);
        setHoldProgress(0);
        const cat = target === 'center' ? selectedCategory : target;
        const src: SOSTriggerSource = target === 'center' ? 'manual' : 'category';
        if (target !== 'center') {
          setSelectedCategory(target);
        }
        startCancellationCountdown(cat, src);
      }
    }, 50);
  };

  const cancelHold = () => {
    if (holdTimerRef.current) {
      clearInterval(holdTimerRef.current);
      holdTimerRef.current = null;
    }
    setHoldTarget(null);
    setHoldProgress(0);
  };

  const applyDetectionConfig = async (
    nextShake: boolean,
    nextFall: boolean,
    nextSensitivity: ShakeSensitivity,
    nextCountdown: number
  ) => {
    const anyEnabled = nextShake || nextFall;
    if (anyEnabled) {
      if (!nativeStatus.supported) {
        Alert.alert(
          'Android Build Required',
          'Native Android shake and fall monitoring requires the installed Android APK.'
        );
        return;
      }
      const granted = await requestAndroidNotificationPermission();
      if (!granted) {
        Alert.alert(
          'Notification Permission Denied',
          'Android requires notification permission to run a foreground monitoring service.'
        );
        return;
      }
      const st = await startNativeDetectionMonitoring(
        nextShake,
        nextFall,
        nextSensitivity,
        nextCountdown
      );
      setNativeStatus(st);
    } else {
      const st = await stopNativeShakeMonitoring();
      setNativeStatus(st);
    }

    await updateSosSettings({
      shakeDetectionEnabled: nextShake,
      fallDetectionEnabled: nextFall,
      screenOffMonitoringEnabled: anyEnabled,
      shakeSensitivity: nextSensitivity,
      cancellationCountdownSeconds: nextCountdown,
    });
  };

  const handleToggleAutoSms = async (enable: boolean) => {
    if (!enable) {
      await updateSosSettings({ autoSmsEnabled: false });
      return;
    }
    Alert.alert(
      'Enable SOS SMS Alerts',
      'CareShield AI uses your phone SIM card (Android SmsManager) to send emergency SMS to your enabled trusted contacts when Safe Test Mode is OFF. Standard carrier SMS charges/plan apply.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Allow SMS',
          onPress: async () => {
            const granted = await requestAndroidSmsPermission();
            if (!granted) {
              Alert.alert(
                'SMS Permission Denied',
                'Without SMS permission, CareShield AI cannot send SOS SMS alerts.'
              );
              return;
            }
            await updateSosSettings({ autoSmsEnabled: true });
            const st = await getNativeSosStatus();
            setNativeStatus(st);
          },
        },
      ]
    );
  };

  const openContactEditor = (contact?: TrustedContact) => {
    if (contact) {
      setEditingContact(contact);
      setCName(contact.name);
      setCPhone(contact.phoneNumber);
      setCEmail(contact.email ?? '');
      setCRelation(contact.relationship);
      setCChannel(contact.preferredChannel);
      setCVerified(contact.verified);
    } else {
      setEditingContact(null);
      setCName('');
      setCPhone('');
      setCEmail('');
      setCRelation('');
      setCChannel('sms');
      setCVerified(false);
    }
    setContactModalOpen(true);
  };

  const handleSaveContact = async () => {
    const trimmedName = cName.trim();
    const trimmedPhone = cPhone.trim();
    const trimmedEmail = cEmail.trim();
    if (!trimmedName || !trimmedPhone) {
      Alert.alert('Required Fields', 'Please enter contact name and phone number.');
      return;
    }
    const digitCount = trimmedPhone.replace(/\D/g, '').length;
    if (!/^[+\d\s\-()]{7,20}$/.test(trimmedPhone) || digitCount < 7) {
      Alert.alert('Invalid Phone Number', 'Enter a valid phone number (at least 7 digits).');
      return;
    }
    if (trimmedEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedEmail)) {
      Alert.alert('Invalid Email', 'Enter a valid email address or leave it blank.');
      return;
    }
    await saveContact({
      id: editingContact?.id ?? `contact-${Date.now()}`,
      name: trimmedName,
      phoneNumber: trimmedPhone,
      email: trimmedEmail || undefined,
      relationship: cRelation.trim() || 'Trusted Contact',
      preferredChannel: cChannel,
      enabled: editingContact?.enabled ?? true,
      verified: cVerified,
    });
    setContactModalOpen(false);
  };

  const handleTestContactAlert = (contact: TrustedContact) => {
    const preview = buildSosAlertMessage({
      category: selectedCategory,
      timestamp: new Date().toISOString(),
      eventId: 'TEST-PREVIEW',
      profile: emergencyProfile,
      customMessage: sosSettings.customAlertMessage,
      isTest: true,
    });
    Alert.alert(`Test Alert Preview → ${contact.name}`, preview);
  };

  const gridCategories = GRID_CATEGORIES;

  return (
    <SafeAreaView
      edges={['top', 'left', 'right']}
      style={[styles.container, { backgroundColor: SOSColors.background }]}>
      {/* === TAB 1: HOME (Exact Reference Screenshot Layout) === */}
      {activeTab === 'home' && (
        <ScrollView
          contentContainerStyle={styles.homeScroll}
          showsVerticalScrollIndicator={false}>
          {/* Top Status Row */}
          <View style={styles.homeTopRow}>
            <Pressable
              onPress={() =>
                Alert.alert(
                  sosSettings.testModeEnabled
                    ? 'Safe Test Mode is ON'
                    : 'Live SOS Mode',
                  sosSettings.testModeEnabled
                    ? 'Alerts are logged locally for safe testing. Turn OFF Safe Test Mode in Settings to send real SMS.'
                    : 'Real SMS alerts are enabled for your trusted contacts.',
                  [
                    { text: 'OK' },
                    {
                      text: 'Open Settings',
                      onPress: () => {
                        setPDraft(emergencyProfile);
                        setActiveTab('settings');
                      },
                    },
                  ]
                )
              }
              style={[
                styles.safePill,
                {
                  borderColor: sosSettings.testModeEnabled
                    ? SOSColors.safeGreen
                    : SOSColors.sosRedBright,
                  backgroundColor: sosSettings.testModeEnabled
                    ? 'rgba(22, 163, 74, 0.14)'
                    : 'rgba(220, 38, 38, 0.16)',
                },
              ]}>
              <Ionicons
                name={sosSettings.testModeEnabled ? 'checkmark-circle' : 'warning'}
                size={18}
                color={
                  sosSettings.testModeEnabled
                    ? '#22C55E'
                    : SOSColors.sosRedBright
                }
              />
              <Text
                style={[
                  Typography.bodyMedium,
                  {
                    color: sosSettings.testModeEnabled
                      ? '#22C55E'
                      : SOSColors.sosRedBright,
                    fontWeight: '700',
                  },
                ]}>
                {sosSettings.testModeEnabled ? 'Safe' : 'Armed'}
              </Text>
            </Pressable>

            <Pressable
              onPress={() => router.back()}
              onLongPress={() => {
                setPDraft(emergencyProfile);
                setActiveTab('settings');
              }}
              style={[styles.shakePill, { backgroundColor: SOSColors.surface }]}>
              <Ionicons
                name="phone-portrait-outline"
                size={16}
                color={
                  nativeStatus.running ? '#22C55E' : SOSColors.textSecondary
                }
              />
              <Text style={[Typography.captionMedium, { color: SOSColors.text }]}>
                {nativeStatus.running ? 'On' : 'Off'}
              </Text>
            </Pressable>
          </View>

          {/* Location Status Line */}
          <View style={styles.locationLine}>
            <Ionicons name="locate" size={16} color={SOSColors.warningAmber} />
            <Text
              style={[Typography.captionMedium, { color: SOSColors.warningAmber }]}
              numberOfLines={1}>
              {sosSettings.locationSharingEnabled
                ? locationLabel
                : 'Location sharing disabled'}
            </Text>
          </View>

          {lastResultBanner && (
            <View
              style={[
                styles.bannerBox,
                { backgroundColor: SOSColors.surfaceElevated },
              ]}>
              <Ionicons
                name="information-circle"
                size={18}
                color={SOSColors.warningAmber}
              />
              <Text style={[Typography.caption, { color: SOSColors.text, flex: 1 }]}>
                {lastResultBanner}
              </Text>
            </View>
          )}

          {/* 2x2 Category Grid + Centered Red SOS HOLD 1s Button */}
          <View style={styles.gridWrapper}>
            <View style={styles.quadGrid}>
              {gridCategories.map((cat) => {
                const isHolding = holdTarget === cat.id;
                const isSelected = selectedCategory === cat.id;
                return (
                  <Pressable
                    key={cat.id}
                    onPressIn={() => beginHold(cat.id)}
                    onPressOut={cancelHold}
                    style={[
                      styles.quadCard,
                      {
                        backgroundColor: SOSColors.surface,
                        borderColor: isHolding
                          ? SOSColors.sosRedBright
                          : isSelected
                            ? cat.iconColor
                            : SOSColors.border,
                      },
                    ]}>
                    <Ionicons name={cat.icon} size={30} color={cat.iconColor} />
                    <Text style={[Typography.h3, { color: SOSColors.text }]}>
                      {cat.label}
                    </Text>
                    <Text
                      style={[
                        Typography.small,
                        { color: SOSColors.textSecondary, letterSpacing: 0.6 },
                      ]}>
                      {isHolding
                        ? `${Math.round(holdProgress * 100)}%`
                        : 'HOLD 1s'}
                    </Text>
                  </Pressable>
                );
              })}
            </View>

            {/* Centered Red SOS Circle */}
            <View pointerEvents="box-none" style={styles.centerOverlay}>
              <Pressable
                onPressIn={() => beginHold('center')}
                onPressOut={cancelHold}
                style={({ pressed }) => [
                  styles.centerSosOuter,
                  {
                    borderColor: 'rgba(239, 68, 68, 0.55)',
                    backgroundColor: SOSColors.sosRedGlow,
                    transform: [{ scale: pressed ? 0.96 : 1 }],
                  },
                ]}>
                <View
                  style={[
                    styles.centerSosInner,
                    { backgroundColor: SOSColors.sosRedBright },
                  ]}>
                  <Ionicons name="warning-outline" size={28} color="#FFFFFF" />
                  <Text style={styles.centerSosText}>SOS</Text>
                  <Text style={styles.centerSosSub}>
                    {holdTarget === 'center'
                      ? `HOLD ${Math.round(holdProgress * 100)}%`
                      : 'HOLD 1s'}
                  </Text>
                </View>
              </Pressable>
            </View>
          </View>

          {/* Audio & Video Status Buttons */}
          <View style={styles.mediaRow}>
            <Pressable
              onPress={() =>
                Alert.alert(
                  'Audio Recording',
                  `5-second audio recording on SOS: ${
                    sosSettings.audioRecordingEnabled ? 'Enabled' : 'Disabled'
                  }. Current status: ${recordingStatus}.`,
                  [
                    { text: 'OK' },
                    {
                      text: 'Configure',
                      onPress: () => {
                        setPDraft(emergencyProfile);
                        setActiveTab('settings');
                      },
                    },
                  ]
                )
              }
              style={[styles.mediaBtn, { backgroundColor: SOSColors.surface }]}>
              <Ionicons name="mic-outline" size={18} color={SOSColors.text} />
              <Text style={[Typography.bodyMedium, { color: SOSColors.text }]}>
                Audio
              </Text>
            </Pressable>

            <Pressable
              onPress={() =>
                Alert.alert(
                  'Video Recording',
                  `Auto camera recording setting: ${
                    sosSettings.videoRecordingEnabled ? 'Enabled' : 'Disabled'
                  }. Note: Background/locked video capture is restricted by Android OS.`,
                  [
                    { text: 'OK' },
                    {
                      text: 'Configure',
                      onPress: () => {
                        setPDraft(emergencyProfile);
                        setActiveTab('settings');
                      },
                    },
                  ]
                )
              }
              style={[styles.mediaBtn, { backgroundColor: SOSColors.surface }]}>
              <Ionicons name="videocam-outline" size={18} color={SOSColors.text} />
              <Text style={[Typography.bodyMedium, { color: SOSColors.text }]}>
                Video
              </Text>
            </Pressable>
          </View>

          {/* Additional Emergency Categories (Scrollable 2-Column Grid) */}
          <View style={styles.extraSection}>
            <View style={styles.extraHeaderRow}>
              <Text style={[Typography.captionMedium, { color: SOSColors.textSecondary }]}>
                MORE EMERGENCY CATEGORIES
              </Text>
              <Text style={[Typography.small, { color: SOSColors.textSecondary }]}>
                Hold 1s to trigger
              </Text>
            </View>
            <View style={styles.extraGrid}>
              {EXTRA_GRID_CATEGORIES.map((cat, idx) => {
                const isHolding = holdTarget === cat.id;
                const isSelected = selectedCategory === cat.id;
                const isFullRow = idx === EXTRA_GRID_CATEGORIES.length - 1;
                return (
                  <Pressable
                    key={cat.id}
                    onPressIn={() => beginHold(cat.id)}
                    onPressOut={cancelHold}
                    style={[
                      isFullRow ? styles.extraCardFull : styles.extraCard,
                      {
                        backgroundColor: SOSColors.surface,
                        borderColor: isHolding
                          ? SOSColors.sosRedBright
                          : isSelected
                            ? cat.iconColor
                            : SOSColors.border,
                      },
                    ]}>
                    <Ionicons name={cat.icon} size={24} color={cat.iconColor} />
                    <View
                      style={
                        isFullRow ? { flex: 1 } : { alignItems: 'center', gap: 2 }
                      }>
                      <Text
                        style={[
                          Typography.bodyMedium,
                          {
                            color: SOSColors.text,
                            fontWeight: '700',
                            textAlign: isFullRow ? 'left' : 'center',
                          },
                        ]}
                        numberOfLines={2}>
                        {cat.label}
                      </Text>
                    </View>
                    <Text
                      style={[
                        Typography.small,
                        { color: SOSColors.textSecondary, letterSpacing: 0.5 },
                      ]}>
                      {isHolding
                        ? `${Math.round(holdProgress * 100)}%`
                        : 'HOLD 1s'}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          </View>
        </ScrollView>
      )}

      {/* === TAB 2: HISTORY === */}
      {activeTab === 'history' && (
        <View style={{ flex: 1 }}>
          <View style={styles.tabHeader}>
            <Text style={[Typography.h2, { color: SOSColors.text }]}>History</Text>
            {sosHistory.length > 0 && (
              <Pressable
                onPress={() =>
                  Alert.alert('Clear History', 'Delete all recorded SOS events?', [
                    { text: 'Cancel', style: 'cancel' },
                    {
                      text: 'Clear',
                      style: 'destructive',
                      onPress: () => void clearSosHistory(),
                    },
                  ])
                }>
                <Ionicons
                  name="trash-outline"
                  size={20}
                  color={SOSColors.sosRedBright}
                />
              </Pressable>
            )}
          </View>

          <ScrollView contentContainerStyle={styles.tabScroll}>
            {sosHistory.length === 0 ? (
              <View style={[styles.darkCard, { alignItems: 'center', padding: 28 }]}>
                <Ionicons
                  name="time-outline"
                  size={34}
                  color={SOSColors.textSecondary}
                />
                <Text style={[Typography.h3, { color: SOSColors.text }]}>
                  No SOS events recorded
                </Text>
                <Text
                  style={[
                    Typography.caption,
                    { color: SOSColors.textSecondary, textAlign: 'center' },
                  ]}>
                  Triggered or test SOS events and per-contact SMS statuses will
                  appear here.
                </Text>
              </View>
            ) : (
              sosHistory.map((ev) => {
                const meta =
                  SOS_CATEGORIES.find((c) => c.id === ev.category) ??
                  SOS_CATEGORIES[SOS_CATEGORIES.length - 1];
                return (
                  <View key={ev.id} style={styles.darkCard}>
                    <View style={styles.eventTop}>
                      <View style={[styles.catBadge, { backgroundColor: meta.color }]}>
                        <Ionicons name={meta.icon} size={13} color="#FFFFFF" />
                        <Text style={styles.catBadgeText}>{meta.name}</Text>
                      </View>
                      <Text
                        style={[
                          Typography.small,
                          {
                            color:
                              ev.deliveryStatus === 'delivered' ||
                              ev.deliveryStatus === 'sent'
                                ? '#22C55E'
                                : ev.deliveryStatus === 'failed'
                                  ? SOSColors.sosRedBright
                                  : SOSColors.warningAmber,
                            fontWeight: '700',
                          },
                        ]}>
                        {ev.isTest ? 'TEST • ' : ''}
                        {formatDeliveryLabel(ev.deliveryStatus).toUpperCase()}
                      </Text>
                    </View>

                    <Text style={[Typography.captionMedium, { color: SOSColors.text }]}>
                      {ev.id}
                    </Text>
                    <Text style={[Typography.small, { color: SOSColors.textSecondary }]}>
                      Time: {ev.timestamp.replace('T', ' ').slice(0, 19)} • Trigger:{' '}
                      {ev.triggerSource}
                    </Text>
                    <Text style={[Typography.small, { color: SOSColors.textSecondary }]}>
                      Audio: {ev.recordingStatus} • Video:{' '}
                      {ev.videoRecordingStatus ?? 'restricted'}
                    </Text>
                    <Text style={[Typography.small, { color: SOSColors.textSecondary }]}>
                      Location:{' '}
                      {ev.latitude !== undefined && ev.longitude !== undefined
                        ? `${ev.latitude.toFixed(5)}, ${ev.longitude.toFixed(5)}`
                        : ev.locationUnavailableReason ?? 'Unavailable'}
                    </Text>

                    {ev.contactDeliveries && ev.contactDeliveries.length > 0 && (
                      <View style={styles.deliveryList}>
                        {ev.contactDeliveries.map((cd, idx) => (
                          <View key={`${ev.id}-${idx}`} style={{ gap: 2 }}>
                            <View style={styles.deliveryRow}>
                              <Text
                                style={[Typography.small, { color: SOSColors.text, flex: 1 }]}>
                                {cd.contactName} ({cd.phoneNumber})
                              </Text>
                              <Text
                                style={[
                                  Typography.small,
                                  {
                                    color:
                                      cd.status === 'delivered' || cd.status === 'sent'
                                        ? '#22C55E'
                                        : cd.status === 'failed'
                                          ? SOSColors.sosRedBright
                                          : SOSColors.warningAmber,
                                  },
                                ]}>
                                {formatDeliveryLabel(cd.status)}
                              </Text>
                            </View>
                            {cd.detail ? (
                              <Text
                                style={[
                                  Typography.small,
                                  { color: SOSColors.textSecondary, fontSize: 11 },
                                ]}>
                                {cd.detail}
                              </Text>
                            ) : null}
                          </View>
                        ))}
                      </View>
                    )}

                    <View style={{ flexDirection: 'row', gap: 8, marginTop: 6 }}>
                      <Pressable
                        onPress={() =>
                          void Share.share({
                            title: 'CareShield AI SOS Event',
                            message: ev.customMessage ?? ev.id,
                          }).catch(() => {})
                        }
                        style={[
                          styles.modalBtn,
                          { backgroundColor: SOSColors.surfaceElevated },
                        ]}>
                        <Text style={[Typography.small, { color: SOSColors.text }]}>
                          Export
                        </Text>
                      </Pressable>
                      <Pressable
                        onPress={() => void deleteSosEvent(ev.id)}
                        style={[
                          styles.modalBtn,
                          { backgroundColor: SOSColors.sosRedDark },
                        ]}>
                        <Text style={[Typography.small, { color: '#FFFFFF' }]}>
                          Delete
                        </Text>
                      </Pressable>
                    </View>
                  </View>
                );
              })
            )}
          </ScrollView>
        </View>
      )}

      {/* === TAB 3: SETTINGS (Matches Reference Settings Screenshots) === */}
      {activeTab === 'settings' && (
        <View style={{ flex: 1 }}>
          <View style={styles.tabHeader}>
            <Text style={[Typography.h2, { color: SOSColors.text }]}>Settings</Text>
            <Pressable
              onPress={async () => {
                await saveEmergencyProfile(pDraft);
                Alert.alert('Saved', 'Emergency profile and settings saved.');
              }}
              style={styles.saveHeaderBtn}>
              <Ionicons name="save-outline" size={18} color="#F97316" />
              <Text style={[Typography.bodyMedium, { color: '#F97316', fontWeight: '700' }]}>
                Save
              </Text>
            </Pressable>
          </View>

          <ScrollView contentContainerStyle={styles.tabScroll}>
            {/* Emergency Profile */}
            <View style={styles.sectionLabelRow}>
              <Ionicons name="person" size={16} color="#F97316" />
              <Text style={[Typography.bodyMedium, { color: '#F97316', fontWeight: '700' }]}>
                Emergency Profile
              </Text>
            </View>
            <View style={styles.darkCard}>
              {(
                [
                  { key: 'displayName', label: 'Full Name', placeholder: 'Your full name' },
                  { key: 'emergencyPhone', label: 'Phone Number', placeholder: 'Your phone number' },
                  { key: 'bloodGroup', label: 'Blood Group', placeholder: 'e.g. B+' },
                  { key: 'allergies', label: 'Allergies', placeholder: 'Optional allergies' },
                  { key: 'medicalNotes', label: 'Medical Conditions (optional)', placeholder: 'Optional conditions' },
                  { key: 'emergencyInstructions', label: 'Emergency Instructions', placeholder: 'Optional instructions' },
                ] as { key: keyof EmergencyProfile; label: string; placeholder: string }[]
              ).map((f) => (
                <View key={f.key} style={{ gap: 4 }}>
                  <Text style={[Typography.small, { color: SOSColors.textSecondary }]}>
                    {f.label}
                  </Text>
                  <TextInput
                    value={pDraft[f.key] ?? ''}
                    onChangeText={(v) =>
                      setPDraft((prev) => ({ ...prev, [f.key]: v }))
                    }
                    placeholder={f.placeholder}
                    placeholderTextColor={SOSColors.textSecondary}
                    style={[
                      styles.darkInput,
                      { color: SOSColors.text, borderColor: SOSColors.border },
                    ]}
                  />
                </View>
              ))}
            </View>

            {/* Panic Mode / SOS Detection Settings */}
            <View style={styles.sectionLabelRow}>
              <Ionicons name="phone-portrait-outline" size={16} color="#F97316" />
              <Text style={[Typography.bodyMedium, { color: '#F97316', fontWeight: '700' }]}>
                SOS Detection Settings
              </Text>
            </View>
            <View style={styles.darkCard}>
              <Text style={[Typography.small, { color: SOSColors.warningAmber }]}>
                Automatic shake & fall detection is paused while configuring settings.
              </Text>

              <View style={styles.switchRow}>
                <View style={{ flex: 1 }}>
                  <Text style={[Typography.bodyMedium, { color: SOSColors.text }]}>
                    Shake Detection
                  </Text>
                  <Text style={[Typography.small, { color: SOSColors.textSecondary }]}>
                    Detect intentional shaking to start SOS countdown
                  </Text>
                </View>
                <Switch
                  value={sosSettings.shakeDetectionEnabled}
                  onValueChange={(v) =>
                    void applyDetectionConfig(
                      v,
                      sosSettings.fallDetectionEnabled,
                      sosSettings.shakeSensitivity,
                      sosSettings.cancellationCountdownSeconds
                    )
                  }
                  trackColor={{ true: '#F97316' }}
                />
              </View>

              <View style={styles.switchRow}>
                <View style={{ flex: 1 }}>
                  <Text style={[Typography.bodyMedium, { color: SOSColors.text }]}>
                    Phone Fall Detection (Experimental)
                  </Text>
                  <Text style={[Typography.small, { color: SOSColors.textSecondary }]}>
                    Free-fall, impact & stationary check. Requires real-device testing; not medically validated.
                  </Text>
                </View>
                <Switch
                  value={sosSettings.fallDetectionEnabled}
                  onValueChange={(v) =>
                    void applyDetectionConfig(
                      sosSettings.shakeDetectionEnabled,
                      v,
                      sosSettings.shakeSensitivity,
                      sosSettings.cancellationCountdownSeconds
                    )
                  }
                  trackColor={{ true: '#F97316' }}
                />
              </View>

              <View style={{ gap: 6 }}>
                <Text style={[Typography.bodyMedium, { color: SOSColors.text }]}>
                  Detection Sensitivity
                </Text>
                <View style={{ flexDirection: 'row', gap: 8 }}>
                  {(['low', 'medium', 'high'] as ShakeSensitivity[]).map((lvl) => {
                    const active = sosSettings.shakeSensitivity === lvl;
                    return (
                      <Pressable
                        key={lvl}
                        onPress={() => {
                          void updateSosSettings({ shakeSensitivity: lvl });
                          void updateNativeDetectionConfig(
                            sosSettings.shakeDetectionEnabled,
                            sosSettings.fallDetectionEnabled,
                            lvl,
                            sosSettings.cancellationCountdownSeconds
                          );
                        }}
                        style={[
                          styles.miniChip,
                          {
                            borderColor: active ? '#F97316' : SOSColors.border,
                            backgroundColor: active ? '#F97316' : 'transparent',
                          },
                        ]}>
                        <Text
                          style={[
                            Typography.small,
                            { color: '#FFFFFF', fontWeight: '700' },
                          ]}>
                          {lvl === 'medium' ? 'Med' : SHAKE_THRESHOLDS[lvl].label}
                        </Text>
                      </Pressable>
                    );
                  })}
                </View>
              </View>

              <Text style={[Typography.small, { color: SOSColors.textSecondary }]}>
                Foreground Service: {nativeStatus.running ? 'Active' : 'Stopped'} •
                Notifications:{' '}
                {nativeStatus.notificationPermissionGranted ? 'Granted' : 'Not granted'} •
                Battery:{' '}
                {nativeStatus.ignoringBatteryOptimizations ? 'Unrestricted' : 'Optimized'}
              </Text>

              <Pressable
                onPress={() => {
                  setShakeTestDetected(false);
                  setShakeTestActive((a) => !a);
                }}
                style={[
                  styles.subtleBtn,
                  { backgroundColor: SOSColors.surfaceElevated },
                ]}>
                <Text style={[Typography.small, { color: SOSColors.text }]}>
                  {shakeTestActive
                    ? 'Listening for Shake... (Tap to Stop)'
                    : shakeTestDetected
                      ? 'Shake Detected! Tap to Test Again'
                      : 'Run Safe Foreground Shake Test'}
                </Text>
              </Pressable>

              <Pressable
                onPress={() => void openBatterySettings()}
                style={[
                  styles.subtleBtn,
                  { backgroundColor: SOSColors.surfaceElevated },
                ]}>
                <Text style={[Typography.small, { color: SOSColors.textSecondary }]}>
                  Open Battery Optimization Settings
                </Text>
              </Pressable>

              <View style={styles.switchRow}>
                <View style={{ flex: 1 }}>
                  <Text style={[Typography.bodyMedium, { color: SOSColors.text }]}>
                    Auto Camera Recording
                  </Text>
                  <Text style={[Typography.small, { color: SOSColors.textSecondary }]}>
                    Attempt video when panic mode triggers
                  </Text>
                </View>
                <Switch
                  value={sosSettings.videoRecordingEnabled}
                  onValueChange={(v) =>
                    void updateSosSettings({ videoRecordingEnabled: v })
                  }
                  trackColor={{ true: '#F97316' }}
                />
              </View>

              <View style={styles.switchRow}>
                <View style={{ flex: 1 }}>
                  <Text style={[Typography.bodyMedium, { color: SOSColors.text }]}>
                    Auto Audio Recording
                  </Text>
                  <Text style={[Typography.small, { color: SOSColors.textSecondary }]}>
                    Attempt 5-second audio recording on SOS
                  </Text>
                </View>
                <Switch
                  value={sosSettings.audioRecordingEnabled}
                  onValueChange={(v) =>
                    void updateSosSettings({ audioRecordingEnabled: v })
                  }
                  trackColor={{ true: '#F97316' }}
                />
              </View>

              <View style={styles.switchRow}>
                <View style={{ flex: 1 }}>
                  <Text style={[Typography.bodyMedium, { color: SOSColors.text }]}>
                    Auto SMS to Contacts
                  </Text>
                  <Text style={[Typography.small, { color: SOSColors.textSecondary }]}>
                    Send SMS via SIM card when Safe Test Mode is OFF
                  </Text>
                </View>
                <Switch
                  value={sosSettings.autoSmsEnabled}
                  onValueChange={(v) => void handleToggleAutoSms(v)}
                  trackColor={{ true: '#F97316' }}
                />
              </View>

              <View style={styles.switchRow}>
                <View style={{ flex: 1 }}>
                  <Text style={[Typography.bodyMedium, { color: SOSColors.text }]}>
                    Safe Test Mode
                  </Text>
                  <Text style={[Typography.small, { color: SOSColors.textSecondary }]}>
                    Logs events locally without sending real SMS
                  </Text>
                </View>
                <Switch
                  value={sosSettings.testModeEnabled}
                  onValueChange={(v) =>
                    void updateSosSettings({ testModeEnabled: v })
                  }
                  trackColor={{ true: SOSColors.safeGreen }}
                />
              </View>

              <View style={styles.switchRow}>
                <View style={{ flex: 1 }}>
                  <Text style={[Typography.bodyMedium, { color: SOSColors.text }]}>
                    Start After Reboot
                  </Text>
                  <Text style={[Typography.small, { color: SOSColors.textSecondary }]}>
                    Restore shake monitoring on device restart
                  </Text>
                </View>
                <Switch
                  value={sosSettings.startAfterReboot}
                  onValueChange={async (v) => {
                    await updateSosSettings({ startAfterReboot: v });
                    await setNativeBootRecovery(v);
                  }}
                  trackColor={{ true: '#F97316' }}
                />
              </View>
            </View>

            {/* Preferences */}
            <View style={styles.sectionLabelRow}>
              <Ionicons name="options-outline" size={16} color="#F97316" />
              <Text style={[Typography.bodyMedium, { color: '#F97316', fontWeight: '700' }]}>
                Preferences
              </Text>
            </View>
            <View style={styles.darkCard}>
              <View style={styles.switchRow}>
                <View style={{ flex: 1 }}>
                  <Text style={[Typography.bodyMedium, { color: SOSColors.text }]}>
                    Share Live Location
                  </Text>
                  <Text style={[Typography.small, { color: SOSColors.textSecondary }]}>
                    Attach GPS coordinates during active SOS
                  </Text>
                </View>
                <Switch
                  value={sosSettings.locationSharingEnabled}
                  onValueChange={(v) =>
                    void updateSosSettings({ locationSharingEnabled: v })
                  }
                  trackColor={{ true: '#F97316' }}
                />
              </View>

              <View style={{ gap: 6 }}>
                <Text style={[Typography.small, { color: SOSColors.textSecondary }]}>
                  Cancellation Countdown
                </Text>
                <View style={{ flexDirection: 'row', gap: 8 }}>
                  {[3, 5, 10].map((sec) => {
                    const active = sosSettings.cancellationCountdownSeconds === sec;
                    return (
                      <Pressable
                        key={sec}
                        onPress={() => {
                          void updateSosSettings({
                            cancellationCountdownSeconds: sec,
                          });
                          void updateNativeDetectionConfig(
                            sosSettings.shakeDetectionEnabled,
                            sosSettings.fallDetectionEnabled,
                            sosSettings.shakeSensitivity,
                            sec
                          );
                        }}
                        style={[
                          styles.miniChip,
                          {
                            borderColor: active ? '#F97316' : SOSColors.border,
                            backgroundColor: active ? '#F97316' : 'transparent',
                          },
                        ]}>
                        <Text style={[Typography.small, { color: '#FFFFFF' }]}>
                          {sec}s
                        </Text>
                      </Pressable>
                    );
                  })}
                </View>
              </View>
            </View>

            {/* Emergency Contacts (up to 4) */}
            <View style={styles.contactsHeaderRow}>
              <View style={styles.sectionLabelRow}>
                <Ionicons name="people-outline" size={16} color="#F97316" />
                <Text
                  style={[
                    Typography.bodyMedium,
                    { color: '#F97316', fontWeight: '700' },
                  ]}>
                  Emergency Contacts ({contacts.length}/4)
                </Text>
              </View>
              {contacts.length < 4 && (
                <Pressable
                  onPress={() => openContactEditor()}
                  style={styles.addCircleBtn}>
                  <Ionicons name="add" size={20} color="#0F172A" />
                </Pressable>
              )}
            </View>

            {contacts.length === 0 ? (
              <View style={[styles.darkCard, { alignItems: 'center', padding: 20 }]}>
                <Text style={[Typography.bodyMedium, { color: SOSColors.textSecondary }]}>
                  No emergency contacts added yet
                </Text>
              </View>
            ) : (
              contacts.map((c) => (
                <View key={c.id} style={styles.contactRowCard}>
                  <View style={{ flex: 1 }}>
                    <Text style={[Typography.bodyMedium, { color: SOSColors.text }]}>
                      {c.name} ({c.relationship})
                    </Text>
                    <Text style={[Typography.caption, { color: SOSColors.textSecondary }]}>
                      {c.phoneNumber} • {c.preferredChannel.toUpperCase()}
                    </Text>
                  </View>
                  <Pressable
                    onPress={() => handleTestContactAlert(c)}
                    style={{ padding: 6 }}>
                    <Text style={[Typography.small, { color: SOSColors.warningAmber }]}>
                      Test
                    </Text>
                  </Pressable>
                  <Pressable
                    onPress={() => openContactEditor(c)}
                    style={{ padding: 6 }}>
                    <Ionicons
                      name="create-outline"
                      size={18}
                      color={SOSColors.textSecondary}
                    />
                  </Pressable>
                  <Switch
                    value={c.enabled}
                    onValueChange={() => void toggleContactEnabled(c.id)}
                    trackColor={{ true: '#F97316' }}
                  />
                </View>
              ))
            )}

            <Pressable
              onPress={() => router.back()}
              style={[
                styles.subtleBtn,
                { backgroundColor: SOSColors.surfaceElevated, marginTop: 4 },
              ]}>
              <Text style={[Typography.bodyMedium, { color: SOSColors.text }]}>
                Exit to CareShield AI
              </Text>
            </Pressable>
          </ScrollView>
        </View>
      )}

      {/* === BOTTOM 3-TAB BAR (Home / History / Settings) === */}
      <View
        style={[
          styles.bottomBar,
          {
            backgroundColor: SOSColors.surface,
            borderTopColor: SOSColors.border,
            paddingBottom: Math.max(insets.bottom, 10),
          },
        ]}>
        {(
          [
            { key: 'home', label: 'Home', icon: 'home-outline', activeIcon: 'home' },
            { key: 'history', label: 'History', icon: 'time-outline', activeIcon: 'time' },
            {
              key: 'settings',
              label: 'Settings',
              icon: 'settings-outline',
              activeIcon: 'settings',
            },
          ] as const
        ).map((tab) => {
          const active = activeTab === tab.key;
          return (
            <Pressable
              key={tab.key}
              onPress={() => {
                if (tab.key === 'settings') setPDraft(emergencyProfile);
                setActiveTab(tab.key);
              }}
              style={styles.bottomTabItem}>
              <View
                style={[
                  styles.bottomIconPill,
                  active && { backgroundColor: 'rgba(239, 68, 68, 0.2)' },
                ]}>
                <Ionicons
                  name={active ? tab.activeIcon : tab.icon}
                  size={20}
                  color={active ? SOSColors.sosRedBright : SOSColors.textSecondary}
                />
              </View>
              <Text
                style={[
                  Typography.small,
                  {
                    color: active ? SOSColors.text : SOSColors.textSecondary,
                    fontWeight: active ? '700' : '500',
                  },
                ]}>
                {tab.label}
              </Text>
            </Pressable>
          );
        })}
      </View>

      {/* Cancellation Countdown Modal */}
      <Modal visible={pendingTrigger !== null} transparent animationType="fade">
        <View style={styles.modalBackdrop}>
          <View style={[styles.countdownCard, { backgroundColor: SOSColors.surface }]}>
            {pendingTrigger && (() => {
              const catMeta =
                SOS_CATEGORIES.find((c) => c.id === pendingTrigger.category) ??
                SOS_CATEGORIES[SOS_CATEGORIES.length - 1];
              return (
                <View style={[styles.catBadge, { backgroundColor: catMeta.color }]}>
                  <Ionicons name={catMeta.icon} size={13} color="#FFFFFF" />
                  <Text style={styles.catBadgeText}>{catMeta.name}</Text>
                </View>
              );
            })()}
            <Text style={[Typography.h2, { color: SOSColors.text, textAlign: 'center' }]}>
              Possible emergency detected. SOS will be sent in {countdownLeft} seconds.
            </Text>
            <Text
              style={[
                Typography.caption,
                { color: SOSColors.textSecondary, textAlign: 'center' },
              ]}>
              {sosSettings.testModeEnabled
                ? 'Safe Test Mode: will log locally without sending real SMS.'
                : 'Preparing location, media attempt, and SMS delivery.'}
              {pendingTrigger?.source === 'fall'
                ? ' (Optional: picking up your phone may also cancel this fall alert.)'
                : ''}
            </Text>
            <View style={{ width: '100%', gap: 10 }}>
              <Pressable
                onPress={() => {
                  const wasNative = Boolean(pendingTrigger?.isNative);
                  setPendingTrigger(null);
                  if (wasNative) {
                    void cancelNativeActiveCountdown();
                  }
                }}
                style={[styles.cancelBtn, { backgroundColor: SOSColors.safeGreen }]}>
                <Text style={[Typography.h3, { color: '#FFFFFF' }]}>Cancel SOS</Text>
              </Pressable>
              <Pressable
                onPress={() => {
                  const trigger = pendingTrigger;
                  setPendingTrigger(null);
                  if (!trigger) return;
                  if (trigger.isNative) {
                    void sendNativeSosNow();
                  } else {
                    void executeSosWorkflow(trigger.category, trigger.source);
                  }
                }}
                style={[styles.cancelBtn, { backgroundColor: SOSColors.sosRedBright }]}>
                <Text style={[Typography.h3, { color: '#FFFFFF' }]}>Send SOS Now</Text>
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>

      {/* Trusted Contact Editor Modal */}
      <Modal visible={contactModalOpen} transparent animationType="slide">
        <View style={styles.modalBackdrop}>
          <View style={[styles.modalCard, { backgroundColor: SOSColors.surface }]}>
            <Text style={[Typography.h3, { color: SOSColors.text }]}>
              {editingContact ? 'Edit Emergency Contact' : 'Add Emergency Contact'}
            </Text>
            {[
              { label: 'Name', value: cName, setter: setCName, placeholder: 'Full name' },
              { label: 'Phone', value: cPhone, setter: setCPhone, placeholder: '+91...' },
              {
                label: 'Email (Optional)',
                value: cEmail,
                setter: setCEmail,
                placeholder: 'email@example.com',
              },
              {
                label: 'Relationship',
                value: cRelation,
                setter: setCRelation,
                placeholder: 'Family / Friend',
              },
            ].map((f) => (
              <TextInput
                key={f.label}
                value={f.value}
                onChangeText={f.setter}
                placeholder={f.placeholder}
                placeholderTextColor={SOSColors.textSecondary}
                style={[
                  styles.darkInput,
                  { color: SOSColors.text, borderColor: SOSColors.border },
                ]}
              />
            ))}
            <View style={{ flexDirection: 'row', gap: 8 }}>
              {(['sms', 'email', 'both'] as const).map((ch) => (
                <Pressable
                  key={ch}
                  onPress={() => setCChannel(ch)}
                  style={[
                    styles.miniChip,
                    {
                      borderColor:
                        cChannel === ch ? SOSColors.sosRed : SOSColors.border,
                      backgroundColor:
                        cChannel === ch
                          ? SOSColors.surfaceElevated
                          : 'transparent',
                    },
                  ]}>
                  <Text style={[Typography.small, { color: SOSColors.text }]}>
                    {ch.toUpperCase()}
                  </Text>
                </Pressable>
              ))}
            </View>
            <View style={styles.switchRow}>
              <Text style={[Typography.captionMedium, { color: SOSColors.text, flex: 1 }]}>
                Contact Verified
              </Text>
              <Switch
                value={cVerified}
                onValueChange={setCVerified}
                trackColor={{ true: SOSColors.safeGreen }}
              />
            </View>
            <View style={{ flexDirection: 'row', gap: 8 }}>
              {editingContact && (
                <Pressable
                  onPress={async () => {
                    await deleteContact(editingContact.id);
                    setContactModalOpen(false);
                  }}
                  style={[styles.modalBtn, { backgroundColor: SOSColors.sosRedDark }]}>
                  <Text style={[Typography.bodyMedium, { color: '#FFFFFF' }]}>
                    Delete
                  </Text>
                </Pressable>
              )}
              <Pressable
                onPress={() => setContactModalOpen(false)}
                style={[
                  styles.modalBtn,
                  { backgroundColor: SOSColors.surfaceElevated },
                ]}>
                <Text style={[Typography.bodyMedium, { color: SOSColors.text }]}>
                  Cancel
                </Text>
              </Pressable>
              <Pressable
                onPress={handleSaveContact}
                style={[styles.modalBtn, { backgroundColor: SOSColors.sosRed }]}>
                <Text style={[Typography.bodyMedium, { color: '#FFFFFF' }]}>Save</Text>
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  homeScroll: { padding: Spacing.base, gap: Spacing.md, paddingBottom: Spacing.xl },
  homeTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  safePill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderRadius: Radii.pill,
    borderWidth: 1.5,
  },
  shakePill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: Radii.pill,
  },
  locationLine: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  bannerBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
    padding: Spacing.md,
    borderRadius: Radii.md,
  },
  gridWrapper: {
    position: 'relative',
    justifyContent: 'center',
    alignItems: 'center',
  },
  quadGrid: {
    width: '100%',
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    rowGap: 12,
  },
  quadCard: {
    width: '48.2%',
    height: 184,
    borderRadius: Radii.lg,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  centerOverlay: {
    ...StyleSheet.absoluteFill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  centerSosOuter: {
    width: 138,
    height: 138,
    borderRadius: 69,
    borderWidth: 4,
    alignItems: 'center',
    justifyContent: 'center',
  },
  centerSosInner: {
    width: 122,
    height: 122,
    borderRadius: 61,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 2,
  },
  centerSosText: {
    color: '#FFFFFF',
    fontSize: 28,
    fontWeight: '800',
    letterSpacing: 1.5,
  },
  centerSosSub: {
    color: 'rgba(255,255,255,0.9)',
    fontSize: 11,
    fontWeight: '700',
  },
  mediaRow: { flexDirection: 'row', gap: 12 },
  mediaBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 14,
    borderRadius: Radii.md,
    borderWidth: 1,
    borderColor: SOSColors.border,
  },
  extraSection: {
    gap: Spacing.sm,
    marginTop: 4,
  },
  extraHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 2,
  },
  extraGrid: {
    width: '100%',
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    rowGap: 10,
  },
  extraCard: {
    width: '48.2%',
    minHeight: 112,
    borderRadius: Radii.lg,
    borderWidth: 1.5,
    paddingHorizontal: 10,
    paddingVertical: 12,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  extraCardFull: {
    width: '100%',
    minHeight: 68,
    borderRadius: Radii.lg,
    borderWidth: 1.5,
    paddingHorizontal: 16,
    paddingVertical: 12,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  tabHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: Spacing.base,
    paddingVertical: Spacing.md,
  },
  saveHeaderBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  tabScroll: { padding: Spacing.base, gap: Spacing.md, paddingBottom: Spacing.xxl },
  sectionLabelRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  darkCard: {
    backgroundColor: SOSColors.surface,
    borderRadius: Radii.lg,
    borderWidth: 1,
    borderColor: SOSColors.border,
    padding: Spacing.base,
    gap: Spacing.md,
  },
  darkInput: {
    minHeight: 44,
    borderWidth: 1,
    borderRadius: Radii.md,
    paddingHorizontal: Spacing.md,
    fontSize: 14,
  },
  switchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.md,
  },
  miniChip: {
    flex: 1,
    paddingVertical: 9,
    borderRadius: Radii.md,
    borderWidth: 1.5,
    alignItems: 'center',
  },
  subtleBtn: {
    paddingVertical: 11,
    borderRadius: Radii.md,
    alignItems: 'center',
  },
  contactsHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  addCircleBtn: {
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: '#F97316',
    alignItems: 'center',
    justifyContent: 'center',
  },
  contactRowCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
    backgroundColor: SOSColors.surface,
    borderRadius: Radii.md,
    borderWidth: 1,
    borderColor: SOSColors.border,
    padding: Spacing.md,
  },
  eventTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  catBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: Spacing.sm,
    paddingVertical: 4,
    borderRadius: Radii.pill,
  },
  catBadgeText: { color: '#FFFFFF', fontSize: 12, fontWeight: '700' },
  deliveryList: {
    gap: 4,
    paddingTop: 6,
    borderTopWidth: 1,
    borderTopColor: SOSColors.border,
  },
  deliveryRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  bottomBar: {
    flexDirection: 'row',
    borderTopWidth: 1,
    paddingTop: 8,
  },
  bottomTabItem: { flex: 1, alignItems: 'center', gap: 4 },
  bottomIconPill: {
    paddingHorizontal: 18,
    paddingVertical: 5,
    borderRadius: Radii.pill,
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.75)',
    justifyContent: 'center',
    padding: Spacing.xl,
  },
  countdownCard: {
    padding: Spacing.xl,
    borderRadius: Radii.lg,
    alignItems: 'center',
    gap: Spacing.md,
  },
  cancelBtn: {
    width: '100%',
    paddingVertical: Spacing.md,
    borderRadius: Radii.md,
    alignItems: 'center',
  },
  modalCard: {
    padding: Spacing.lg,
    borderRadius: Radii.lg,
    gap: Spacing.md,
  },
  modalBtn: {
    flex: 1,
    paddingVertical: 11,
    borderRadius: Radii.md,
    alignItems: 'center',
  },
});
