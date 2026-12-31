import { Ionicons } from '@expo/vector-icons';
import {
  RecordingPresets,
  requestRecordingPermissionsAsync,
  setAudioModeAsync,
  useAudioPlayer,
  useAudioPlayerStatus,
  useAudioRecorder,
} from 'expo-audio';
import { useLocalSearchParams, useRouter } from 'expo-router';
import React, { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Linking,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { ScreenHeader } from '@/components/ui/ScreenHeader';
import {
  acknowledgeFamilyMessage,
  getFamilyMessageById,
  getSignedAudioUrl,
  sendFamilyMessage,
  type FamilyMessage,
} from '@/family-connect/family-connect-service';
import { useAppState } from '@/hooks/use-app-state';
import { Radii, SOSColors, Spacing, Typography } from '@/theme';

const TEAL = '#14B8A6';

export default function FamilyMessageDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const { user, settings, strings } = useAppState();
  const fc = strings.familyConnect;

  const [message, setMessage] = useState<FamilyMessage | null>(null);
  const [loading, setLoading] = useState(true);
  const [signedAudioUrl, setSignedAudioUrl] = useState<string | null>(null);
  const [replyText, setReplyText] = useState('');
  const [busy, setBusy] = useState(false);
  const [isRecording, setIsRecording] = useState(false);
  const [recordStartMs, setRecordStartMs] = useState(0);

  const player = useAudioPlayer(signedAudioUrl ? { uri: signedAudioUrl } : null);
  const playerStatus = useAudioPlayerStatus(player);
  const audioRecorder = useAudioRecorder(RecordingPresets.HIGH_QUALITY);

  const loadMessage = useCallback(async () => {
    if (!id) return;
    try {
      const msg = await getFamilyMessageById(id);
      setMessage(msg);
      if (msg && msg.recipient_id === user?.id && msg.delivery_status === 'sent') {
        const delivered = await acknowledgeFamilyMessage(msg.id, 'delivered');
        if (delivered) {
          setMessage((prev) => (prev ? { ...prev, ...delivered } : prev));
        }
      }
      if (msg?.audio_storage_path) {
        const url = await getSignedAudioUrl(msg.id, msg.audio_storage_path);
        setSignedAudioUrl(url);
      }
    } finally {
      setLoading(false);
    }
  }, [id, user?.id]);

  useEffect(() => {
    void loadMessage();
  }, [loadMessage]);

  const handleTogglePlay = async () => {
    if (!message?.audio_storage_path) return;
    try {
      let url = signedAudioUrl;
      if (!url) {
        url = await getSignedAudioUrl(message.id, message.audio_storage_path);
        setSignedAudioUrl(url);
      }
      if (!url) {
        Alert.alert('Audio Unavailable', 'Unable to load secure voice recording.');
        return;
      }
      if (playerStatus.playing) {
        player.pause();
      } else {
        await setAudioModeAsync({
          allowsRecording: false,
          playsInSilentMode: true,
        });
        player.play();
      }
    } catch {
      Alert.alert('Playback Error', 'Could not play voice recording.');
    }
  };

  const handleAcknowledge = async () => {
    if (!message) return;
    setBusy(true);
    try {
      const updated = await acknowledgeFamilyMessage(message.id, 'acknowledged');
      if (updated) {
        setMessage((prev) => (prev ? { ...prev, ...updated } : prev));
      }
    } finally {
      setBusy(false);
    }
  };

  const handleCallSender = () => {
    const phone = message?.senderProfile?.phone_number?.trim();
    if (!phone) {
      Alert.alert(
        'Phone Unavailable',
        'The sender has not added a phone number to their Family Connect profile.'
      );
      return;
    }
    void Linking.openURL(`tel:${phone}`);
  };

  const handleOpenMaps = () => {
    if (!message?.location_url) return;
    void Linking.openURL(message.location_url);
  };

  const handleSendTextReply = async () => {
    if (!message || !user || !replyText.trim()) return;
    const recipientId =
      message.sender_id === user.id ? message.recipient_id : message.sender_id;
    setBusy(true);
    try {
      await sendFamilyMessage({
        linkId: message.link_id,
        recipientId,
        messageType: 'text',
        transcript: replyText.trim(),
        language: settings.language,
      });
      setReplyText('');
      Alert.alert('Sent', 'Your reply has been sent.');
    } catch (err) {
      Alert.alert(
        'Reply Failed',
        err instanceof Error ? err.message : 'Unable to send reply.'
      );
    } finally {
      setBusy(false);
    }
  };

  const handleVoiceReply = async () => {
    if (!message || !user) return;
    if (!isRecording) {
      const perm = await requestRecordingPermissionsAsync();
      if (!perm.granted) {
        Alert.alert('Microphone Needed', 'Please allow microphone access.');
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
      return;
    }
    setBusy(true);
    try {
      await audioRecorder.stop();
      setIsRecording(false);
      const durationMs = Math.max(1000, Date.now() - recordStartMs);
      const recipientId =
        message.sender_id === user.id ? message.recipient_id : message.sender_id;
      await sendFamilyMessage({
        linkId: message.link_id,
        recipientId,
        messageType: 'voice',
        transcript: replyText.trim() || 'Voice reply',
        language: settings.language,
        audioUri: audioRecorder.uri ?? undefined,
        audioDurationMs: durationMs,
      });
      setReplyText('');
      Alert.alert('Sent', 'Voice reply sent.');
    } catch (err) {
      Alert.alert(
        'Voice Reply Failed',
        err instanceof Error ? err.message : 'Unable to send voice reply.'
      );
    } finally {
      setIsRecording(false);
      setBusy(false);
    }
  };

  return (
    <SafeAreaView
      edges={['top', 'left', 'right', 'bottom']}
      style={[styles.container, { backgroundColor: SOSColors.background }]}>
      <ScreenHeader
        title={message?.is_emergency ? fc.emergencyAlert : fc.voiceTitle}
        subtitle={
          message?.senderProfile
            ? `${message.senderProfile.display_name} (@${message.senderProfile.username})`
            : undefined
        }
        onBack={() => router.back()}
      />

      {loading ? (
        <View style={styles.center}>
          <ActivityIndicator size="large" color={TEAL} />
        </View>
      ) : !message ? (
        <View style={styles.center}>
          <Text style={styles.bodyText}>Message not found or access denied.</Text>
        </View>
      ) : (
        <ScrollView contentContainerStyle={styles.scrollContent}>
          {message.is_emergency && (
            <View style={styles.emergencyBanner}>
              <Ionicons name="warning" size={26} color="#FFFFFF" />
              <Text style={styles.emergencyBannerText}>{fc.emergencyAlert}</Text>
            </View>
          )}

          <View style={styles.card}>
            <Text style={styles.senderName}>
              {message.senderProfile?.display_name ?? 'Family Member'}
            </Text>
            <Text style={styles.metaText}>
              @{message.senderProfile?.username ?? 'user'} •{' '}
              {message.created_at.replace('T', ' ').slice(0, 16)}
            </Text>
            <Text style={styles.metaText}>
              Type: {message.message_type} • Status: {message.delivery_status}
            </Text>

            <View style={styles.transcriptBox}>
              <Text style={styles.transcriptText}>
                {message.transcript || 'Voice recording attached'}
              </Text>
            </View>

            {message.audio_storage_path && (
              <Pressable
                onPress={() => void handleTogglePlay()}
                style={styles.playBtn}>
                <Ionicons
                  name={playerStatus.playing ? 'stop' : 'play'}
                  size={22}
                  color="#04121F"
                />
                <Text style={styles.playBtnText}>
                  {playerStatus.playing ? fc.stopVoice : fc.playVoice}
                </Text>
              </Pressable>
            )}

            {message.location_url && (
              <Pressable onPress={handleOpenMaps} style={styles.secondaryBtn}>
                <Ionicons name="location" size={20} color={TEAL} />
                <Text style={styles.secondaryBtnText}>{fc.openLocation}</Text>
              </Pressable>
            )}

            <View style={styles.rowBtns}>
              <Pressable
                onPress={handleCallSender}
                style={[styles.secondaryBtn, { flex: 1 }]}>
                <Ionicons name="call" size={20} color={TEAL} />
                <Text style={styles.secondaryBtnText}>{fc.callSender}</Text>
              </Pressable>

              {message.recipient_id === user?.id && (
                <Pressable
                  onPress={() => void handleAcknowledge()}
                  disabled={busy || message.delivery_status === 'acknowledged'}
                  style={[
                    styles.ackBtn,
                    { flex: 1 },
                    message.delivery_status === 'acknowledged' && { opacity: 0.65 },
                  ]}>
                  <Ionicons name="checkmark-circle" size={20} color="#FFFFFF" />
                  <Text style={styles.ackBtnText}>
                    {message.delivery_status === 'acknowledged'
                      ? fc.acknowledged
                      : fc.acknowledgeEmergency}
                  </Text>
                </Pressable>
              )}
            </View>
          </View>

          <View style={styles.card}>
            <Text style={styles.senderName}>{fc.replyText}</Text>
            <TextInput
              value={replyText}
              onChangeText={setReplyText}
              placeholder={fc.messagePlaceholder}
              placeholderTextColor={SOSColors.textSecondary}
              multiline
              style={styles.input}
            />
            <View style={styles.rowBtns}>
              <Pressable
                onPress={() => void handleVoiceReply()}
                disabled={busy}
                style={[
                  styles.voiceReplyBtn,
                  { flex: 1 },
                  isRecording && { backgroundColor: '#EF4444' },
                ]}>
                <Ionicons
                  name={isRecording ? 'stop-circle' : 'mic'}
                  size={20}
                  color="#FFFFFF"
                />
                <Text style={styles.ackBtnText}>
                  {isRecording ? fc.stopAndSend : fc.replyVoice}
                </Text>
              </Pressable>
              <Pressable
                onPress={() => void handleSendTextReply()}
                disabled={busy || !replyText.trim()}
                style={[
                  styles.playBtn,
                  { flex: 1 },
                  !replyText.trim() && { opacity: 0.5 },
                ]}>
                <Ionicons name="send" size={18} color="#04121F" />
                <Text style={styles.playBtnText}>{fc.sendText}</Text>
              </Pressable>
            </View>
          </View>
        </ScrollView>
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: Spacing.lg },
  scrollContent: { padding: Spacing.md, gap: Spacing.md, paddingBottom: 40 },
  emergencyBanner: {
    backgroundColor: '#DC2626',
    borderRadius: Radii.md,
    padding: Spacing.md,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
  },
  emergencyBannerText: { fontSize: 18, fontWeight: '800', color: '#FFFFFF' },
  card: {
    backgroundColor: SOSColors.surface,
    borderRadius: Radii.lg,
    borderWidth: 1,
    borderColor: SOSColors.border,
    padding: Spacing.md,
    gap: Spacing.sm,
  },
  senderName: { ...Typography.h3, color: '#F8FAFC' },
  metaText: { fontSize: 13, color: SOSColors.textSecondary },
  bodyText: { fontSize: 16, color: '#E2E8F0' },
  transcriptBox: {
    backgroundColor: '#050C1B',
    borderRadius: Radii.md,
    padding: Spacing.md,
    borderWidth: 1,
    borderColor: SOSColors.border,
  },
  transcriptText: { fontSize: 18, lineHeight: 26, color: '#F8FAFC', fontWeight: '500' },
  playBtn: {
    minHeight: 50,
    borderRadius: Radii.md,
    backgroundColor: TEAL,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  playBtnText: { fontSize: 16, fontWeight: '700', color: '#04121F' },
  secondaryBtn: {
    minHeight: 48,
    borderRadius: Radii.md,
    backgroundColor: '#081226',
    borderWidth: 1,
    borderColor: TEAL,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingHorizontal: 10,
  },
  secondaryBtnText: { fontSize: 15, fontWeight: '700', color: TEAL },
  ackBtn: {
    minHeight: 48,
    borderRadius: Radii.md,
    backgroundColor: '#10B981',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingHorizontal: 10,
  },
  voiceReplyBtn: {
    minHeight: 50,
    borderRadius: Radii.md,
    backgroundColor: '#0D9488',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  ackBtnText: { fontSize: 15, fontWeight: '700', color: '#FFFFFF' },
  rowBtns: { flexDirection: 'row', gap: Spacing.sm },
  input: {
    backgroundColor: '#050C1B',
    borderColor: SOSColors.border,
    borderWidth: 1,
    borderRadius: Radii.md,
    padding: Spacing.md,
    color: '#F8FAFC',
    fontSize: 16,
    minHeight: 72,
    textAlignVertical: 'top',
  },
});
