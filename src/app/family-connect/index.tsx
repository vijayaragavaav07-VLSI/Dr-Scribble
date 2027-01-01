import { Ionicons } from '@expo/vector-icons';
import {
  RecordingPresets,
  requestRecordingPermissionsAsync,
  setAudioModeAsync,
  useAudioRecorder,
} from 'expo-audio';
import * as Location from 'expo-location';
import { useRouter } from 'expo-router';
import * as Speech from 'expo-speech';
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { ScreenHeader } from '@/components/ui/ScreenHeader';
import {
  getLockScreenPreviewEnabled,
  getMyMamoriProfile,
  listFamilyLinks,
  listFamilyMessages,
  registerMamoriProfile,
  respondToFamilyLink,
  sendFamilyLinkRequest,
  sendFamilyMessage,
  setLockScreenPreviewEnabled,
  type FamilyConnectLink,
  type FamilyMessage,
  type MamoriAccountProfile,
} from '@/family-connect/family-connect-service';
import {
  addMemberDraft,
  createMemberDraft,
  removeMemberDraft,
  updateMemberDraft,
  validateMemberDraft,
  type FamilyMemberDraft,
} from '@/family-connect/member-drafts';
import { useAppState } from '@/hooks/use-app-state';
import {
  requestAndroidMicrophonePermission,
  requestAndroidNotificationPermission,
  startNativeVoiceSosMonitoring,
  stopNativeVoiceSosMonitoring,
} from '@/sos/native-sos-bridge';
import { useSOSState } from '@/sos/use-sos-state';
import { Radii, SOSColors, Spacing, Typography } from '@/theme';
import type { SupportedLanguage } from '@/types';

const LANG_TO_LOCALE: Record<SupportedLanguage, string> = {
  en: 'en-IN',
  ta: 'ta-IN',
  te: 'te-IN',
};

const TEAL = '#14B8A6';

