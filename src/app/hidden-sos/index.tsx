import { Ionicons } from '@expo/vector-icons';
import {
  RecordingPresets,
  requestRecordingPermissionsAsync,
  setAudioModeAsync,
  useAudioRecorder,
} from 'expo-audio';
import * as Location from 'expo-location';
import { useLocalSearchParams, useRouter } from 'expo-router';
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
  useWindowDimensions,
  View,
} from 'react-native';
import {
  SafeAreaView,
  useSafeAreaInsets,
} from 'react-native-safe-area-context';

import {
  cancelNativeActiveCountdown,
  checkNativeVoiceLanguageSupport,
  consumePendingNativeAutoTrigger,
  consumePendingNativeShake,
  getNativeLiveLocationStatus,
  getNativeSosStatus,
  getNativeVoiceSosStatus,
  openBatterySettings,
  openNativeVoiceLanguageSettings,
  requestAndroidLocationPermission,
  requestAndroidMicrophonePermission,
  requestAndroidNotificationPermission,
  requestAndroidSmsPermission,
  sendNativeSosNow,
  sendNativeSosSms,
  setNativeBootRecovery,
  setNativeConfiguringSettings,
  startNativeDetectionMonitoring,
  startNativeLiveLocationTracking,
  startNativeVoiceSosMonitoring,
  stopNativeLiveLocationTracking,
  stopNativeShakeMonitoring,
  stopNativeVoiceSosMonitoring,
  stopNativeVoiceSosTest,
  subscribeToNativeCountdownEvents,
  subscribeToNativeLiveLocationState,
  subscribeToNativeShake,
  subscribeToNativeVoiceSosState,
  subscribeToNativeVoiceTestProgress,
  subscribeToServiceState,
  testNativeVoiceSosRecognition,
  updateNativeDetectionConfig,
  updateNativeVoiceSosConfig,
} from '@/sos/native-sos-bridge';
import { dispatchEmergencyToFamilyConnect } from '@/family-connect/family-connect-service';
import { useAppState } from '@/hooks/use-app-state';
import { SHAKE_THRESHOLDS, SOS_CATEGORIES } from '@/sos/sos-constants';
import { buildSosAlertMessage } from '@/sos/sos-store';
import { useSOSState } from '@/sos/use-sos-state';
import {
  mapSpeechRecognizerError,
  type FriendlyVoiceError,
} from '@/sos/voice-error-mapper';
import {
  getVoiceLanguageOption,
  VOICE_LANGUAGE_OPTIONS,
} from '@/sos/voice-phrase-matcher';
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
      const lastKnown = await Location.getLastKnownPositionAsync({
        maxAge: 120000,
      });
      if (lastKnown) {
        return {
          latitude: lastKnown.coords.latitude,
          longitude: lastKnown.coords.longitude,
          accuracy: lastKnown.coords.accuracy ?? undefined,
        };
      }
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

const PRIMARY_SOS_CATEGORIES: {
  id: 'medical' | 'other';
  label: string;
  icon: keyof typeof Ionicons.glyphMap;
  iconColor: string;
}[] = [
  { id: 'medical', label: 'Medical', icon: 'medkit', iconColor: '#22C55E' },
  { id: 'other', label: 'Other Emergency', icon: 'help-buoy', iconColor: '#F59E0B' },
];

