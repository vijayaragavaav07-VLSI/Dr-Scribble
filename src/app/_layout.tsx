import { DarkTheme, DefaultTheme, ThemeProvider, Stack, useRouter, useSegments } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useRef } from 'react';
import { AppState, Platform, Vibration } from 'react-native';

import { FloatingMedicineChatbox } from '@/components/ai/FloatingMedicineChatbox';
import { LaunchSplashScreen } from '@/components/ui/LaunchSplashScreen';
import { FamilyConnectRealtimeBridge } from '@/family-connect/FamilyConnectRealtimeBridge';
import { FamilyProvider } from '@/family/use-family-state';
import { ReminderProvider } from '@/family/use-reminder-state';
import { AppStateProvider, useAppState } from '@/hooks/use-app-state';
import { useAppTheme } from '@/hooks/use-app-theme';
import {
  consumePendingNativeVoiceTrigger,
  pauseNativeVoiceSosMonitoring,
  resumeNativeVoiceSosMonitoring,
  subscribeToNativeVoiceSosDetected,
} from '@/sos/native-sos-bridge';
import { SOSProvider, useSOSState } from '@/sos/use-sos-state';

SplashScreen.preventAutoHideAsync();

function VoiceSosBridgeListener() {
  const { isAiChatOpen } = useAppState();
  const { sosSettings } = useSOSState();
  const segments = useSegments();
  const router = useRouter();
  const lastVoiceTriggerAtRef = useRef<number>(0);

  const segmentList = segments as string[];
  const inSosFlow = segmentList[0] === 'hidden-sos';

  // Pause voice recognition while AI chat or SOS screen is active to prevent self-triggers
  useEffect(() => {
    if (!sosSettings.voiceSosEnabled) return;
    if (isAiChatOpen || inSosFlow) {
      void pauseNativeVoiceSosMonitoring();
    } else {
      void resumeNativeVoiceSosMonitoring();
    }
  }, [sosSettings.voiceSosEnabled, isAiChatOpen, inSosFlow]);

  useEffect(() => {
    if (!sosSettings.voiceSosEnabled || !sosSettings.sosEnabled) return;

    const handleTrigger = (ts: number) => {
      const now = Date.now();
      if (isAiChatOpen || inSosFlow) return;
      if (now - lastVoiceTriggerAtRef.current < 8000) return;
      lastVoiceTriggerAtRef.current = now;

      if (Platform.OS !== 'web') {
        try {
          Vibration.vibrate(35);
        } catch {
          // Ignore devices without vibrator
        }
      }
      router.push({
        pathname: '/hidden-sos',
        params: { trigger: 'voice', triggerTs: String(ts) },
      });
    };

    const checkPending = async () => {
      const pending = await consumePendingNativeVoiceTrigger();
      if (pending) {
        handleTrigger(pending.timestamp);
      }
    };

    void checkPending();
    const unsub = subscribeToNativeVoiceSosDetected((payload) => {
      handleTrigger(payload.timestamp);
    });
    const appSub = AppState.addEventListener('change', (nextState) => {
      if (nextState === 'active') {
        void checkPending();
      }
    });

    return () => {
      unsub();
      appSub.remove();
    };
  }, [
    sosSettings.voiceSosEnabled,
    sosSettings.sosEnabled,
    isAiChatOpen,
    inSosFlow,
    router,
  ]);

  return null;
}

function RootNavigator() {
  const { isDark } = useAppTheme();
  const { isHydrated, hasCompletedOnboarding } = useAppState();
  const segments = useSegments();
  const router = useRouter();

  useEffect(() => {
    void SplashScreen.hideAsync().catch(() => {});
  }, []);

  useEffect(() => {
    if (!isHydrated) return;
    const inOnboarding = segments[0] === 'onboarding';
    if (!hasCompletedOnboarding && !inOnboarding) {
      router.replace('/onboarding');
    }
  }, [isHydrated, hasCompletedOnboarding, segments, router]);

  if (!isHydrated) {
    return <LaunchSplashScreen />;
  }

  return (
    <ThemeProvider value={isDark ? DarkTheme : DefaultTheme}>
      <StatusBar style={isDark ? 'light' : 'dark'} />
      <Stack
        screenOptions={{
          headerShown: false,
          animation: 'fade_from_bottom',
        }}>
        <Stack.Screen name="(tabs)" />
        <Stack.Screen name="onboarding/index" />
        <Stack.Screen name="auth/index" />
        <Stack.Screen
          name="scanner/index"
          options={{ presentation: 'fullScreenModal' }}
        />
        <Stack.Screen name="medicine/[id]" />
        <Stack.Screen
          name="hidden-sos/index"
          options={{ presentation: 'fullScreenModal', animation: 'fade' }}
        />
        <Stack.Screen name="sos-history/index" />
        <Stack.Screen name="family/index" />
        <Stack.Screen name="family/[id]" />
        <Stack.Screen name="temperature/index" />
        <Stack.Screen name="hospitals/index" />
        <Stack.Screen name="health/index" />
        <Stack.Screen name="family-connect/index" />
        <Stack.Screen name="family-connect/message/[id]" />
      </Stack>
      <FamilyConnectRealtimeBridge />
      <VoiceSosBridgeListener />
      <FloatingMedicineChatbox />
    </ThemeProvider>
  );
}

export default function RootLayout() {
  return (
    <AppStateProvider>
      <FamilyProvider>
        <ReminderProvider>
          <SOSProvider>
            <RootNavigator />
          </SOSProvider>
        </ReminderProvider>
      </FamilyProvider>
    </AppStateProvider>
  );
}