export default function FamilyConnectScreen() {
  const router = useRouter();
  const { user, settings, strings } = useAppState();
  const { sosSettings, updateSosSettings } = useSOSState();
  const fc = strings.familyConnect;

  const audioRecorder = useAudioRecorder(RecordingPresets.HIGH_QUALITY);

  const [loading, setLoading] = useState(true);
  const [savingProfile, setSavingProfile] = useState(false);
  const [profileFeedback, setProfileFeedback] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);
  const [memberFeedback, setMemberFeedback] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);
  const [busyLinkId, setBusyLinkId] = useState<string | null>(null);
  const [busyAction, setBusyAction] = useState(false);

  const [myProfile, setMyProfile] = useState<MamoriAccountProfile | null>(null);
  const [myUsername, setMyUsername] = useState('');
  const [myDisplayName, setMyDisplayName] = useState(user?.name ?? '');
  const [myPhone, setMyPhone] = useState('');

  const [memberDrafts, setMemberDrafts] = useState<FamilyMemberDraft[]>(() => [
    createMemberDraft(),
  ]);

  const [links, setLinks] = useState<FamilyConnectLink[]>([]);
  const [messages, setMessages] = useState<FamilyMessage[]>([]);
  const [selectedLinkId, setSelectedLinkId] = useState<string | null>(null);

  const [msgText, setMsgText] = useState('');
  const [msgLang, setMsgLang] = useState<SupportedLanguage>(settings.language);
  const [includeLocation, setIncludeLocation] = useState(true);
  const [isRecording, setIsRecording] = useState(false);
  const [recordStartMs, setRecordStartMs] = useState(0);
  const [lockPreview, setLockPreview] = useState(false);

  const acceptedLinks = useMemo(
    () => links.filter((l) => l.status === 'accepted'),
    [links]
  );
  const pendingLinks = useMemo(
    () => links.filter((l) => l.status === 'pending'),
    [links]
  );
  const managedLinks = useMemo(
    () => links.filter((l) => l.status === 'accepted' || l.status === 'pending'),
    [links]
  );

  const activeLink = useMemo(
    () =>
      acceptedLinks.find((l) => l.id === selectedLinkId) ??
      acceptedLinks[0] ??
      null,
    [acceptedLinks, selectedLinkId]
  );

  const loadData = useCallback(async () => {
    try {
      const [profile, loadedLinks, loadedMsgs, preview] = await Promise.all([
        getMyMamoriProfile(),
        listFamilyLinks(),
        listFamilyMessages(30),
        getLockScreenPreviewEnabled(),
      ]);
      if (profile) {
        setMyProfile(profile);
        setMyUsername(profile.username);
        setMyDisplayName(profile.display_name);
        setMyPhone(profile.phone_number ?? '');
      }
      setLinks(loadedLinks);
      setMessages(loadedMsgs);
      setLockPreview(preview);
    } catch {
      // Keep UI responsive on offline state
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const timer = setTimeout(() => {
      void loadData();
    }, 0);
    return () => clearTimeout(timer);
  }, [loadData]);

  const handleSaveProfile = async () => {
    setProfileFeedback(null);
    setSavingProfile(true);
    try {
      const saved = await registerMamoriProfile({
        username: myUsername,
        displayName: myDisplayName,
        phoneNumber: myPhone,
      });
      setMyProfile(saved);
      setMyUsername(saved.username);
      setMyDisplayName(saved.display_name);
      setMyPhone(saved.phone_number ?? '');
      setProfileFeedback({
        type: 'success',
        text: `Saved Family Connect ID @${saved.username}`,
      });
    } catch (err) {
      const message =
        err instanceof Error ? err.message : 'Unable to save profile.';
      setProfileFeedback({ type: 'error', text: message });
    } finally {
      setSavingProfile(false);
    }
  };

  const handleAddMemberCard = () => {
    setMemberFeedback(null);
    setMemberDrafts((prev) => addMemberDraft(prev));
  };

  const handleSendDraftRequest = async (draft: FamilyMemberDraft) => {
    if (draft.status === 'sending') return;
    setMemberFeedback(null);
    if (!myProfile) {
      setMemberDrafts((prev) =>
        updateMemberDraft(prev, draft.id, {
          status: 'error',
          errorMessage: 'Save your Family Connect ID above before adding members.',
        })
      );
      return;
    }

    const validationError = validateMemberDraft(draft);
    if (validationError) {
      setMemberDrafts((prev) =>
        updateMemberDraft(prev, draft.id, {
          status: 'error',
          errorMessage: validationError,
        })
      );
      return;
    }

    setMemberDrafts((prev) =>
      updateMemberDraft(prev, draft.id, {
        status: 'sending',
        errorMessage: undefined,
      })
    );

    try {
      const res = await sendFamilyLinkRequest({
        username: draft.username,
        email: draft.email,
      });
      setMemberDrafts((prev) => removeMemberDraft(prev, draft.id));
      setMemberFeedback({
        type: 'success',
        text: `Link request sent to ${res.target.display_name} (@${res.target.username}).`,
      });
      await loadData();
    } catch (err) {
      const message =
        err instanceof Error ? err.message : 'Unable to send link request.';
      setMemberDrafts((prev) =>
        updateMemberDraft(prev, draft.id, {
          status: 'error',
          errorMessage: message,
        })
      );
    }
  };

  const handleRespondLink = async (
    linkId: string,
    status: 'accepted' | 'rejected' | 'unlinked',
    peerLabel?: string
  ) => {
    setMemberFeedback(null);
    setBusyLinkId(linkId);
    try {
      await respondToFamilyLink(linkId, status);
      const statusText =
        status === 'accepted'
          ? `${peerLabel ?? 'Family member'} is now connected.`
          : status === 'rejected'
            ? `Rejected request from ${peerLabel ?? 'user'}.`
            : `Removed ${peerLabel ?? 'family member'} from your connections.`;
      setMemberFeedback({ type: 'success', text: statusText });
      if (selectedLinkId === linkId && status !== 'accepted') {
        setSelectedLinkId(null);
      }
      await loadData();
    } catch (err) {
      setMemberFeedback({
        type: 'error',
        text:
          err instanceof Error ? err.message : 'Unable to update relationship.',
      });
    } finally {
      setBusyLinkId(null);
    }
  };

  const getCurrentCoords = async (): Promise<{
    latitude?: number;
    longitude?: number;
  }> => {
    if (!includeLocation) return {};
    try {
      const { status } = await Location.requestForegroundPermissionsAsync();
      if (status !== 'granted') return {};
      const pos = await Location.getCurrentPositionAsync({
        accuracy: Location.Accuracy.Balanced,
      });
      return {
        latitude: pos.coords.latitude,
        longitude: pos.coords.longitude,
      };
    } catch {
      return {};
    }
  };

  const handleSendText = async () => {
    if (!activeLink || !user) return;
    const trimmed = msgText.trim();
    if (!trimmed) return;
    const recipientId =
      activeLink.requester_id === user.id
        ? activeLink.recipient_id
        : activeLink.requester_id;
    setBusyAction(true);
    try {
      const coords = await getCurrentCoords();
      await sendFamilyMessage({
        linkId: activeLink.id,
        recipientId,
        messageType: 'text',
        transcript: trimmed,
        language: msgLang,
        latitude: coords.latitude,
        longitude: coords.longitude,
      });
      setMsgText('');
      Speech.speak('Message sent to family', { language: LANG_TO_LOCALE[msgLang] });
      await loadData();
    } catch (err) {
      Alert.alert(
        'Send Error',
        err instanceof Error ? err.message : 'Unable to send message.'
      );
    } finally {
      setBusyAction(false);
    }
  };

  const handleToggleVoiceRecord = async () => {
    if (!activeLink || !user) return;
    if (!isRecording) {
      try {
        const perm = await requestRecordingPermissionsAsync();
        if (!perm.granted) {
          Alert.alert(
            'Microphone Permission',
            'Please allow microphone access to record voice messages.'
          );
          return;
        }
        await setAudioModeAsync({
          allowsRecording: true,
          playsInSilentMode: true,
        });
        await audioRecorder.prepareToRecordAsync();
        audioRecorder.record();
        setRecordStartMs(Date.now());
        setIsRecording(true);
      } catch {
        Alert.alert('Recording Error', 'Could not start voice recording.');
      }
      return;
    }

    setBusyAction(true);
    try {
      await audioRecorder.stop();
      setIsRecording(false);
      const durationMs = Math.max(1000, Date.now() - recordStartMs);
      const audioUri = audioRecorder.uri ?? undefined;
      const recipientId =
        activeLink.requester_id === user.id
          ? activeLink.recipient_id
          : activeLink.requester_id;
      const coords = await getCurrentCoords();
      await sendFamilyMessage({
        linkId: activeLink.id,
        recipientId,
        messageType: 'voice',
        transcript: msgText.trim() || 'Voice message recorded',
        language: msgLang,
        audioUri,
        audioDurationMs: durationMs,
        latitude: coords.latitude,
        longitude: coords.longitude,
      });
      setMsgText('');
      Speech.speak('Voice message sent', { language: LANG_TO_LOCALE[msgLang] });
      await loadData();
    } catch (err) {
      Alert.alert(
        'Voice Send Failed',
        err instanceof Error ? err.message : 'Unable to send voice recording.'
      );
    } finally {
      setIsRecording(false);
      setBusyAction(false);
    }
  };

  const handleToggleHandsFree = async (enabled: boolean) => {
    if (enabled) {
      const micOk = await requestAndroidMicrophonePermission();
      if (!micOk) {
        Alert.alert(
          'Microphone Required',
          'Microphone permission is required for opt-in hands-free voice commands.'
        );
        return;
      }
      await requestAndroidNotificationPermission();
      const status = await startNativeVoiceSosMonitoring(
        sosSettings.voiceSosPhrase,
        LANG_TO_LOCALE[msgLang]
      );
      if (!status.recognitionAvailable) {
        Alert.alert(
          'Speech Service Unavailable',
          'Android speech recognition is not available on this device.'
        );
        return;
      }
      await updateSosSettings({
        voiceSosEnabled: true,
        voiceSosLanguage: LANG_TO_LOCALE[msgLang],
      });
    } else {
      await stopNativeVoiceSosMonitoring();
      await updateSosSettings({ voiceSosEnabled: false });
    }
  };

  const handleToggleLockPreview = async (value: boolean) => {
    setLockPreview(value);
    await setLockScreenPreviewEnabled(value);
  };

  const signedIn = Boolean(user && !user.isGuest);

  return (
    <SafeAreaView
      edges={['top', 'left', 'right', 'bottom']}
      style={[styles.container, { backgroundColor: SOSColors.background }]}>
      <ScreenHeader
        title={fc.title}
        subtitle={fc.subtitle}
        onBack={() => router.back()}
        rightSlot={
          <Pressable
            onPress={() => {
              setLoading(true);
              void loadData();
            }}
            style={styles.refreshBtn}
            accessibilityLabel={strings.common.refresh}>
            {loading ? (
              <ActivityIndicator size="small" color={TEAL} />
            ) : (
              <Ionicons name="refresh" size={20} color={TEAL} />
            )}
          </Pressable>
        }
      />

      <ScrollView
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}>
        {!signedIn ? (
          <View style={styles.card}>
            <Ionicons name="lock-closed" size={28} color={TEAL} />
            <Text style={styles.cardTitle}>{fc.signInRequired}</Text>
            <Pressable
              onPress={() => router.push('/auth')}
              style={styles.primaryBtn}>
              <Text style={styles.primaryBtnText}>{strings.auth.signIn}</Text>
            </Pressable>
          </View>
        ) : (
          <>
            {/* My Family Connect ID */}
            <View style={styles.card}>
              <View style={styles.sectionHeaderRow}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.cardTitle}>{fc.myProfileTitle}</Text>
                  <Text style={styles.peerMeta}>
                    {myProfile
                      ? `Active ID: @${myProfile.username}`
                      : 'Set your unique username so family members can link with you.'}
                  </Text>
                </View>
                {myProfile && (
                  <View style={styles.activeBadge}>
                    <Ionicons name="checkmark-circle" size={14} color="#34D399" />
                    <Text style={styles.activeBadgeText}>Ready</Text>
                  </View>
                )}
              </View>

              <Text style={styles.label}>{fc.usernameLabel}</Text>
              <TextInput
                value={myUsername}
                onChangeText={setMyUsername}
                placeholder="e.g. grandpa_ravi"
                placeholderTextColor={SOSColors.textSecondary}
                autoCapitalize="none"
                style={styles.input}
              />
              <Text style={styles.label}>{fc.displayNameLabel}</Text>
              <TextInput
                value={myDisplayName}
                onChangeText={setMyDisplayName}
                placeholder="e.g. Ravi Kumar"
                placeholderTextColor={SOSColors.textSecondary}
                style={styles.input}
              />
              <Text style={styles.label}>{fc.phoneLabel}</Text>
              <TextInput
                value={myPhone}
                onChangeText={setMyPhone}
                placeholder="+91 9876543210"
                placeholderTextColor={SOSColors.textSecondary}
                keyboardType="phone-pad"
                style={styles.input}
              />

              {profileFeedback && (
                <View
                  style={[
                    styles.feedbackBox,
                    profileFeedback.type === 'error'
                      ? styles.feedbackError
                      : styles.feedbackSuccess,
                  ]}>
                  <Text
                    style={[
                      styles.feedbackText,
                      {
                        color:
                          profileFeedback.type === 'error' ? '#FCA5A5' : '#6EE7B7',
                      },
                    ]}>
                    {profileFeedback.text}
                  </Text>
                </View>
              )}

              <Pressable
                onPress={() => void handleSaveProfile()}
                disabled={savingProfile}
                style={[styles.primaryBtn, savingProfile && { opacity: 0.7 }]}>
                {savingProfile ? (
                  <ActivityIndicator size="small" color="#04121F" />
                ) : (
                  <Ionicons name="save-outline" size={18} color="#04121F" />
                )}
                <Text style={styles.primaryBtnText}>{fc.saveProfile}</Text>
              </Pressable>
            </View>

            {/* My Family Members (Multi-Member Management) */}
            <View style={styles.card}>
              <View style={styles.sectionHeaderRow}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.cardTitle}>My Family Members</Text>
                  <Text style={styles.peerMeta}>
                    {acceptedLinks.length} connected • {pendingLinks.length} pending
                  </Text>
                </View>
                <Pressable
                  onPress={handleAddMemberCard}
                  style={styles.addMemberBtn}
                  accessibilityLabel="Add Family Member">
                  <Ionicons name="add-circle" size={18} color="#04121F" />
                  <Text style={styles.addMemberBtnText}>Add Family Member</Text>
                </Pressable>
              </View>

              {memberFeedback && (
                <View
                  style={[
                    styles.feedbackBox,
                    memberFeedback.type === 'error'
                      ? styles.feedbackError
                      : styles.feedbackSuccess,
                  ]}>
                  <Text
                    style={[
                      styles.feedbackText,
                      {
                        color:
                          memberFeedback.type === 'error' ? '#FCA5A5' : '#6EE7B7',
                      },
                    ]}>
                    {memberFeedback.text}
                  </Text>
                </View>
              )}

              {managedLinks.length === 0 && memberDrafts.length === 0 ? (
                <View style={styles.emptyBox}>
                  <Ionicons name="people-outline" size={30} color={TEAL} />
                  <Text style={styles.peerName}>No family members connected yet</Text>
                  <Text style={styles.helperText}>
                    Tap + Add Family Member to link sons, daughters, parents, or caregivers.
                  </Text>
                  <Pressable
                    onPress={handleAddMemberCard}
                    style={[styles.primaryBtn, { alignSelf: 'stretch' }]}>
                    <Ionicons name="person-add" size={18} color="#04121F" />
                    <Text style={styles.primaryBtnText}>+ Add Family Member</Text>
                  </Pressable>
                </View>
              ) : null}

              {/* Existing Connected & Pending Member Cards */}
              {managedLinks.map((link) => {
                const isAccepted = link.status === 'accepted';
                const isIncomingPending =
                  link.status === 'pending' && link.direction === 'incoming';
                const isOutgoingPending =
                  link.status === 'pending' && link.direction === 'outgoing';
                const selected = isAccepted && activeLink?.id === link.id;
                const peerName =
                  link.peerProfile?.display_name ?? 'MamoriRx Family Member';
                const peerUsername = link.peerProfile?.username ?? 'user';
                const isBusy = busyLinkId === link.id;

                return (
                  <View
                    key={link.id}
                    style={[
                      styles.memberCard,
                      selected && { borderColor: TEAL, borderWidth: 1.5 },
                    ]}>
                    <View style={styles.memberCardTop}>
                      <View style={{ flex: 1 }}>
                        <Text style={styles.peerName}>{peerName}</Text>
                        <Text style={styles.peerMeta}>@{peerUsername}</Text>
                      </View>
                      <View
                        style={[
                          styles.statusBadge,
                          isAccepted
                            ? styles.statusAccepted
                            : styles.statusPending,
                        ]}>
                        <Text
                          style={[
                            styles.statusBadgeText,
                            { color: isAccepted ? '#34D399' : '#FBBF24' },
                          ]}>
                          {isAccepted
                            ? fc.statusAccepted
                            : isIncomingPending
                              ? `${fc.statusPending} • ${fc.incoming}`
                              : `${fc.statusPending} • ${fc.outgoing}`}
                        </Text>
                      </View>
                    </View>

                    {isIncomingPending ? (
                      <View style={styles.cardActionRow}>
                        <Pressable
                          onPress={() =>
                            void handleRespondLink(link.id, 'accepted', peerName)
                          }
                          disabled={isBusy}
                          style={[
                            styles.cardActionBtn,
                            { backgroundColor: '#10B981' },
                          ]}>
                          {isBusy ? (
                            <ActivityIndicator size="small" color="#FFFFFF" />
                          ) : (
                            <Text style={styles.smallBtnText}>{fc.accept}</Text>
                          )}
                        </Pressable>
                        <Pressable
                          onPress={() =>
                            void handleRespondLink(link.id, 'rejected', peerName)
                          }
                          disabled={isBusy}
                          style={[
                            styles.cardActionBtn,
                            { backgroundColor: '#EF4444' },
                          ]}>
                          <Text style={styles.smallBtnText}>{fc.reject}</Text>
                        </Pressable>
                      </View>
                    ) : isOutgoingPending ? (
                      <View style={styles.cardActionRow}>
                        <Pressable
                          onPress={() =>
                            void handleRespondLink(link.id, 'unlinked', peerName)
                          }
                          disabled={isBusy}
                          style={[
                            styles.cardActionBtn,
                            { backgroundColor: '#334155' },
                          ]}>
                          {isBusy ? (
                            <ActivityIndicator size="small" color="#FFFFFF" />
                          ) : (
                            <Text style={styles.smallBtnText}>Cancel Request</Text>
                          )}
                        </Pressable>
                      </View>
                    ) : (
                      <View style={styles.cardActionRow}>
                        <Pressable
                          onPress={() => setSelectedLinkId(link.id)}
                          style={[
                            styles.cardActionBtn,
                            {
                              backgroundColor: selected ? TEAL : '#0F2942',
                              borderWidth: 1,
                              borderColor: TEAL,
                            },
                          ]}>
                          <Ionicons
                            name="mic"
                            size={16}
                            color={selected ? '#04121F' : TEAL}
                          />
                          <Text
                            style={[
                              styles.smallBtnText,
                              { color: selected ? '#04121F' : TEAL },
                            ]}>
                            {selected ? 'Selected for Voice' : 'Message / Voice'}
                          </Text>
                        </Pressable>
                        <Pressable
                          onPress={() =>
                            Alert.alert(
                              fc.unlink,
                              `Remove ${peerName} (@${peerUsername}) from Family Connect?`,
                              [
                                { text: strings.common.cancel, style: 'cancel' },
                                {
                                  text: fc.unlink,
                                  style: 'destructive',
                                  onPress: () =>
                                    void handleRespondLink(
                                      link.id,
                                      'unlinked',
                                      peerName
                                    ),
                                },
                              ]
                            )
                          }
                          disabled={isBusy}
                          style={[
                            styles.cardActionBtn,
                            { backgroundColor: '#334155' },
                          ]}>
                          {isBusy ? (
                            <ActivityIndicator size="small" color="#FFFFFF" />
                          ) : (
                            <Text style={styles.smallBtnText}>{fc.unlink}</Text>
                          )}
                        </Pressable>
                      </View>
                    )}
                  </View>
                );
              })}

              {/* Independent New Family Member Draft Cards */}
              {memberDrafts.map((draft, idx) => {
                const isSending = draft.status === 'sending';
                return (
                  <View key={draft.id} style={styles.memberCard}>
                    <View style={styles.memberCardTop}>
                      <Text style={styles.peerName}>New Family Member #{idx + 1}</Text>
                      <Pressable
                        onPress={() =>
                          setMemberDrafts((prev) =>
                            removeMemberDraft(prev, draft.id)
                          )
                        }
                        disabled={isSending}
                        style={styles.removeDraftBtn}
                        accessibilityLabel={`Remove member draft ${idx + 1}`}>
                        <Ionicons name="trash-outline" size={16} color="#FCA5A5" />
                        <Text style={styles.removeDraftText}>Remove</Text>
                      </Pressable>
                    </View>

                    <Text style={styles.label}>{fc.usernameLabel}</Text>
                    <TextInput
                      value={draft.username}
                      onChangeText={(val) =>
                        setMemberDrafts((prev) =>
                          updateMemberDraft(prev, draft.id, {
                            username: val,
                            status: 'draft',
                            errorMessage: undefined,
                          })
                        )
                      }
                      placeholder="e.g. arun_son"
                      placeholderTextColor={SOSColors.textSecondary}
                      autoCapitalize="none"
                      style={styles.input}
                    />

                    <Text style={styles.label}>{fc.emailLabel}</Text>
                    <TextInput
                      value={draft.email}
                      onChangeText={(val) =>
                        setMemberDrafts((prev) =>
                          updateMemberDraft(prev, draft.id, {
                            email: val,
                            status: 'draft',
                            errorMessage: undefined,
                          })
                        )
                      }
                      placeholder="e.g. arun@gmail.com"
                      placeholderTextColor={SOSColors.textSecondary}
                      autoCapitalize="none"
                      keyboardType="email-address"
                      style={styles.input}
                    />

                    {draft.errorMessage && (
                      <View style={[styles.feedbackBox, styles.feedbackError]}>
                        <Text style={[styles.feedbackText, { color: '#FCA5A5' }]}>
                          {draft.errorMessage}
                        </Text>
                      </View>
                    )}

                    <Pressable
                      onPress={() => void handleSendDraftRequest(draft)}
                      disabled={isSending}
                      style={[styles.primaryBtn, isSending && { opacity: 0.7 }]}>
                      {isSending ? (
                        <ActivityIndicator size="small" color="#04121F" />
                      ) : (
                        <Ionicons name="person-add" size={18} color="#04121F" />
                      )}
                      <Text style={styles.primaryBtnText}>{fc.sendRequest}</Text>
                    </Pressable>
                  </View>
                );
              })}
            </View>

            {/* Mamori Voice Two-Way Composer */}
            {activeLink && (
              <View style={styles.card}>
                <Text style={styles.cardTitle}>
                  {fc.voiceTitle} → {activeLink.peerProfile?.display_name ?? 'Family'}
                </Text>

                <View style={styles.langRow}>
                  {(['en', 'ta', 'te'] as SupportedLanguage[]).map((lang) => (
                    <Pressable
                      key={lang}
                      onPress={() => setMsgLang(lang)}
                      style={[
                        styles.langChip,
                        msgLang === lang && styles.langChipActive,
                      ]}>
                      <Text
                        style={[
                          styles.langChipText,
                          msgLang === lang && { color: '#04121F' },
                        ]}>
                        {lang === 'en' ? 'English' : lang === 'ta' ? 'தமிழ்' : 'తెలుగు'}
                      </Text>
                    </Pressable>
                  ))}
                </View>

                <TextInput
                  value={msgText}
                  onChangeText={setMsgText}
                  placeholder={fc.messagePlaceholder}
                  placeholderTextColor={SOSColors.textSecondary}
                  multiline
                  style={[styles.input, { minHeight: 76, textAlignVertical: 'top' }]}
                />

                <View style={styles.switchRow}>
                  <Text style={styles.switchLabel}>Share GPS Location</Text>
                  <Switch
                    value={includeLocation}
                    onValueChange={setIncludeLocation}
                    trackColor={{ false: '#334155', true: TEAL }}
                  />
                </View>

                <Pressable
                  onPress={() => void handleToggleVoiceRecord()}
                  disabled={busyAction}
                  style={[
                    styles.voiceBtn,
                    isRecording && { backgroundColor: '#EF4444' },
                  ]}>
                  <Ionicons
                    name={isRecording ? 'stop-circle' : 'mic'}
                    size={24}
                    color="#FFFFFF"
                  />
                  <Text style={styles.voiceBtnText}>
                    {isRecording ? fc.stopAndSend : fc.holdOrTapVoice}
                  </Text>
                </Pressable>

                <Pressable
                  onPress={() => void handleSendText()}
                  disabled={busyAction || !msgText.trim()}
                  style={[
                    styles.primaryBtn,
                    !msgText.trim() && { opacity: 0.5 },
                  ]}>
                  <Ionicons name="send" size={18} color="#04121F" />
                  <Text style={styles.primaryBtnText}>{fc.sendText}</Text>
                </Pressable>
              </View>
            )}

            {/* Hands-Free Voice & Notification Privacy */}
            <View style={styles.card}>
              <Text style={styles.cardTitle}>{fc.handsFreeTitle}</Text>
              <Text style={styles.helperText}>{fc.handsFreeDesc}</Text>
              <View style={styles.switchRow}>
                <Text style={styles.switchLabel}>{fc.handsFreeTitle}</Text>
                <Switch
                  value={sosSettings.voiceSosEnabled}
                  onValueChange={(v) => void handleToggleHandsFree(v)}
                  trackColor={{ false: '#334155', true: TEAL }}
                />
              </View>
              <View style={styles.switchRow}>
                <Text style={styles.switchLabel}>{fc.lockScreenPreview}</Text>
                <Switch
                  value={lockPreview}
                  onValueChange={(v) => void handleToggleLockPreview(v)}
                  trackColor={{ false: '#334155', true: TEAL }}
                />
              </View>
            </View>

            {/* Recent Messages */}
            <View style={styles.card}>
              <Text style={styles.cardTitle}>{fc.recentMessages}</Text>
              {messages.length === 0 ? (
                <Text style={styles.helperText}>No messages yet.</Text>
              ) : (
                messages.map((m) => {
                  const isMine = m.sender_id === user?.id;
                  return (
                    <Pressable
                      key={m.id}
                      onPress={() =>
                        router.push({
                          pathname: '/family-connect/message/[id]',
                          params: { id: m.id },
                        })
                      }
                      style={[
                        styles.msgRow,
                        m.is_emergency && {
                          borderColor: '#EF4444',
                          backgroundColor: 'rgba(239, 68, 68, 0.12)',
                        },
                      ]}>
                      <View style={{ flex: 1, gap: 4 }}>
                        <Text style={styles.peerName}>
                          {isMine
                            ? `To: ${m.recipientProfile?.display_name ?? 'Family'}`
                            : `From: ${m.senderProfile?.display_name ?? 'Family'}`}
                        </Text>
                        <Text style={styles.msgPreview} numberOfLines={2}>
                          {m.is_emergency ? `[${fc.emergencyAlert}] ` : ''}
                          {m.transcript || 'Voice recording'}
                        </Text>
                        <Text style={styles.peerMeta}>
                          {m.created_at.replace('T', ' ').slice(0, 16)} • {m.delivery_status}
                        </Text>
                      </View>
                      <Ionicons
                        name={m.audio_storage_path ? 'volume-high' : 'chevron-forward'}
                        size={20}
                        color={m.is_emergency ? '#F87171' : TEAL}
                      />
                    </Pressable>
                  );
                })
              )}
            </View>
          </>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  scrollContent: { padding: Spacing.md, gap: Spacing.md, paddingBottom: 40 },
  refreshBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: SOSColors.surface,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: SOSColors.border,
  },
  card: {
    backgroundColor: SOSColors.surface,
    borderRadius: Radii.lg,
    borderWidth: 1,
    borderColor: SOSColors.border,
    padding: Spacing.md,
    gap: Spacing.sm,
  },
  sectionHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.sm,
    flexWrap: 'wrap',
  },
  cardTitle: { ...Typography.h3, color: '#F8FAFC' },
  label: { ...Typography.captionMedium, color: SOSColors.textSecondary },
  helperText: { ...Typography.caption, color: SOSColors.textSecondary, lineHeight: 20 },
  input: {
    backgroundColor: '#050C1B',
    borderColor: SOSColors.border,
    borderWidth: 1,
    borderRadius: Radii.md,
    paddingHorizontal: Spacing.md,
    paddingVertical: 12,
    color: '#F8FAFC',
    fontSize: 16,
  },
  primaryBtn: {
    minHeight: 50,
    borderRadius: Radii.md,
    backgroundColor: TEAL,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    marginTop: 4,
    paddingHorizontal: 14,
  },
  primaryBtnText: { fontSize: 16, fontWeight: '700', color: '#04121F' },
  addMemberBtn: {
    minHeight: 40,
    borderRadius: Radii.pill,
    backgroundColor: TEAL,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 14,
    paddingVertical: 8,
  },
  addMemberBtnText: { fontSize: 13, fontWeight: '800', color: '#04121F' },
  activeBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: Radii.pill,
    backgroundColor: 'rgba(16, 185, 129, 0.16)',
  },
  activeBadgeText: { fontSize: 12, fontWeight: '700', color: '#34D399' },
  feedbackBox: {
    borderRadius: Radii.md,
    padding: Spacing.sm,
    borderWidth: 1,
  },
  feedbackError: {
    backgroundColor: 'rgba(239, 68, 68, 0.12)',
    borderColor: 'rgba(239, 68, 68, 0.45)',
  },
  feedbackSuccess: {
    backgroundColor: 'rgba(16, 185, 129, 0.12)',
    borderColor: 'rgba(16, 185, 129, 0.45)',
  },
  feedbackText: { fontSize: 13, fontWeight: '600', lineHeight: 18 },
  emptyBox: {
    alignItems: 'center',
    gap: Spacing.sm,
    padding: Spacing.md,
    borderRadius: Radii.md,
    backgroundColor: '#081226',
    borderWidth: 1,
    borderColor: SOSColors.border,
  },
  memberCard: {
    backgroundColor: '#081226',
    borderRadius: Radii.md,
    borderWidth: 1,
    borderColor: SOSColors.border,
    padding: Spacing.md,
    gap: Spacing.sm,
  },
  memberCardTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.sm,
  },
  statusBadge: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: Radii.pill,
  },
  statusAccepted: { backgroundColor: 'rgba(16, 185, 129, 0.16)' },
  statusPending: { backgroundColor: 'rgba(245, 158, 11, 0.16)' },
  statusBadgeText: { fontSize: 12, fontWeight: '700' },
  cardActionRow: {
    flexDirection: 'row',
    gap: Spacing.sm,
    marginTop: 2,
  },
  cardActionBtn: {
    flex: 1,
    minHeight: 44,
    borderRadius: Radii.md,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingHorizontal: 10,
  },
  removeDraftBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: Radii.sm,
    backgroundColor: 'rgba(239, 68, 68, 0.15)',
  },
  removeDraftText: { fontSize: 13, fontWeight: '700', color: '#FCA5A5' },
  voiceBtn: {
    minHeight: 56,
    borderRadius: Radii.md,
    backgroundColor: '#0D9488',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
  },
  voiceBtnText: { fontSize: 17, fontWeight: '700', color: '#FFFFFF' },
  peerName: { fontSize: 16, fontWeight: '700', color: '#F8FAFC' },
  peerMeta: { fontSize: 13, color: SOSColors.textSecondary },
  smallBtnText: { fontSize: 14, fontWeight: '700', color: '#FFFFFF' },
  langRow: { flexDirection: 'row', gap: 8 },
  langChip: {
    flex: 1,
    paddingVertical: 10,
    borderRadius: Radii.md,
    backgroundColor: '#081226',
    borderWidth: 1,
    borderColor: SOSColors.border,
    alignItems: 'center',
  },
  langChipActive: { backgroundColor: TEAL, borderColor: TEAL },
  langChipText: { fontSize: 14, fontWeight: '700', color: '#E2E8F0' },
  switchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.sm,
    paddingVertical: 4,
  },
  switchLabel: { flex: 1, fontSize: 15, fontWeight: '600', color: '#E2E8F0' },
  msgRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
    backgroundColor: '#081226',
    padding: Spacing.sm,
    borderRadius: Radii.md,
    borderWidth: 1,
    borderColor: SOSColors.border,
  },
  msgPreview: { fontSize: 15, color: '#E2E8F0', lineHeight: 20 },
});