export default function HiddenSOSScreen() {
  const router = useRouter();
  const { settings } = useAppState();
  const params = useLocalSearchParams<{ trigger?: string; triggerTs?: string }>();
  const insets = useSafeAreaInsets();
  const { width: windowWidth, height: windowHeight } = useWindowDimensions();
  const isCompactScreen = windowWidth < 380 || windowHeight < 700;
  const centerSosSize = isCompactScreen ? 132 : 152;
  const centerSosInnerSize = centerSosSize - 18;
  const topCardMinHeight = isCompactScreen ? 124 : 142;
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

  // Live Location Sharing (synced with persistent native SOSLocationService)
  const [liveSosSession, setLiveSosSession] = useState<{
    eventId: string;
    category: SOSEmergencyCategory;
    startedAt: string;
    lastUpdatedAt: string;
    latitude?: number;
    longitude?: number;
    updatesSent: number;
    statusText: string;
  } | null>(null);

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
  const lastHandledVoiceTsRef = useRef<string>('');

  // Voice SOS state
  const [voicePhraseDraft, setVoicePhraseDraft] = useState(
    sosSettings.voiceSosPhrase || 'CareShield SOS'
  );
  const [voiceLanguageModalOpen, setVoiceLanguageModalOpen] = useState(false);
  const [voiceLanguageSupported, setVoiceLanguageSupported] = useState<boolean | null>(null);
  const [voiceTestRunning, setVoiceTestRunning] = useState(false);
  const [voiceTestStage, setVoiceTestStage] = useState<
    'idle' | 'initializing' | 'ready' | 'receiving_speech'
  >('idle');
  const [voiceTestLiveTranscript, setVoiceTestLiveTranscript] = useState<string>('');
  const [voiceTestTranscript, setVoiceTestTranscript] = useState<string | null>(null);
  const [voiceTestSuccess, setVoiceTestSuccess] = useState(false);
  const [voiceTestMatchedPhrase, setVoiceTestMatchedPhrase] = useState(false);
  const [voiceTestError, setVoiceTestError] = useState<FriendlyVoiceError | null>(null);

  // Isolated Safe SOS Simulation state (never touches real SMS, contacts, or history)
  const [simulationOpen, setSimulationOpen] = useState(false);
  const [simulationCountdown, setSimulationCountdown] = useState(10);

  const [voiceStatus, setVoiceStatus] = useState<{
    supported: boolean;
    recognitionAvailable: boolean;
    onDeviceAvailable: boolean;
    micPermissionGranted: boolean;
    running: boolean;
    listening: boolean;
    lastErrorCode?: number;
    status:
      | 'disabled'
      | 'permission_required'
      | 'active'
      | 'listening'
      | 'language_unavailable'
      | 'error'
      | 'unavailable';
  }>({
    supported: false,
    recognitionAvailable: false,
    onDeviceAvailable: false,
    micPermissionGranted: false,
    running: false,
    listening: false,
    lastErrorCode: 0,
    status: 'disabled',
  });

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

  const stopLiveLocationTracking = (reason?: string) => {
    void stopNativeLiveLocationTracking();
    setLiveSosSession(null);
    if (reason) {
      setLastResultBanner(reason);
    }
  };

  useEffect(() => {
    let active = true;
    const syncNativeLiveLocation = async () => {
      const st = await getNativeLiveLocationStatus();
      if (!active) return;
      if (st.running && st.eventId) {
        setLiveSosSession({
          eventId: st.eventId,
          category: selectedCategoryRef.current,
          startedAt: st.lastUpdatedAt ?? new Date().toISOString(),
          lastUpdatedAt: st.lastUpdatedAt ?? new Date().toISOString(),
          latitude: st.latitude ?? undefined,
          longitude: st.longitude ?? undefined,
          updatesSent: st.updatesSent,
          statusText: st.statusText,
        });
        if (st.latitude !== null && st.longitude !== null) {
          setLocationLabel(`${st.latitude.toFixed(4)}, ${st.longitude.toFixed(4)}`);
        }
      } else {
        setLiveSosSession(null);
      }
    };

    void syncNativeLiveLocation();
    const unsubLive = subscribeToNativeLiveLocationState((st) => {
      if (!active) return;
      if (st.running && st.eventId) {
        setLiveSosSession({
          eventId: st.eventId,
          category: selectedCategoryRef.current,
          startedAt: st.lastUpdatedAt ?? new Date().toISOString(),
          lastUpdatedAt: st.lastUpdatedAt ?? new Date().toISOString(),
          latitude: st.latitude ?? undefined,
          longitude: st.longitude ?? undefined,
          updatesSent: st.updatesSent,
          statusText: st.statusText,
        });
        if (st.latitude !== null && st.longitude !== null) {
          setLocationLabel(`${st.latitude.toFixed(4)}, ${st.longitude.toFixed(4)}`);
        }
      } else {
        setLiveSosSession(null);
      }
    });

    const appSub = AppState.addEventListener('change', (nextState) => {
      if (nextState === 'active') {
        void syncNativeLiveLocation();
      }
    });

    return () => {
      active = false;
      unsubLive();
      appSub.remove();
    };
  }, []);

  const startLiveLocationTracking = async (
    eventId: string,
    category: SOSEmergencyCategory,
    initialLoc: { latitude?: number; longitude?: number; reason?: string }
  ) => {
    if (!sosSettings.locationSharingEnabled || !sosSettings.liveLocationTrackingEnabled) {
      return;
    }

    const hasLocPerm = await requestAndroidLocationPermission();
    if (!hasLocPerm) {
      Alert.alert(
        'Location Permission Denied',
        'Live SOS location tracking requires location permission. You can enable it in Android Settings.'
      );
      setLastResultBanner(
        'Live location tracking skipped: location permission was denied.'
      );
      return;
    }

    await requestAndroidNotificationPermission();

    const smsTargets = contacts
      .filter(
        (c) =>
          c.enabled &&
          (c.preferredChannel === 'sms' || c.preferredChannel === 'both')
      )
      .map((c) => c.phoneNumber);

    const intervalSec = sosSettings.liveLocationIntervalSeconds || 120;
    const st = await startNativeLiveLocationTracking({
      eventId,
      intervalSeconds: intervalSec,
      testModeEnabled: sosSettings.testModeEnabled,
      autoSmsEnabled: sosSettings.autoSmsEnabled,
      senderName: emergencyProfile.displayName?.trim() || '',
      phoneNumbers: smsTargets,
      initialLat: initialLoc.latitude,
      initialLon: initialLoc.longitude,
    });

    setLiveSosSession({
      eventId: st.eventId ?? eventId,
      category,
      startedAt: st.lastUpdatedAt ?? new Date().toISOString(),
      lastUpdatedAt: st.lastUpdatedAt ?? new Date().toISOString(),
      latitude: st.latitude ?? initialLoc.latitude,
      longitude: st.longitude ?? initialLoc.longitude,
      updatesSent: st.updatesSent,
      statusText: st.statusText || 'Live GPS tracking active',
    });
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

      // Start SMS immediately in parallel with 5s audio attempt (never wait 5s for audio)
      const [smsResult, audioResult] = await Promise.all([
        dispatchSms(),
        attemptAudioRecording5s(),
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
        isTest: sosSettings.testModeEnabled,
        customMessage: alertMessage,
      };

      await addSosEvent(newEvent);

      // Non-blocking: also alert accepted Family Connect accounts with transcript, audio, and location
      void dispatchEmergencyToFamilyConnect({
        transcript: alertMessage,
        language: settings.language,
        messageType: audioResult.uri ? 'emergency_voice' : 'emergency_sos',
        audioUri: audioResult.uri,
        audioDurationMs: audioResult.uri ? 5000 : undefined,
        latitude: loc.latitude,
        longitude: loc.longitude,
      });

      if (sosSettings.locationSharingEnabled && sosSettings.liveLocationTrackingEnabled) {
        void startLiveLocationTracking(eventId, category, loc);
      }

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
    if (params.trigger !== 'voice') return;
    const token = params.triggerTs || 'voice-default';
    if (lastHandledVoiceTsRef.current === token) return;
    lastHandledVoiceTsRef.current = token;
    startCancellationCountdown(selectedCategoryRef.current, 'voice');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [params.trigger, params.triggerTs]);

  // Isolated Safe SOS Simulation timer (strictly UI-only; zero real SOS side effects)
  useEffect(() => {
    if (!simulationOpen || simulationCountdown <= 0) return;
    const timer = setTimeout(() => {
      setSimulationCountdown((c) => Math.max(0, c - 1));
    }, 1000);
    return () => clearTimeout(timer);
  }, [simulationOpen, simulationCountdown]);

  const handleToggleVoiceSos = async (enable: boolean) => {
    if (!enable) {
      const vst = await stopNativeVoiceSosMonitoring();
      setVoiceStatus(vst);
      await updateSosSettings({ voiceSosEnabled: false });
      return;
    }

    if (!voiceStatus.supported) {
      Alert.alert(
        'Android Build Required',
        'Voice SOS uses Android-native SpeechRecognizer and requires the installed Android APK.'
      );
      return;
    }

    if (!voiceStatus.recognitionAvailable) {
      Alert.alert(
        'Recognition Unavailable',
        'Speech recognition service is not available on this device. Check Google/Samsung Speech Services in Android Settings.'
      );
      return;
    }

    const micGranted = await requestAndroidMicrophonePermission();
    if (!micGranted) {
      const vst = await getNativeVoiceSosStatus();
      setVoiceStatus(vst);
      Alert.alert(
        'Microphone Permission Required',
        'Voice SOS cannot listen without microphone permission. Microphone monitoring remains off.'
      );
      return;
    }

    const notifGranted = await requestAndroidNotificationPermission();
    if (!notifGranted) {
      Alert.alert(
        'Notification Permission Required',
        'Android requires notification permission to show the persistent Voice SOS foreground service notification.'
      );
      return;
    }

    const phrase = voicePhraseDraft.trim() || 'CareShield SOS';
    const lang = sosSettings.voiceSosLanguage || 'en-IN';
    const vst = await startNativeVoiceSosMonitoring(phrase, lang);
    setVoiceStatus(vst);
    await updateSosSettings({
      voiceSosEnabled: vst.running,
      voiceSosPhrase: phrase,
      voiceSosLanguage: lang,
    });
  };

  const handleSaveVoiceConfig = async (
    nextPhrase: string,
    nextLang: string
  ) => {
    const clean = nextPhrase.trim() || 'CareShield SOS';
    setVoicePhraseDraft(clean);
    setVoiceTestError(null);
    await updateSosSettings({
      voiceSosPhrase: clean,
      voiceSosLanguage: nextLang,
    });
    const langCheck = await checkNativeVoiceLanguageSupport(nextLang);
    setVoiceLanguageSupported(langCheck.checked ? langCheck.available : null);
    if (sosSettings.voiceSosEnabled || voiceStatus.running) {
      const vst = await updateNativeVoiceSosConfig(clean, nextLang);
      setVoiceStatus(vst);
    }
  };

  const handleSelectVoiceLanguage = async (langCode: string) => {
    setVoiceLanguageModalOpen(false);
    const opt = getVoiceLanguageOption(langCode);
    const currentDefault = VOICE_LANGUAGE_OPTIONS.some(
      (l) => l.defaultPhrase.toLowerCase() === voicePhraseDraft.trim().toLowerCase()
    );
    const nextPhrase =
      !voicePhraseDraft.trim() || currentDefault
        ? opt.defaultPhrase
        : voicePhraseDraft;
    await handleSaveVoiceConfig(nextPhrase, langCode);
  };

  const handleTestVoiceRecognition = async () => {
    if (voiceTestRunning) return;
    setVoiceTestError(null);
    setVoiceTestTranscript(null);
    setVoiceTestSuccess(false);
    setVoiceTestMatchedPhrase(false);

    const micGranted = await requestAndroidMicrophonePermission();
    const refreshedStatus = await getNativeVoiceSosStatus();
    setVoiceStatus(refreshedStatus);

    if (!micGranted) {
      setVoiceTestError(
        mapSpeechRecognizerError(9, sosSettings.voiceSosLanguage || 'en-IN')
      );
      return;
    }

    const phrase = voicePhraseDraft.trim() || 'CareShield SOS';
    const lang = sosSettings.voiceSosLanguage || 'en-IN';
    setVoiceTestRunning(true);
    setVoiceTestStage('initializing');
    setVoiceTestLiveTranscript('');
    try {
      const res = await testNativeVoiceSosRecognition(phrase, lang);
      if (res.recognizedSpeech && res.transcript.trim().length > 0) {
        setVoiceTestSuccess(true);
        setVoiceTestMatchedPhrase(res.matched);
        setVoiceTestTranscript(res.transcript);
      } else if (res.errorCode === -2) {
        // User tapped Stop — leave state clean without error box
        setVoiceTestError(null);
      } else {
        const code = typeof res.errorCode === 'number' ? res.errorCode : 7;
        setVoiceTestError(mapSpeechRecognizerError(code, lang));
      }
    } finally {
      setVoiceTestRunning(false);
      setVoiceTestStage('idle');
    }
  };

  const handleStopVoiceTest = async () => {
    await stopNativeVoiceSosTest();
    setVoiceTestRunning(false);
    setVoiceTestStage('idle');
  };

  const handleFallbackToEnglishIndia = async () => {
    setVoiceTestError(null);
    await handleSaveVoiceConfig(voicePhraseDraft || 'CareShield SOS', 'en-IN');
    Alert.alert(
      'Switched to English (India)',
      'Voice recognition language was switched to English (India) because the selected language pack was unavailable.'
    );
  };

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
      const [st, vst] = await Promise.all([
        getNativeSosStatus(),
        getNativeVoiceSosStatus(),
      ]);
      if (mounted) {
        setNativeStatus(st);
        setVoiceStatus(vst);
      }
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
    const unsubVoiceState = subscribeToNativeVoiceSosState((payload) => {
      if (mounted) {
        setVoiceStatus((prev) => ({
          ...prev,
          status: payload.status,
          running: payload.running,
          listening: payload.listening,
          lastErrorCode: payload.errorCode ?? 0,
        }));
        if (
          payload.status === 'language_unavailable' ||
          payload.errorCode === 13 ||
          payload.errorCode === 12
        ) {
          void updateSosSettings({ voiceSosEnabled: false });
          setVoiceTestError(
            mapSpeechRecognizerError(
              payload.errorCode ?? 13,
              sosSettings.voiceSosLanguage || 'en-IN'
            )
          );
        }
      }
    });
    const unsubVoiceTest = subscribeToNativeVoiceTestProgress((payload) => {
      if (!mounted) return;
      if (
        payload.stage === 'initializing' ||
        payload.stage === 'ready' ||
        payload.stage === 'receiving_speech'
      ) {
        setVoiceTestStage(payload.stage);
      }
      if (payload.transcript) {
        setVoiceTestLiveTranscript(payload.transcript);
      }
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
      unsubVoiceState();
      unsubVoiceTest();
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
      'MamoriRx AI uses your phone SIM card (Android SmsManager) to send emergency SMS to your enabled trusted contacts when Safe Test Mode is OFF. Standard carrier SMS charges/plan apply.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Allow SMS',
          onPress: async () => {
            const granted = await requestAndroidSmsPermission();
            if (!granted) {
              Alert.alert(
                'SMS Permission Denied',
                'Without SMS permission, MamoriRx AI cannot send SOS SMS alerts.'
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

  const medicalCategory = PRIMARY_SOS_CATEGORIES[0];
  const otherCategory = PRIMARY_SOS_CATEGORIES[1];

  return (
    <SafeAreaView
      edges={['top', 'left', 'right']}
      style={[styles.container, { backgroundColor: SOSColors.background }]}>
      {/* === TAB 1: HOME (Previous Working SOS Layout) === */}
      {activeTab === 'home' && (
        <ScrollView
          contentContainerStyle={styles.homeScroll}
          showsVerticalScrollIndicator={false}>
          {/* Brand Header */}
          <View style={styles.brandHeaderRow}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
              <View style={styles.brandHeaderDot} />
              <Text
                style={[
                  Typography.small,
                  { color: '#2DD4BF', fontWeight: '700', letterSpacing: 1 },
                ]}>
                MAMORIRX AI · EMERGENCY HUB
              </Text>
            </View>
            <Pressable
              onPress={() => router.back()}
              hitSlop={8}
              style={styles.closeSosBtn}
              accessibilityLabel="Return to MamoriRx AI">
              <Ionicons name="close" size={18} color={SOSColors.textSecondary} />
            </Pressable>
          </View>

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

          {liveSosSession && (
            <View
              style={[
                styles.liveTrackingCard,
                {
                  backgroundColor: 'rgba(220, 38, 38, 0.14)',
                  borderColor: SOSColors.sosRedBright,
                },
              ]}>
              <View style={styles.liveTrackingHeader}>
                <View style={styles.liveDotRow}>
                  <View style={styles.liveDot} />
                  <Text
                    style={[
                      Typography.captionMedium,
                      { color: '#FCA5A5', fontWeight: '800', letterSpacing: 0.6 },
                    ]}>
                    LIVE LOCATION SHARING ACTIVE
                  </Text>
                </View>
                <Pressable
                  onPress={() =>
                    stopLiveLocationTracking(
                      `SOS ${liveSosSession.eventId} resolved. Live location tracking stopped.`
                    )
                  }
                  style={styles.stopLiveBtn}>
                  <Text style={[Typography.small, { color: '#FFFFFF', fontWeight: '700' }]}>
                    Resolve / Stop
                  </Text>
                </Pressable>
              </View>
              <Text style={[Typography.small, { color: SOSColors.text }]}>
                {liveSosSession.statusText}
              </Text>
              <Text style={[Typography.small, { color: SOSColors.textSecondary }]}>
                {liveSosSession.latitude !== undefined &&
                liveSosSession.longitude !== undefined
                  ? `GPS: ${liveSosSession.latitude.toFixed(5)}, ${liveSosSession.longitude.toFixed(5)}`
                  : 'GPS: Acquiring coordinates...'}{' '}
                • Updates: {liveSosSession.updatesSent} • Every{' '}
                {Math.round((sosSettings.liveLocationIntervalSeconds || 120) / 60)}m
              </Text>
            </View>
          )}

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

          {/* Balanced Triad Layout around Central Red SOS HOLD 1s Button */}
          <View style={styles.sosHubContainer}>
            {/* Top Row: Medical & Audio */}
            <View style={styles.topActionRow}>
              <Pressable
                onPressIn={() => beginHold(medicalCategory.id)}
                onPressOut={cancelHold}
                style={[
                  styles.hubCard,
                  {
                    minHeight: topCardMinHeight,
                    backgroundColor: SOSColors.surface,
                    borderColor:
                      holdTarget === medicalCategory.id
                        ? SOSColors.sosRedBright
                        : selectedCategory === medicalCategory.id
                          ? medicalCategory.iconColor
                          : SOSColors.border,
                  },
                ]}>
                <Ionicons
                  name={medicalCategory.icon}
                  size={30}
                  color={medicalCategory.iconColor}
                />
                <Text
                  style={[
                    Typography.h3,
                    { color: SOSColors.text, textAlign: 'center' },
                  ]}>
                  {medicalCategory.label}
                </Text>
                <Text
                  style={[
                    Typography.small,
                    { color: SOSColors.textSecondary, letterSpacing: 0.6 },
                  ]}>
                  {holdTarget === medicalCategory.id
                    ? `${Math.round(holdProgress * 100)}%`
                    : 'HOLD 1s'}
                </Text>
              </Pressable>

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
                style={[
                  styles.hubCard,
                  {
                    minHeight: topCardMinHeight,
                    backgroundColor: SOSColors.surface,
                    borderColor: sosSettings.audioRecordingEnabled
                      ? 'rgba(56, 189, 248, 0.45)'
                      : SOSColors.border,
                  },
                ]}>
                <Ionicons name="mic-outline" size={30} color="#38BDF8" />
                <Text
                  style={[
                    Typography.h3,
                    { color: SOSColors.text, textAlign: 'center' },
                  ]}>
                  Audio
                </Text>
                <Text
                  style={[
                    Typography.small,
                    { color: SOSColors.textSecondary, letterSpacing: 0.6 },
                  ]}>
                  {sosSettings.audioRecordingEnabled ? '5s ON' : '5s OFF'}
                </Text>
              </Pressable>
            </View>

            {/* Center: Red SOS HOLD 1s Button */}
            <View style={styles.centerSosStage}>
              <Pressable
                onPressIn={() => beginHold('center')}
                onPressOut={cancelHold}
                style={({ pressed }) => [
                  styles.centerSosOuter,
                  {
                    width: centerSosSize,
                    height: centerSosSize,
                    borderRadius: centerSosSize / 2,
                    borderColor: 'rgba(239, 68, 68, 0.55)',
                    backgroundColor: SOSColors.sosRedGlow,
                    transform: [{ scale: pressed ? 0.96 : 1 }],
                  },
                ]}>
                <View
                  style={[
                    styles.centerSosInner,
                    {
                      width: centerSosInnerSize,
                      height: centerSosInnerSize,
                      borderRadius: centerSosInnerSize / 2,
                      backgroundColor: SOSColors.sosRedBright,
                    },
                  ]}>
                  <Ionicons name="warning-outline" size={30} color="#FFFFFF" />
                  <Text style={styles.centerSosText}>SOS</Text>
                  <Text style={styles.centerSosSub}>
                    {holdTarget === 'center'
                      ? `HOLD ${Math.round(holdProgress * 100)}%`
                      : 'HOLD 1s'}
                  </Text>
                </View>
              </Pressable>
            </View>

            {/* Bottom: Other Emergency */}
            <Pressable
              onPressIn={() => beginHold(otherCategory.id)}
              onPressOut={cancelHold}
              style={[
                styles.bottomActionCard,
                {
                  backgroundColor: SOSColors.surface,
                  borderColor:
                    holdTarget === otherCategory.id
                      ? SOSColors.sosRedBright
                      : selectedCategory === otherCategory.id
                        ? otherCategory.iconColor
                        : SOSColors.border,
                },
              ]}>
              <Ionicons
                name={otherCategory.icon}
                size={28}
                color={otherCategory.iconColor}
              />
              <View style={{ flex: 1 }}>
                <Text style={[Typography.h3, { color: SOSColors.text }]}>
                  {otherCategory.label}
                </Text>
                <Text style={[Typography.small, { color: SOSColors.textSecondary }]}>
                  General urgent assistance
                </Text>
              </View>
              <Text
                style={[
                  Typography.small,
                  { color: SOSColors.textSecondary, letterSpacing: 0.6 },
                ]}>
                {holdTarget === otherCategory.id
                  ? `${Math.round(holdProgress * 100)}%`
                  : 'HOLD 1s'}
              </Text>
            </Pressable>
          </View>

          {/* Quick Healthcare Access */}
          <View style={styles.quickAccessStrip}>
            <Pressable
              onPress={() => router.push('/hospitals')}
              style={styles.quickAccessBtn}>
              <Ionicons name="medkit-outline" size={16} color="#2DD4BF" />
              <Text style={[Typography.small, { color: SOSColors.text }]}>
                Hospitals
              </Text>
            </Pressable>
            <Pressable
              onPress={() => router.push('/scanner')}
              style={styles.quickAccessBtn}>
              <Ionicons name="scan-outline" size={16} color="#2DD4BF" />
              <Text style={[Typography.small, { color: SOSColors.text }]}>
                Scanner
              </Text>
            </Pressable>
            <Pressable
              onPress={() => router.push('/(tabs)/tools')}
              style={styles.quickAccessBtn}>
              <Ionicons name="book-outline" size={16} color="#2DD4BF" />
              <Text style={[Typography.small, { color: SOSColors.text }]}>
                Med Guide
              </Text>
            </Pressable>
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
                      {ev.triggerSource === 'voice' ? 'Voice SOS' : ev.triggerSource}
                    </Text>
                    <Text style={[Typography.small, { color: SOSColors.textSecondary }]}>
                      Audio: {ev.recordingStatus}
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
                            title: 'MamoriRx AI SOS Event',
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
                    Share GPS Location in SOS
                  </Text>
                  <Text style={[Typography.small, { color: SOSColors.textSecondary }]}>
                    Include Google Maps link in SOS SMS alerts
                  </Text>
                </View>
                <Switch
                  value={sosSettings.locationSharingEnabled}
                  onValueChange={(v) => {
                    void updateSosSettings({ locationSharingEnabled: v });
                    if (!v && liveSosSession) {
                      stopLiveLocationTracking('Location sharing disabled.');
                    }
                  }}
                  trackColor={{ true: '#14B8A6' }}
                />
              </View>

              <View style={styles.switchRow}>
                <View style={{ flex: 1 }}>
                  <Text style={[Typography.bodyMedium, { color: SOSColors.text }]}>
                    Live Location Updates During SOS
                  </Text>
                  <Text style={[Typography.small, { color: SOSColors.textSecondary }]}>
                    Send periodic GPS SMS updates only while SOS is active
                  </Text>
                </View>
                <Switch
                  value={sosSettings.liveLocationTrackingEnabled}
                  onValueChange={(v) => {
                    void updateSosSettings({ liveLocationTrackingEnabled: v });
                    if (!v && liveSosSession) {
                      stopLiveLocationTracking('Live location updates turned off.');
                    }
                  }}
                  trackColor={{ true: '#14B8A6' }}
                />
              </View>

              {sosSettings.locationSharingEnabled &&
                sosSettings.liveLocationTrackingEnabled && (
                  <View style={{ gap: 6 }}>
                    <Text style={[Typography.small, { color: SOSColors.textSecondary }]}>
                      Live SMS Update Interval (stops when SOS is resolved)
                    </Text>
                    <View style={{ flexDirection: 'row', gap: 8 }}>
                      {([60, 120, 300] as const).map((sec) => {
                        const selected =
                          (sosSettings.liveLocationIntervalSeconds || 120) === sec;
                        return (
                          <Pressable
                            key={sec}
                            onPress={() =>
                              void updateSosSettings({
                                liveLocationIntervalSeconds: sec,
                              })
                            }
                            style={[
                              styles.miniChip,
                              {
                                borderColor: selected
                                  ? '#14B8A6'
                                  : SOSColors.border,
                                backgroundColor: selected
                                  ? 'rgba(20, 184, 166, 0.16)'
                                  : 'transparent',
                              },
                            ]}>
                            <Text style={[Typography.small, { color: SOSColors.text }]}>
                              {sec / 60} min
                            </Text>
                          </Pressable>
                        );
                      })}
                    </View>
                  </View>
                )}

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

            {/* Voice-Activated SOS (Simplified & Multilingual) */}
            <View style={styles.sectionLabelRow}>
              <Ionicons name="mic" size={16} color="#14B8A6" />
              <Text style={[Typography.bodyMedium, { color: '#14B8A6', fontWeight: '700' }]}>
                Voice SOS
              </Text>
            </View>
            {(() => {
              const activeLang = getVoiceLanguageOption(
                sosSettings.voiceSosLanguage || 'en-IN'
              );
              const effectiveStatus = voiceTestRunning
                ? 'listening'
                : voiceTestError?.code === 13 || voiceTestError?.code === 12
                  ? 'language_unavailable'
                  : voiceTestError
                    ? 'error'
                    : voiceStatus.status;

              const statusMap: Record<string, { label: string; color: string }> = {
                disabled: { label: 'Ready (Off)', color: SOSColors.textSecondary },
                permission_required: { label: 'Permission Required', color: SOSColors.warningAmber },
                active: { label: 'Ready', color: '#14B8A6' },
                listening: { label: 'Listening', color: '#22C55E' },
                language_unavailable: { label: 'Language unavailable', color: SOSColors.warningAmber },
                error: { label: 'Error', color: SOSColors.sosRedBright },
                unavailable: { label: 'Language unavailable', color: SOSColors.sosRedBright },
              };
              const stInfo = statusMap[effectiveStatus] ?? statusMap.disabled;

              return (
                <View style={[styles.darkCard, { borderColor: 'rgba(20, 184, 166, 0.45)' }]}>
                  {/* Voice SOS Toggle */}
                  <View style={styles.switchRow}>
                    <View style={{ flex: 1 }}>
                      <Text style={[Typography.bodyMedium, { color: SOSColors.text, fontWeight: '700' }]}>
                        Voice SOS
                      </Text>
                      <Text style={[Typography.small, { color: SOSColors.textSecondary }]}>
                        Speak your phrase to open the 10s SOS countdown
                      </Text>
                    </View>
                    <Switch
                      value={sosSettings.voiceSosEnabled}
                      onValueChange={(v) => void handleToggleVoiceSos(v)}
                      trackColor={{ true: '#14B8A6' }}
                    />
                  </View>

                  {/* Recognition Language Dropdown */}
                  <View style={{ gap: 6 }}>
                    <Text style={[Typography.small, { color: SOSColors.textSecondary }]}>
                      Recognition Language
                    </Text>
                    <Pressable
                      onPress={() => setVoiceLanguageModalOpen(true)}
                      style={[
                        styles.darkInput,
                        {
                          borderColor: SOSColors.border,
                          flexDirection: 'row',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                        },
                      ]}>
                      <Text style={[Typography.bodyMedium, { color: SOSColors.text }]}>
                        {activeLang.label}
                      </Text>
                      <Ionicons name="chevron-down" size={18} color="#2DD4BF" />
                    </Pressable>
                    {voiceLanguageSupported === false && (
                      <Text style={[Typography.small, { color: SOSColors.warningAmber }]}>
                        This language pack may need to be downloaded in Android Voice settings.
                      </Text>
                    )}
                  </View>

                  {/* Emergency Phrase Input + Language Sample Chips */}
                  <View style={{ gap: 6 }}>
                    <Text style={[Typography.small, { color: SOSColors.textSecondary }]}>
                      Emergency Phrase
                    </Text>
                    <TextInput
                      value={voicePhraseDraft}
                      onChangeText={setVoicePhraseDraft}
                      placeholder={activeLang.defaultPhrase}
                      placeholderTextColor={SOSColors.textSecondary}
                      style={[
                        styles.darkInput,
                        { color: SOSColors.text, borderColor: SOSColors.border },
                      ]}
                    />
                    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
                      {activeLang.samplePhrases.map((preset) => {
                        const active =
                          voicePhraseDraft.trim().toLowerCase() === preset.toLowerCase();
                        return (
                          <Pressable
                            key={preset}
                            onPress={() => setVoicePhraseDraft(preset)}
                            style={[
                              styles.voicePresetChip,
                              {
                                borderColor: active ? '#14B8A6' : SOSColors.border,
                                backgroundColor: active
                                  ? 'rgba(20, 184, 166, 0.18)'
                                  : 'transparent',
                              },
                            ]}>
                            <Text style={[Typography.small, { color: SOSColors.text }]}>
                              {preset}
                            </Text>
                          </Pressable>
                        );
                      })}
                    </View>
                  </View>

                  {/* Microphone Permission & Recognition Status */}
                  <View style={styles.voiceInfoGrid}>
                    <View style={styles.voiceInfoBox}>
                      <Text style={[Typography.small, { color: SOSColors.textSecondary }]}>
                        Microphone Permission
                      </Text>
                      <Text
                        style={[
                          Typography.captionMedium,
                          {
                            color: voiceStatus.micPermissionGranted
                              ? '#22C55E'
                              : SOSColors.warningAmber,
                            fontWeight: '700',
                          },
                        ]}>
                        {voiceStatus.micPermissionGranted ? 'Granted' : 'Required'}
                      </Text>
                    </View>
                    <View style={styles.voiceInfoBox}>
                      <Text style={[Typography.small, { color: SOSColors.textSecondary }]}>
                        Recognition Status
                      </Text>
                      <Text
                        style={[
                          Typography.captionMedium,
                          { color: stInfo.color, fontWeight: '700' },
                        ]}>
                        {stInfo.label}
                      </Text>
                    </View>
                  </View>

                  {/* Test My Voice Live Result / Friendly Error */}
                  {voiceTestRunning && (
                    <View style={styles.voiceListeningBox}>
                      <Ionicons name="mic" size={18} color="#22C55E" />
                      <View style={{ flex: 1, gap: 2 }}>
                        <Text style={[Typography.captionMedium, { color: '#22C55E', fontWeight: '700' }]}>
                          {voiceTestStage === 'receiving_speech'
                            ? `Receiving speech in ${activeLang.label}...`
                            : voiceTestStage === 'ready'
                              ? `Listening in ${activeLang.label}... Speak now.`
                              : 'Starting microphone recognizer...'}
                        </Text>
                        {voiceTestLiveTranscript ? (
                          <Text style={[Typography.small, { color: SOSColors.text }]}>
                            Hearing: &ldquo;{voiceTestLiveTranscript}&rdquo;
                          </Text>
                        ) : null}
                      </View>
                    </View>
                  )}

                  {voiceTestSuccess && voiceTestTranscript && (
                    <View style={styles.voiceSuccessBox}>
                      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                        <Ionicons name="checkmark-circle" size={18} color="#22C55E" />
                        <Text style={[Typography.captionMedium, { color: '#22C55E', fontWeight: '700' }]}>
                          Voice recognized successfully
                        </Text>
                      </View>
                      <Text style={[Typography.small, { color: SOSColors.text }]}>
                        Recognized: &ldquo;{voiceTestTranscript}&rdquo;
                      </Text>
                      <Text style={[Typography.small, { color: SOSColors.textSecondary }]}>
                        {voiceTestMatchedPhrase
                          ? `Matches your emergency phrase ("${voicePhraseDraft.trim() || 'CareShield SOS'}").`
                          : `Heard clearly! Say "${voicePhraseDraft.trim() || 'CareShield SOS'}" to match your trigger phrase.`}
                      </Text>
                    </View>
                  )}

                  {voiceTestError && (
                    <View style={styles.voiceErrorBox}>
                      <Text style={[Typography.captionMedium, { color: SOSColors.sosRedBright, fontWeight: '700' }]}>
                        {voiceTestError.title} (Android code {voiceTestError.code})
                      </Text>
                      <Text style={[Typography.small, { color: SOSColors.text }]}>
                        {voiceTestError.message}
                      </Text>
                      <Text style={[Typography.small, { color: SOSColors.textSecondary }]}>
                        Fix: {voiceTestError.suggestedFix}
                      </Text>
                      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 4 }}>
                        {voiceTestError.canRetry && (
                          <Pressable
                            onPress={() => void handleTestVoiceRecognition()}
                            style={[styles.voiceActionMiniBtn, { backgroundColor: '#14B8A6' }]}>
                            <Text style={[Typography.small, { color: '#070D1F', fontWeight: '700' }]}>
                              Retry
                            </Text>
                          </Pressable>
                        )}
                        {voiceTestError.canOpenLanguageSettings && (
                          <Pressable
                            onPress={() => void openNativeVoiceLanguageSettings()}
                            style={[styles.voiceActionMiniBtn, { backgroundColor: SOSColors.surfaceElevated, borderWidth: 1, borderColor: '#14B8A6' }]}>
                            <Text style={[Typography.small, { color: '#2DD4BF', fontWeight: '700' }]}>
                              Download Language Pack
                            </Text>
                          </Pressable>
                        )}
                        {voiceTestError.canFallbackToEnIn && (
                          <Pressable
                            onPress={() => void handleFallbackToEnglishIndia()}
                            style={[styles.voiceActionMiniBtn, { backgroundColor: SOSColors.surfaceElevated }]}>
                            <Text style={[Typography.small, { color: SOSColors.text, fontWeight: '700' }]}>
                              Use English (India)
                            </Text>
                          </Pressable>
                        )}
                      </View>
                    </View>
                  )}

                  {/* Compact Action Buttons */}
                  <View style={{ gap: 8 }}>
                    <View style={{ flexDirection: 'row', gap: 8 }}>
                      <Pressable
                        onPress={() => void handleTestVoiceRecognition()}
                        disabled={voiceTestRunning}
                        style={[
                          styles.subtleBtn,
                          {
                            flex: 1,
                            backgroundColor: 'rgba(20, 184, 166, 0.16)',
                            borderWidth: 1,
                            borderColor: '#14B8A6',
                            flexDirection: 'row',
                            justifyContent: 'center',
                            gap: 8,
                          },
                        ]}>
                        <Text style={[Typography.bodyMedium, { color: '#2DD4BF', fontWeight: '700' }]}>
                          {voiceTestRunning ? '🎤 Listening...' : '🎤 Test My Voice'}
                        </Text>
                      </Pressable>
                      {voiceTestRunning && (
                        <Pressable
                          onPress={() => void handleStopVoiceTest()}
                          style={[
                            styles.subtleBtn,
                            {
                              paddingHorizontal: 18,
                              backgroundColor: SOSColors.sosRedDark,
                            },
                          ]}>
                          <Text style={[Typography.bodyMedium, { color: '#FFFFFF', fontWeight: '700' }]}>
                            Stop
                          </Text>
                        </Pressable>
                      )}
                    </View>

                    <View style={{ flexDirection: 'row', gap: 8 }}>
                      <Pressable
                        onPress={() => {
                          setSimulationCountdown(10);
                          setSimulationOpen(true);
                        }}
                        style={[
                          styles.subtleBtn,
                          {
                            flex: 1,
                            backgroundColor: 'rgba(245, 158, 11, 0.14)',
                            borderWidth: 1,
                            borderColor: SOSColors.warningAmber,
                          },
                        ]}>
                        <Text style={[Typography.small, { color: SOSColors.warningAmber, fontWeight: '700' }]}>
                          🧪 Test SOS Safely
                        </Text>
                      </Pressable>

                      <Pressable
                        onPress={() => {
                          void handleSaveVoiceConfig(
                            voicePhraseDraft,
                            sosSettings.voiceSosLanguage || 'en-IN'
                          );
                          Alert.alert('Saved', 'Voice SOS settings saved.');
                        }}
                        style={[
                          styles.subtleBtn,
                          {
                            flex: 1,
                            backgroundColor: '#14B8A6',
                          },
                        ]}>
                        <Text style={[Typography.small, { color: '#070D1F', fontWeight: '700' }]}>
                          Save Settings
                        </Text>
                      </Pressable>
                    </View>
                  </View>

                  <Text style={[Typography.small, { color: SOSColors.textSecondary, lineHeight: 16 }]}>
                    Audio uses Android speech recognition and is never uploaded to Supabase. Detecting your phrase opens the 10-second SOS countdown—never sends SMS automatically.
                  </Text>
                </View>
              );
            })()}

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
                Exit to MamoriRx AI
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
                <View style={{ alignItems: 'center', gap: 6 }}>
                  <View style={[styles.catBadge, { backgroundColor: catMeta.color }]}>
                    <Ionicons name={catMeta.icon} size={13} color="#FFFFFF" />
                    <Text style={styles.catBadgeText}>{catMeta.name}</Text>
                  </View>
                  {pendingTrigger.source === 'voice' && (
                    <Text style={[Typography.small, { color: '#2DD4BF', fontWeight: '700' }]}>
                      Activated via Voice SOS
                    </Text>
                  )}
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
                  stopLiveLocationTracking();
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

      {/* Multilingual Recognition Language Picker Modal */}
      <Modal visible={voiceLanguageModalOpen} transparent animationType="fade">
        <View style={styles.modalBackdrop}>
          <View style={[styles.modalCard, { backgroundColor: SOSColors.surface, maxHeight: '78%' }]}>
            <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
              <Text style={[Typography.h3, { color: SOSColors.text }]}>
                Select Voice Language
              </Text>
              <Pressable onPress={() => setVoiceLanguageModalOpen(false)}>
                <Ionicons name="close" size={22} color={SOSColors.textSecondary} />
              </Pressable>
            </View>
            <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
              {VOICE_LANGUAGE_OPTIONS.map((opt) => {
                const selected = (sosSettings.voiceSosLanguage || 'en-IN') === opt.code;
                return (
                  <Pressable
                    key={opt.code}
                    onPress={() => void handleSelectVoiceLanguage(opt.code)}
                    style={[
                      styles.voiceLangOption,
                      {
                        borderColor: selected ? '#14B8A6' : SOSColors.border,
                        backgroundColor: selected
                          ? 'rgba(20, 184, 166, 0.16)'
                          : SOSColors.surfaceElevated,
                      },
                    ]}>
                    <View style={{ flex: 1 }}>
                      <Text style={[Typography.bodyMedium, { color: SOSColors.text, fontWeight: '700' }]}>
                        {opt.label}
                      </Text>
                      <Text style={[Typography.small, { color: SOSColors.textSecondary }]}>
                        {opt.nativeLabel} · e.g. &ldquo;{opt.defaultPhrase}&rdquo;
                      </Text>
                    </View>
                    {selected && (
                      <Ionicons name="checkmark-circle" size={20} color="#14B8A6" />
                    )}
                  </Pressable>
                );
              })}
            </ScrollView>
          </View>
        </View>
      </Modal>

      {/* Isolated Safe SOS Simulation Modal (Never sends SMS or touches real contacts/history) */}
      <Modal visible={simulationOpen} transparent animationType="fade">
        <View style={styles.modalBackdrop}>
          <View style={[styles.countdownCard, { backgroundColor: SOSColors.surface, borderWidth: 1.5, borderColor: SOSColors.warningAmber }]}>
            <View style={[styles.catBadge, { backgroundColor: SOSColors.warningAmber }]}>
              <Ionicons name="flask-outline" size={14} color="#070D1F" />
              <Text style={[styles.catBadgeText, { color: '#070D1F' }]}>
                TEST MODE · SAFE SIMULATION
              </Text>
            </View>

            <Text style={[Typography.h2, { color: SOSColors.text, textAlign: 'center' }]}>
              {simulationCountdown > 0
                ? `Simulated SOS Countdown: ${simulationCountdown}s`
                : 'Simulation Complete'}
            </Text>

            <Text style={[Typography.caption, { color: SOSColors.textSecondary, textAlign: 'center' }]}>
              {simulationCountdown > 0
                ? 'This is a safe preview. No SMS will be sent and your real emergency contacts are not accessed.'
                : 'No SMS was sent, no contacts were accessed, and no SOS history entry was created.'}
            </Text>

            <View style={[styles.simStepsBox, { backgroundColor: SOSColors.surfaceElevated }]}>
              <Text style={[Typography.small, { color: SOSColors.text, fontWeight: '700' }]}>
                What happens in a real SOS activation:
              </Text>
              <Text style={[Typography.small, { color: SOSColors.textSecondary }]}>
                1. Captures your current GPS coordinates (skipped in simulation)
              </Text>
              <Text style={[Typography.small, { color: SOSColors.textSecondary }]}>
                2. Sends SMS to enabled trusted contacts via SIM (not sent here)
              </Text>
              <Text style={[Typography.small, { color: SOSColors.textSecondary }]}>
                3. Attempts a 5-second safety audio clip (not recorded here)
              </Text>
              <Text style={[Typography.small, { color: SOSColors.textSecondary }]}>
                4. Saves event status to SOS History (not logged here)
              </Text>
            </View>

            <Pressable
              onPress={() => setSimulationOpen(false)}
              style={[
                styles.cancelBtn,
                {
                  backgroundColor:
                    simulationCountdown > 0 ? SOSColors.safeGreen : '#14B8A6',
                },
              ]}>
              <Text
                style={[
                  Typography.h3,
                  { color: simulationCountdown > 0 ? '#FFFFFF' : '#070D1F' },
                ]}>
                {simulationCountdown > 0 ? 'Cancel Simulation' : 'Close Simulation'}
              </Text>
            </Pressable>
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  homeScroll: { padding: Spacing.base, gap: Spacing.md, paddingBottom: Spacing.xl },
  brandHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  brandHeaderDot: {
    width: 7,
    height: 7,
    borderRadius: 3.5,
    backgroundColor: '#14B8A6',
  },
  closeSosBtn: {
    width: 32,
    height: 32,
    borderRadius: Radii.md,
    backgroundColor: SOSColors.surface,
    borderWidth: 1,
    borderColor: SOSColors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  quickAccessStrip: {
    flexDirection: 'row',
    gap: Spacing.sm,
    marginTop: 2,
  },
  quickAccessBtn: {
    flex: 1,
    minHeight: 40,
    borderRadius: Radii.md,
    backgroundColor: SOSColors.surface,
    borderWidth: 1,
    borderColor: SOSColors.border,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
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
  liveTrackingCard: {
    padding: Spacing.md,
    borderRadius: Radii.lg,
    borderWidth: 1.5,
    gap: 6,
  },
  liveTrackingHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  liveDotRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    flex: 1,
  },
  liveDot: {
    width: 10,
    height: 10,
    borderRadius: 5,
    backgroundColor: '#EF4444',
  },
  stopLiveBtn: {
    backgroundColor: SOSColors.sosRedBright,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: Radii.pill,
  },
  sosHubContainer: {
    width: '100%',
    gap: Spacing.md,
    paddingTop: Spacing.xs,
  },
  topActionRow: {
    width: '100%',
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: Spacing.md,
  },
  hubCard: {
    flex: 1,
    borderRadius: Radii.lg,
    borderWidth: 1.5,
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.base,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  centerSosStage: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: Spacing.xs,
  },
  centerSosOuter: {
    borderWidth: 4,
    alignItems: 'center',
    justifyContent: 'center',
  },
  centerSosInner: {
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
  bottomActionCard: {
    width: '100%',
    minHeight: 78,
    borderRadius: Radii.lg,
    borderWidth: 1.5,
    paddingHorizontal: Spacing.lg,
    paddingVertical: Spacing.md,
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.md,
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
  voiceStatusRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  voiceStatusPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: Radii.pill,
    borderWidth: 1,
  },
  voiceSaveBtn: {
    paddingHorizontal: 14,
    borderRadius: Radii.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
  voicePresetChip: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: Radii.pill,
    borderWidth: 1,
  },
  voiceInfoGrid: {
    flexDirection: 'row',
    gap: 8,
  },
  voiceInfoBox: {
    flex: 1,
    padding: 10,
    borderRadius: Radii.md,
    backgroundColor: SOSColors.surfaceElevated,
    gap: 2,
  },
  voiceListeningBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    padding: 10,
    borderRadius: Radii.md,
    backgroundColor: 'rgba(34, 197, 94, 0.14)',
    borderWidth: 1,
    borderColor: '#22C55E',
  },
  voiceSuccessBox: {
    padding: 10,
    borderRadius: Radii.md,
    backgroundColor: 'rgba(34, 197, 94, 0.12)',
    borderWidth: 1,
    borderColor: '#22C55E',
    gap: 4,
  },
  voiceErrorBox: {
    padding: 10,
    borderRadius: Radii.md,
    backgroundColor: 'rgba(239, 68, 68, 0.12)',
    borderWidth: 1,
    borderColor: SOSColors.sosRedBright,
    gap: 4,
  },
  voiceActionMiniBtn: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: Radii.md,
  },
  voiceLangOption: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    padding: 12,
    borderRadius: Radii.md,
    borderWidth: 1.5,
  },
  simStepsBox: {
    width: '100%',
    padding: 12,
    borderRadius: Radii.md,
    gap: 5,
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
