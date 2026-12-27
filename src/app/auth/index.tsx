import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import React, { useState } from 'react';
import {
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { getSupabaseClient } from '@/backend/supabase-client';
import { Button } from '@/components/ui/Button';
import { DisclaimerBanner } from '@/components/ui/DisclaimerBanner';
import { useAppState } from '@/hooks/use-app-state';
import { useAppTheme } from '@/hooks/use-app-theme';
import { Radii, Spacing, Typography } from '@/theme';

export default function AuthScreen() {
  const { colors } = useAppTheme();
  const { strings, setUser, completeOnboarding } = useAppState();
  const router = useRouter();

  const [mode, setMode] = useState<'signin' | 'signup'>('signin');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [infoMessage, setInfoMessage] = useState('');
  const [loading, setLoading] = useState(false);

  const handleSubmit = async () => {
    setError('');
    setInfoMessage('');
    const trimmedEmail = email.trim().toLowerCase();
    if (!trimmedEmail || !trimmedEmail.includes('@')) {
      setError('Please enter a valid email address.');
      return;
    }
    if (password.length < 6) {
      setError('Password must be at least 6 characters.');
      return;
    }
    if (mode === 'signup' && !name.trim()) {
      setError('Please enter your full name.');
      return;
    }

    const supabase = getSupabaseClient();
    if (!supabase) {
      setError(
        'Supabase is not configured. Use Local Mode or configure EXPO_PUBLIC_SUPABASE_URL.'
      );
      return;
    }

    setLoading(true);
    try {
      if (mode === 'signup') {
        const { data, error: signUpError } = await supabase.auth.signUp({
          email: trimmedEmail,
          password,
          options: {
            data: { full_name: name.trim() },
          },
        });
        if (signUpError) {
          setError(signUpError.message);
          return;
        }
        if (!data.session) {
          setInfoMessage(
            'Account created! Please check your email to confirm your address, then sign in.'
          );
          setMode('signin');
          return;
        }
        await setUser({
          id: data.user?.id ?? `sb-${Date.now()}`,
          name:
            (data.user?.user_metadata?.full_name as string | undefined) ||
            name.trim(),
          email: data.user?.email ?? trimmedEmail,
          isGuest: false,
        });
      } else {
        const { data, error: signInError } =
          await supabase.auth.signInWithPassword({
            email: trimmedEmail,
            password,
          });
        if (signInError) {
          setError(signInError.message);
          return;
        }
        const metaName = data.user?.user_metadata?.full_name as
          | string
          | undefined;
        await setUser({
          id: data.user.id,
          name: metaName?.trim() || trimmedEmail.split('@')[0],
          email: data.user.email ?? trimmedEmail,
          isGuest: false,
        });
      }

      await completeOnboarding();
      router.replace('/(tabs)');
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Unable to reach authentication server.'
      );
    } finally {
      setLoading(false);
    }
  };

  const handleGuestMode = async () => {
    const supabase = getSupabaseClient();
    if (supabase) {
      await supabase.auth.signOut().catch(() => {});
    }
    await setUser({
      id: 'local-guest',
      name: strings.home.guestName,
      email: 'local@careshield.device',
      isGuest: true,
    });
    await completeOnboarding();
    router.replace('/(tabs)');
  };

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: colors.background }]}>
      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView
          contentContainerStyle={styles.scroll}
          keyboardShouldPersistTaps="handled">
          <View style={styles.header}>
            <View style={[styles.logoBox, { backgroundColor: colors.primarySoft }]}>
              <Ionicons name="medical" size={32} color={colors.primary} />
            </View>
            <Text style={[Typography.h1, { color: colors.text }]}>
              CareShield AI
            </Text>
            <Text
              style={[
                Typography.caption,
                { color: colors.textSecondary, textAlign: 'center' },
              ]}>
              {strings.tagline}
            </Text>
          </View>

          <View style={[styles.tabRow, { backgroundColor: colors.surfaceSecondary }]}>
            {(['signin', 'signup'] as const).map((tab) => {
              const active = mode === tab;
              return (
                <Pressable
                  key={tab}
                  onPress={() => {
                    setMode(tab);
                    setError('');
                    setInfoMessage('');
                  }}
                  style={[
                    styles.tabBtn,
                    active && { backgroundColor: colors.surface },
                  ]}>
                  <Text
                    style={[
                      Typography.bodyMedium,
                      { color: active ? colors.text : colors.textSecondary },
                    ]}>
                    {tab === 'signin' ? strings.auth.signIn : strings.auth.createAccount}
                  </Text>
                </Pressable>
              );
            })}
          </View>

          <View style={styles.form}>
            {mode === 'signup' && (
              <View style={styles.field}>
                <Text style={[Typography.captionMedium, { color: colors.text }]}>
                  {strings.auth.fullName}
                </Text>
                <TextInput
                  value={name}
                  onChangeText={setName}
                  placeholder="Dr. / Patient Name"
                  placeholderTextColor={colors.textMuted}
                  style={[
                    styles.input,
                    {
                      backgroundColor: colors.surface,
                      borderColor: colors.border,
                      color: colors.text,
                    },
                  ]}
                />
              </View>
            )}

            <View style={styles.field}>
              <Text style={[Typography.captionMedium, { color: colors.text }]}>
                {strings.auth.email}
              </Text>
              <TextInput
                value={email}
                onChangeText={setEmail}
                autoCapitalize="none"
                keyboardType="email-address"
                placeholder="you@example.com"
                placeholderTextColor={colors.textMuted}
                style={[
                  styles.input,
                  {
                    backgroundColor: colors.surface,
                    borderColor: colors.border,
                    color: colors.text,
                  },
                ]}
              />
            </View>

            <View style={styles.field}>
              <Text style={[Typography.captionMedium, { color: colors.text }]}>
                {strings.auth.password}
              </Text>
              <TextInput
                value={password}
                onChangeText={setPassword}
                secureTextEntry
                placeholder="••••••••"
                placeholderTextColor={colors.textMuted}
                style={[
                  styles.input,
                  {
                    backgroundColor: colors.surface,
                    borderColor: colors.border,
                    color: colors.text,
                  },
                ]}
              />
            </View>

            {error ? (
              <Text style={[Typography.caption, { color: colors.error }]}>{error}</Text>
            ) : null}

            {infoMessage ? (
              <DisclaimerBanner text={infoMessage} />
            ) : null}

            <Button
              title={mode === 'signin' ? strings.auth.signIn : strings.auth.createAccount}
              onPress={handleSubmit}
              loading={loading}
              style={{ marginTop: Spacing.xs }}
            />

            <Button
              title={strings.auth.continueLocal}
              variant="outline"
              onPress={handleGuestMode}
            />
          </View>

          <DisclaimerBanner text="Sign in with your account to use Gemini AI prescription image extraction. Local Mode uses offline OCR only." />
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  scroll: {
    flexGrow: 1,
    padding: Spacing.xl,
    justifyContent: 'center',
    gap: Spacing.lg,
  },
  header: { alignItems: 'center', gap: Spacing.xs },
  logoBox: {
    width: 64,
    height: 64,
    borderRadius: Radii.lg,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: Spacing.xs,
  },
  tabRow: {
    flexDirection: 'row',
    borderRadius: Radii.md,
    padding: 4,
  },
  tabBtn: {
    flex: 1,
    paddingVertical: Spacing.sm,
    borderRadius: Radii.sm,
    alignItems: 'center',
  },
  form: { gap: Spacing.md },
  field: { gap: 6 },
  input: {
    minHeight: 48,
    borderRadius: Radii.md,
    borderWidth: 1,
    paddingHorizontal: Spacing.md,
    fontSize: 15,
  },
});
