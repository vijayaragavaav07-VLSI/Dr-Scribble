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
        <Image
          source={require('../../assets/images/splash-icon.png')}
          style={splashStyles.logo}
          contentFit="contain"
        />
        <Text style={splashStyles.title}>CareShield AI</Text>
        <Text style={splashStyles.subtitle}>
          Smart Prescription & Family Health
        </Text>
        <ActivityIndicator
          size="small"
          color="#2DD4BF"
          style={{ marginTop: 18 }}
        />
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
  logo: {
    width: 112,
    height: 112,
    marginBottom: 16,
  },
  title: {
    color: '#FFFFFF',
    fontSize: 26,
    fontWeight: '700',
    letterSpacing: 0.4,
  },
  subtitle: {
    color: '#94A3B8',
    fontSize: 14,
    marginTop: 6,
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
