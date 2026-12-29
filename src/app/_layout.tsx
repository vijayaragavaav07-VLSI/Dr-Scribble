import { Image } from 'expo-image';
import { DarkTheme, DefaultTheme, ThemeProvider, Stack, useRouter, useSegments } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';

import { FloatingMedicineChatbox } from '@/components/ai/FloatingMedicineChatbox';
import { FamilyProvider } from '@/family/use-family-state';
import { ReminderProvider } from '@/family/use-reminder-state';
import { AppStateProvider, useAppState } from '@/hooks/use-app-state';
import { useAppTheme } from '@/hooks/use-app-theme';
import { SOSProvider } from '@/sos/use-sos-state';

SplashScreen.preventAutoHideAsync();

function RootNavigator() {
  const { isDark } = useAppTheme();
  const { isHydrated, hasCompletedOnboarding } = useAppState();
  const segments = useSegments();
  const router = useRouter();

  useEffect(() => {
    if (isHydrated) {
      void SplashScreen.hideAsync().catch(() => {});
    }
  }, [isHydrated]);

  useEffect(() => {
    if (!isHydrated) return;
    const inOnboarding = segments[0] === 'onboarding';
    if (!hasCompletedOnboarding && !inOnboarding) {
      router.replace('/onboarding');
    }
  }, [isHydrated, hasCompletedOnboarding, segments, router]);

  if (!isHydrated) {
    return (
      <View style={splashStyles.container}>
        <StatusBar style="light" />
        <View style={splashStyles.logoGlow}>
          <Image
            source={require('../../assets/images/splash-icon.png')}
            style={splashStyles.logo}
            contentFit="contain"
          />
        </View>
        <Text style={splashStyles.title}>CareShield AI</Text>
        <Text style={splashStyles.subtitle}>
          Smart Prescription & Family Health
        </Text>
        <View style={splashStyles.loadingPill}>
          <ActivityIndicator size="small" color="#2DD4BF" />
          <Text style={splashStyles.loadingText}>Securing workspace...</Text>
        </View>
      </View>
    );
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
      </Stack>
      <FloatingMedicineChatbox />
    </ThemeProvider>
  );
}

const splashStyles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#020B26',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
  },
  logoGlow: {
    width: 132,
    height: 132,
    borderRadius: 66,
    backgroundColor: 'rgba(13, 148, 136, 0.14)',
    borderWidth: 1,
    borderColor: 'rgba(45, 212, 191, 0.35)',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 20,
    shadowColor: '#14B8A6',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.3,
    shadowRadius: 16,
    elevation: 8,
  },
  logo: {
    width: 112,
    height: 112,
  },
  title: {
    color: '#FFFFFF',
    fontSize: 28,
    fontWeight: '700',
    letterSpacing: 0.4,
  },
  subtitle: {
    color: '#94A3B8',
    fontSize: 14,
    marginTop: 6,
  },
  loadingPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginTop: 22,
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderRadius: 999,
    backgroundColor: 'rgba(15, 23, 42, 0.72)',
    borderWidth: 1,
    borderColor: 'rgba(45, 212, 191, 0.25)',
  },
  loadingText: {
    color: '#CBD5E1',
    fontSize: 12,
    fontWeight: '600',
  },
});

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
