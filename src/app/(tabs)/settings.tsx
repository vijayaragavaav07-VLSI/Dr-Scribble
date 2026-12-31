import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import React, { useRef, useState } from 'react';
import {
  Alert,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { getSupabaseClient } from '@/backend/supabase-client';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { DisclaimerBanner } from '@/components/ui/DisclaimerBanner';
import { APP_VERSION_DISPLAY } from '@/constants/app-version';
import { useAppState } from '@/hooks/use-app-state';
import { useAppTheme } from '@/hooks/use-app-theme';
import { SECRET_TRIGGER_OPTIONS } from '@/sos/sos-constants';
import { useSOSState } from '@/sos/use-sos-state';
import type { ThemePreference } from '@/storage/local-store';
import { Radii, Spacing, Typography } from '@/theme';

export default function SettingsScreen() {
  const { colors } = useAppTheme();
  const {
    user,
    settings,
    strings,
    documents,
    setUser,
    updateSettings,
    clearAllDocuments,
  } = useAppState();
  const {
    secretConfig,
    configureSecretAccess,
    verifySecretPassword,
    resetSecretAccess,
  } = useSOSState();
  const router = useRouter();

  const [privacyOpen, setPrivacyOpen] = useState(false);

  // Secret access setup modal
  const [setupOpen, setSetupOpen] = useState(false);
  const [selectedTriggerKey, setSelectedTriggerKey] = useState(
    secretConfig?.triggerItemKey ?? 'version'
  );
  const [selectedGesture, setSelectedGesture] = useState<'double_tap' | 'long_press'>(
    secretConfig?.gestureType ?? 'double_tap'
  );
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [setupError, setSetupError] = useState('');

  // Password gate modal when secret trigger is activated
  const [gateOpen, setGateOpen] = useState(false);
  const [gatePassword, setGatePassword] = useState('');
  const [gateError, setGateError] = useState('');
  const [unlocking, setUnlocking] = useState(false);
  const [recoveryMode, setRecoveryMode] = useState(false);
  const [recoveryEmail, setRecoveryEmail] = useState('');
  const [recoveryConfirm, setRecoveryConfirm] = useState('');

  const lastTapRef = useRef<Record<string, number>>({});
  const appVersion = APP_VERSION_DISPLAY;

  const handleSecretItemPress = (itemKey: string) => {
    if (!secretConfig || secretConfig.triggerItemKey !== itemKey) return;
    if (secretConfig.gestureType !== 'double_tap') return;

    const now = Date.now();
    const prev = lastTapRef.current[itemKey] ?? 0;
    lastTapRef.current[itemKey] = now;
    if (now - prev < 380) {
      lastTapRef.current[itemKey] = 0;
      setGatePassword('');
      setGateError('');
      setRecoveryMode(false);
      setGateOpen(true);
    }
  };

  const handleSecretItemLongPress = (itemKey: string) => {
    if (!secretConfig || secretConfig.triggerItemKey !== itemKey) return;
    if (secretConfig.gestureType !== 'long_press') return;

    setGatePassword('');
    setGateError('');
    setRecoveryMode(false);
    setGateOpen(true);
  };

  const handleSaveSecretSetup = async () => {
    setSetupError('');
    if (newPassword.trim().length < 6) {
      setSetupError('Passcode must be at least 6 non-whitespace characters.');
      return;
    }
    if (newPassword !== confirmPassword) {
      setSetupError('Passcodes do not match.');
      return;
    }
    await configureSecretAccess(selectedTriggerKey, selectedGesture, newPassword);
    setNewPassword('');
    setConfirmPassword('');
    setSetupOpen(false);
    Alert.alert(
      'Preferences Saved',
      'Your discreet access configuration has been saved securely.'
    );
  };

  const handleVerifyGate = async () => {
    if (unlocking) return;
    setGateError('');
    setUnlocking(true);
    try {
      const ok = await verifySecretPassword(gatePassword);
      if (!ok) {
        setGateError('Incorrect passcode. Please try again.');
        return;
      }
      setGateOpen(false);
      setGatePassword('');
      router.push('/hidden-sos');
    } finally {
      setUnlocking(false);
    }
  };

  const handleRecoveryReset = async () => {
    setGateError('');
    if (user && !user.isGuest) {
      if (recoveryEmail.trim().toLowerCase() !== user.email.toLowerCase()) {
        setGateError('Email does not match the signed-in account.');
        return;
      }
      if (recoveryConfirm.trim().toLowerCase() !== user.name.trim().toLowerCase()) {
        setGateError('Full name does not match the signed-in account.');
        return;
      }
    } else if (recoveryConfirm.trim() !== 'RESET') {
      setGateError('Type RESET to confirm clearing local discreet access.');
      return;
    }
    await resetSecretAccess();
    setGateOpen(false);
    setRecoveryMode(false);
    setRecoveryEmail('');
    setRecoveryConfirm('');
    Alert.alert(
      'Access Reset',
      'Discreet access configuration has been cleared. You can reconfigure it anytime.'
    );
  };

  const handleClearStorage = () => {
    Alert.alert(
      'Clear Saved Documents',
      'Remove all locally saved prescriptions and scans from this device?',
      [
        { text: strings.common.cancel, style: 'cancel' },
        {
          text: strings.common.delete,
          style: 'destructive',
          onPress: () => void clearAllDocuments(),
        },
      ]
    );
  };

  return (
    <SafeAreaView
      edges={['top', 'left', 'right']}
      style={[styles.container, { backgroundColor: colors.background }]}>
      <ScrollView contentContainerStyle={styles.scrollContent}>
        <Text style={[Typography.h1, { color: colors.text }]}>
          {strings.settings.title}
        </Text>

        {/* User Profile */}
        <Card style={styles.profileCard}>
          <View style={[styles.avatar, { backgroundColor: colors.primarySoft }]}>
            <Ionicons name="person" size={26} color={colors.primary} />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={[Typography.h3, { color: colors.text }]}>
              {user?.name ?? strings.home.guestName}
            </Text>
            <Text style={[Typography.caption, { color: colors.textSecondary }]}>
              {user?.email ?? 'Local device session'}
            </Text>
          </View>
          <Button
            title={user ? strings.settings.signOut : strings.auth.signIn}
            variant="outline"
            onPress={async () => {
              if (user) {
                const supabase = getSupabaseClient();
                if (supabase && !user.isGuest) {
                  await supabase.auth.signOut().catch(() => {});
                }
                await setUser(null);
              }
              router.push('/auth');
            }}
            style={{ minHeight: 38, paddingHorizontal: 12 }}
          />
        </Card>

        {/* Language */}
        <Card style={{ gap: Spacing.sm }}>
          <Pressable
            onPress={() => handleSecretItemPress('language')}
            onLongPress={() => handleSecretItemLongPress('language')}>
            <Text style={[Typography.h3, { color: colors.text }]}>
              {strings.settings.language}
            </Text>
          </Pressable>
          <View style={styles.chipRow}>
            {(
              [
                { code: 'en', label: 'English' },
                { code: 'ta', label: 'தமிழ் (Tamil)' },
                { code: 'te', label: 'తెలుగు (Telugu)' },
              ] as const
            ).map((lang) => {
              const active = settings.language === lang.code;
              return (
                <Pressable
                  key={lang.code}
                  onPress={() => updateSettings({ language: lang.code })}
                  style={[
                    styles.choiceChip,
                    {
                      backgroundColor: active ? colors.primarySoft : colors.background,
                      borderColor: active ? colors.primary : colors.border,
                    },
                  ]}>
                  <Text
                    style={[
                      Typography.bodyMedium,
                      { color: active ? colors.primaryDark : colors.text },
                    ]}>
                    {lang.label}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        </Card>

        {/* Theme */}
        <Card style={{ gap: Spacing.sm }}>
          <Pressable
            onPress={() => handleSecretItemPress('theme')}
            onLongPress={() => handleSecretItemLongPress('theme')}>
            <Text style={[Typography.h3, { color: colors.text }]}>
              {strings.settings.theme}
            </Text>
          </Pressable>
          <View style={styles.chipRow}>
            {(
              [
                { mode: 'system', label: strings.settings.themeSystem },
                { mode: 'light', label: strings.settings.themeLight },
                { mode: 'dark', label: strings.settings.themeDark },
              ] as { mode: ThemePreference; label: string }[]
            ).map((t) => {
              const active = settings.themeMode === t.mode;
              return (
                <Pressable
                  key={t.mode}
                  onPress={() => updateSettings({ themeMode: t.mode })}
                  style={[
                    styles.choiceChip,
                    {
                      backgroundColor: active ? colors.primarySoft : colors.background,
                      borderColor: active ? colors.primary : colors.border,
                    },
                  ]}>
                  <Text
                    style={[
                      Typography.captionMedium,
                      { color: active ? colors.primaryDark : colors.text },
                    ]}>
                    {t.label}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        </Card>

        {/* Preferences */}
        <Card style={{ gap: Spacing.md }}>
          <Text style={[Typography.h3, { color: colors.text }]}>
            {strings.settings.preferences}
          </Text>

          <Pressable
            onPress={() => handleSecretItemPress('notifications')}
            onLongPress={() => handleSecretItemLongPress('notifications')}
            style={styles.switchRow}>
            <View style={{ flex: 1 }}>
              <Text style={[Typography.bodyMedium, { color: colors.text }]}>
                {strings.settings.notifications}
              </Text>
              <Text style={[Typography.small, { color: colors.textSecondary }]}>
                Medication & document reminders
              </Text>
            </View>
            <Switch
              value={settings.notificationsEnabled}
              onValueChange={(v) => updateSettings({ notificationsEnabled: v })}
              trackColor={{ true: colors.primary }}
            />
          </Pressable>

          <View style={styles.switchRow}>
            <View style={{ flex: 1 }}>
              <Text style={[Typography.bodyMedium, { color: colors.text }]}>
                {strings.settings.autoEnhance}
              </Text>
              <Text style={[Typography.small, { color: colors.textSecondary }]}>
                Apply document enhancement by default
              </Text>
            </View>
            <Switch
              value={settings.autoEnhanceScans}
              onValueChange={(v) => updateSettings({ autoEnhanceScans: v })}
              trackColor={{ true: colors.primary }}
            />
          </View>

          <View style={{ gap: Spacing.xs }}>
            <Text style={[Typography.bodyMedium, { color: colors.text }]}>
              {strings.settings.ttsSpeed}
            </Text>
            <View style={styles.chipRow}>
              {[
                { rate: 0.8, label: 'Slow' },
                { rate: 0.95, label: 'Normal' },
                { rate: 1.15, label: 'Fast' },
              ].map((r) => {
                const active = settings.ttsRate === r.rate;
                return (
                  <Pressable
                    key={r.label}
                    onPress={() => updateSettings({ ttsRate: r.rate })}
                    style={[
                      styles.choiceChip,
                      {
                        backgroundColor: active ? colors.primarySoft : colors.background,
                        borderColor: active ? colors.primary : colors.border,
                      },
                    ]}>
                    <Text
                      style={[
                        Typography.captionMedium,
                        { color: active ? colors.primaryDark : colors.text },
                      ]}>
                      {r.label}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          </View>
        </Card>

        {/* Storage */}
        <Card style={{ gap: Spacing.sm }}>
          <Pressable
            onPress={() => handleSecretItemPress('storage')}
            onLongPress={() => handleSecretItemLongPress('storage')}>
            <Text style={[Typography.h3, { color: colors.text }]}>
              {strings.settings.storage}
            </Text>
          </Pressable>
          <Text style={[Typography.caption, { color: colors.textSecondary }]}>
            {documents.length} document(s) stored locally on this device.
          </Text>
          <Button
            title="Clear Local Documents"
            variant="outline"
            onPress={handleClearStorage}
            disabled={documents.length === 0}
          />
        </Card>

        {/* Privacy, Discreet Access Setup & Version */}
        <Card style={{ gap: Spacing.sm }}>
          <Pressable
            onPress={() => {
              handleSecretItemPress('privacy');
              setPrivacyOpen(true);
            }}
            onLongPress={() => handleSecretItemLongPress('privacy')}
            style={styles.linkRow}>
            <Text style={[Typography.bodyMedium, { color: colors.text }]}>
              {strings.settings.privacy}
            </Text>
            <Ionicons name="chevron-forward" size={18} color={colors.textMuted} />
          </Pressable>

          <Pressable
            onPress={() => {
              setSetupError('');
              setSelectedTriggerKey(secretConfig?.triggerItemKey ?? 'version');
              setSelectedGesture(secretConfig?.gestureType ?? 'double_tap');
              setSetupOpen(true);
            }}
            style={styles.linkRow}>
            <View style={{ flex: 1 }}>
              <Text style={[Typography.bodyMedium, { color: colors.text }]}>
                Discreet Access Preferences
              </Text>
              <Text style={[Typography.small, { color: colors.textSecondary }]}>
                {secretConfig ? 'Configured' : 'Set up private access trigger & passcode'}
              </Text>
            </View>
            <Ionicons name="chevron-forward" size={18} color={colors.textMuted} />
          </Pressable>

          <Pressable
            onPress={() => router.push('/onboarding')}
            style={styles.linkRow}>
            <Text style={[Typography.bodyMedium, { color: colors.text }]}>
              View Onboarding Guide
            </Text>
            <Ionicons name="chevron-forward" size={18} color={colors.textMuted} />
          </Pressable>

          <Pressable
            onPress={() => handleSecretItemPress('version')}
            onLongPress={() => handleSecretItemLongPress('version')}
            style={styles.linkRow}>
            <Text style={[Typography.bodyMedium, { color: colors.text }]}>
              {strings.settings.version}
            </Text>
            <Text style={[Typography.caption, { color: colors.textSecondary }]}>
              {appVersion}
            </Text>
          </Pressable>
        </Card>
      </ScrollView>

      {/* Privacy Modal */}
      <Modal visible={privacyOpen} transparent animationType="fade">
        <View style={styles.modalBackdrop}>
          <Card style={{ gap: Spacing.md }}>
            <Text style={[Typography.h3, { color: colors.text }]}>
              {strings.settings.privacy}
            </Text>
            <DisclaimerBanner text={strings.medicine.disclaimer} />
            <Text style={[Typography.caption, { color: colors.textSecondary }]}>
              Documents and preferences are stored locally on your device. No API keys
              or plaintext passcodes are stored in the application.
            </Text>
            <Button title={strings.common.close} onPress={() => setPrivacyOpen(false)} />
          </Card>
        </View>
      </Modal>

      {/* Secret Access Setup Modal */}
      <Modal visible={setupOpen} transparent animationType="slide">
        <View style={styles.modalBackdrop}>
          <Card style={{ gap: Spacing.md, maxHeight: '85%' }}>
            <ScrollView showsVerticalScrollIndicator={false}>
              <View style={{ gap: Spacing.md }}>
                <Text style={[Typography.h3, { color: colors.text }]}>
                  Discreet Access Setup
                </Text>
                <Text style={[Typography.caption, { color: colors.textSecondary }]}>
                  Choose which Settings item and gesture will open your private safety
                  dashboard, protected by a hashed passcode.
                </Text>

                <Text style={[Typography.captionMedium, { color: colors.text }]}>
                  1. Trigger Settings Item
                </Text>
                <View style={styles.triggerGrid}>
                  {SECRET_TRIGGER_OPTIONS.map((opt) => {
                    const active = selectedTriggerKey === opt.key;
                    return (
                      <Pressable
                        key={opt.key}
                        onPress={() => setSelectedTriggerKey(opt.key)}
                        style={[
                          styles.triggerChip,
                          {
                            backgroundColor: active
                              ? colors.primarySoft
                              : colors.background,
                            borderColor: active ? colors.primary : colors.border,
                          },
                        ]}>
                        <Text
                          style={[
                            Typography.small,
                            { color: active ? colors.primaryDark : colors.text },
                          ]}>
                          {opt.label}
                        </Text>
                      </Pressable>
                    );
                  })}
                </View>

                <Text style={[Typography.captionMedium, { color: colors.text }]}>
                  2. Trigger Gesture
                </Text>
                <View style={styles.chipRow}>
                  {(
                    [
                      { key: 'double_tap', label: 'Double-Tap' },
                      { key: 'long_press', label: 'Long-Press' },
                    ] as const
                  ).map((g) => {
                    const active = selectedGesture === g.key;
                    return (
                      <Pressable
                        key={g.key}
                        onPress={() => setSelectedGesture(g.key)}
                        style={[
                          styles.choiceChip,
                          {
                            backgroundColor: active
                              ? colors.primarySoft
                              : colors.background,
                            borderColor: active ? colors.primary : colors.border,
                          },
                        ]}>
                        <Text
                          style={[
                            Typography.captionMedium,
                            { color: active ? colors.primaryDark : colors.text },
                          ]}>
                          {g.label}
                        </Text>
                      </Pressable>
                    );
                  })}
                </View>

                <Text style={[Typography.captionMedium, { color: colors.text }]}>
                  3. Custom Passcode
                </Text>
                <TextInput
                  value={newPassword}
                  onChangeText={setNewPassword}
                  secureTextEntry
                  placeholder="Enter passcode (min 6 chars)"
                  placeholderTextColor={colors.textMuted}
                  style={[
                    styles.input,
                    {
                      backgroundColor: colors.background,
                      borderColor: colors.border,
                      color: colors.text,
                    },
                  ]}
                />
                <TextInput
                  value={confirmPassword}
                  onChangeText={setConfirmPassword}
                  secureTextEntry
                  placeholder="Confirm passcode"
                  placeholderTextColor={colors.textMuted}
                  style={[
                    styles.input,
                    {
                      backgroundColor: colors.background,
                      borderColor: colors.border,
                      color: colors.text,
                    },
                  ]}
                />

                {setupError ? (
                  <Text style={[Typography.caption, { color: colors.error }]}>
                    {setupError}
                  </Text>
                ) : null}

                <View style={styles.chipRow}>
                  <Button
                    title={strings.common.cancel}
                    variant="ghost"
                    onPress={() => setSetupOpen(false)}
                    style={{ flex: 1 }}
                  />
                  <Button
                    title={strings.common.save}
                    onPress={handleSaveSecretSetup}
                    style={{ flex: 1 }}
                  />
                </View>
              </View>
            </ScrollView>
          </Card>
        </View>
      </Modal>

      {/* Password Verification Gate */}
      <Modal visible={gateOpen} transparent animationType="fade">
        <View style={styles.modalBackdrop}>
          <Card style={{ gap: Spacing.md }}>
            <Text style={[Typography.h3, { color: colors.text }]}>
              {recoveryMode ? 'Reset Access' : 'Enter Passcode'}
            </Text>

            {!recoveryMode ? (
              <>
                <TextInput
                  value={gatePassword}
                  onChangeText={setGatePassword}
                  secureTextEntry
                  autoFocus
                  placeholder="Passcode"
                  placeholderTextColor={colors.textMuted}
                  style={[
                    styles.input,
                    {
                      backgroundColor: colors.background,
                      borderColor: colors.border,
                      color: colors.text,
                    },
                  ]}
                />
                {gateError ? (
                  <Text style={[Typography.caption, { color: colors.error }]}>
                    {gateError}
                  </Text>
                ) : null}
                <View style={styles.chipRow}>
                  <Button
                    title={strings.common.cancel}
                    variant="ghost"
                    onPress={() => {
                      setGatePassword('');
                      setGateOpen(false);
                    }}
                    style={{ flex: 1 }}
                  />
                  <Button
                    title={unlocking ? 'Unlocking...' : 'Unlock'}
                    onPress={handleVerifyGate}
                    disabled={unlocking}
                    style={{ flex: 1 }}
                  />
                </View>
                <Pressable onPress={() => setRecoveryMode(true)}>
                  <Text
                    style={[
                      Typography.caption,
                      { color: colors.primary, textAlign: 'center' },
                    ]}>
                    Forgot passcode? Reset via account verification
                  </Text>
                </Pressable>
              </>
            ) : (
              <>
                <Text style={[Typography.caption, { color: colors.textSecondary }]}>
                  {user && !user.isGuest
                    ? 'Verify your signed-in account email and full name to reset:'
                    : 'Local mode: type RESET below to clear discreet access configuration:'}
                </Text>
                {user && !user.isGuest && (
                  <TextInput
                    value={recoveryEmail}
                    onChangeText={setRecoveryEmail}
                    autoCapitalize="none"
                    keyboardType="email-address"
                    placeholder="Account email"
                    placeholderTextColor={colors.textMuted}
                    style={[
                      styles.input,
                      {
                        backgroundColor: colors.background,
                        borderColor: colors.border,
                        color: colors.text,
                      },
                    ]}
                  />
                )}
                <TextInput
                  value={recoveryConfirm}
                  onChangeText={setRecoveryConfirm}
                  autoCapitalize={user && !user.isGuest ? 'words' : 'characters'}
                  placeholder={user && !user.isGuest ? 'Account full name' : 'Type RESET'}
                  placeholderTextColor={colors.textMuted}
                  style={[
                    styles.input,
                    {
                      backgroundColor: colors.background,
                      borderColor: colors.border,
                      color: colors.text,
                    },
                  ]}
                />
                {gateError ? (
                  <Text style={[Typography.caption, { color: colors.error }]}>
                    {gateError}
                  </Text>
                ) : null}
                <View style={styles.chipRow}>
                  <Button
                    title={strings.common.back}
                    variant="ghost"
                    onPress={() => setRecoveryMode(false)}
                    style={{ flex: 1 }}
                  />
                  <Button
                    title="Reset"
                    variant="danger"
                    onPress={handleRecoveryReset}
                    style={{ flex: 1 }}
                  />
                </View>
              </>
            )}
          </Card>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  scrollContent: { padding: Spacing.base, gap: Spacing.md, paddingBottom: Spacing.xxxl },
  profileCard: { flexDirection: 'row', alignItems: 'center', gap: Spacing.md },
  avatar: {
    width: 48,
    height: 48,
    borderRadius: Radii.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  chipRow: { flexDirection: 'row', gap: Spacing.sm },
  choiceChip: {
    flex: 1,
    paddingVertical: Spacing.sm,
    borderRadius: Radii.md,
    borderWidth: 1.5,
    alignItems: 'center',
  },
  switchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.md,
  },
  linkRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 6,
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(15,23,42,0.6)',
    justifyContent: 'center',
    padding: Spacing.xl,
  },
  triggerGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.xs },
  triggerChip: {
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.xs,
    borderRadius: Radii.pill,
    borderWidth: 1,
  },
  input: {
    minHeight: 44,
    borderWidth: 1,
    borderRadius: Radii.md,
    paddingHorizontal: Spacing.md,
    fontSize: 14,
  },
});
