import { Ionicons } from '@expo/vector-icons';
import { Image } from 'expo-image';
import * as ImagePicker from 'expo-image-picker';
import { useSegments } from 'expo-router';
import * as Speech from 'expo-speech';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Alert,
  Animated,
  AppState,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import {
  SafeAreaView,
  useSafeAreaInsets,
} from 'react-native-safe-area-context';

import {
  createEmptyChatSession,
  generateChatTitle,
  loadChatSessions,
  makeChatId,
  persistChatImageLocally,
  saveChatSessions,
  type ChatSession,
  type StoredChatMessage,
} from '@/ai/chat-history-store';
import { extractPrescriptionWithGemini } from '@/ai/gemini-prescription';
import { matchMedicineByName } from '@/ai/medicine-database';
import {
  askMedicineChat,
  fetchMedicineGuide,
} from '@/ai/medicine-guide';
import {
  buildSpokenMedicineAnswer,
  CHAT_VOICE_LANGUAGES,
  detectTtsLocaleFromText,
  getChatVoiceLanguage,
  VOICE_SPEED_OPTIONS,
} from '@/ai/voice-chat-config';
import {
  requestAndroidMicrophonePermission,
  stopNativeVoiceSosTest,
  subscribeToNativeVoiceTestProgress,
  testNativeVoiceSosRecognition,
} from '@/sos/native-sos-bridge';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { FadeSlideIn, TypingDots } from '@/components/ui/Motion';
import { FloatingAiGreetingBubble } from '@/components/ai/FloatingAiGreetingBubble';
import { useAppState } from '@/hooks/use-app-state';
import { useAppTheme } from '@/hooks/use-app-theme';
import { Radii, Shadows, Spacing, Typography } from '@/theme';
import type { ExtractedMedicine } from '@/types';

const EXCLUDED_SEGMENTS = new Set([
  'onboarding',
  'auth',
  'hidden-sos',
  'sos-history',
  'scanner',
  'hospitals',
]);

const QUICK_QUESTIONS = [
  'What is this medicine used for?',
  'What are common side effects?',
  'Should I take it before or after food?',
  'What precautions should I know?',
];

function ChatImageThumb({ uri }: { uri: string }) {
  const [missing, setMissing] = useState(false);

  if (missing) {
    return (
      <View
        style={[
          styles.missingImageBox,
          { backgroundColor: 'rgba(255,255,255,0.16)' },
        ]}>
        <Ionicons name="image-outline" size={16} color="#FFFFFF" />
        <Text style={[Typography.small, { color: '#FFFFFF' }]}>
          Image unavailable
        </Text>
      </View>
    );
  }

  return (
    <Image
      source={{ uri }}
      style={styles.msgImage}
      contentFit="cover"
      onError={() => setMissing(true)}
    />
  );
}

export function FloatingMedicineChatbox() {
  const { colors } = useAppTheme();
  const { user, setIsAiChatOpen } = useAppState();
  const userId = user?.id;
  const segments = useSegments();
  const insets = useSafeAreaInsets();

  const segmentList = segments as string[];
  const topSegment = segmentList[0] ?? '';
  const secondSegment = segmentList[1] ?? '';
  const isHidden = EXCLUDED_SEGMENTS.has(topSegment);
  const isTabScreen = topSegment === '(tabs)';
  const isHomeScreen =
    isTabScreen && (secondSegment === '' || secondSegment === 'index');

  const [open, setOpen] = useState(false);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [greetingVisible, setGreetingVisible] = useState(false);
  const hasShownGreetingRef = useRef(false);

  useEffect(() => {
    setIsAiChatOpen(open || historyOpen);
    return () => {
      setIsAiChatOpen(false);
    };
  }, [open, historyOpen, setIsAiChatOpen]);

  useEffect(() => {
    if (!isHomeScreen || open || hasShownGreetingRef.current) {
      return;
    }
    hasShownGreetingRef.current = true;
    const showTimer = setTimeout(() => {
      setGreetingVisible(true);
    }, 350);
    return () => {
      clearTimeout(showTimer);
    };
  }, [isHomeScreen, open]);

  const [sessions, setSessions] = useState<ChatSession[]>([]);
  const [currentSessionId, setCurrentSessionId] = useState<string>('');
  const [previewUri, setPreviewUri] = useState<string | null>(null);
  const [analyzingImage, setAnalyzingImage] = useState(false);
  const [sendingChat, setSendingChat] = useState(false);
  const [question, setQuestion] = useState('');

  // Multilingual Voice Mode state (STT + TTS)
  const [voiceModeEnabled, setVoiceModeEnabled] = useState(false);
  const [voiceLangId, setVoiceLangId] = useState<string>('auto');
  const [showLangPicker, setShowLangPicker] = useState(false);
  const [speechRate, setSpeechRate] = useState<number>(1.0);
  const [isListening, setIsListening] = useState(false);
  const [listeningPartial, setListeningPartial] = useState('');
  const [voiceError, setVoiceError] = useState<string | null>(null);
  const [speakingMsgId, setSpeakingMsgId] = useState<string | null>(null);
  const [speechPaused, setSpeechPaused] = useState(false);

  const [micPulseAnim] = useState(() => new Animated.Value(1));

  useEffect(() => {
    if (!isListening) {
      micPulseAnim.setValue(1);
      return;
    }
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(micPulseAnim, {
          toValue: 1.14,
          duration: 500,
          useNativeDriver: true,
        }),
        Animated.timing(micPulseAnim, {
          toValue: 1,
          duration: 500,
          useNativeDriver: true,
        }),
      ])
    );
    loop.start();
    return () => {
      loop.stop();
      micPulseAnim.setValue(1);
    };
  }, [isListening, micPulseAnim]);

  const voiceLang = useMemo(
    () => getChatVoiceLanguage(voiceLangId),
    [voiceLangId]
  );

  // Stop speech/mic safely when modal closes, app backgrounds, or unmounts
  useEffect(() => {
    if (!open) {
      void Speech.stop().catch(() => {});
      void stopNativeVoiceSosTest().catch(() => {});
    }
    const sub = AppState.addEventListener('change', (nextState) => {
      if (nextState !== 'active') {
        void Speech.stop().catch(() => {});
        void stopNativeVoiceSosTest().catch(() => {});
      }
    });
    return () => {
      sub.remove();
      void Speech.stop().catch(() => {});
      void stopNativeVoiceSosTest().catch(() => {});
    };
  }, [open]);

  const speakAiMessage = useCallback(
    (msg: StoredChatMessage) => {
      const spoken = buildSpokenMedicineAnswer(msg.text, msg.safetyReminder);
      if (!spoken) return;
      void Speech.stop().catch(() => {});
      setSpeakingMsgId(msg.id);
      setSpeechPaused(false);
      const locale =
        voiceLang.id === 'auto'
          ? detectTtsLocaleFromText(spoken, 'en-IN')
          : voiceLang.ttsLocale;
      Speech.speak(spoken, {
        language: locale,
        rate: speechRate,
        onDone: () => {
          setSpeakingMsgId((prev) => (prev === msg.id ? null : prev));
          setSpeechPaused(false);
        },
        onStopped: () => {
          setSpeakingMsgId((prev) => (prev === msg.id ? null : prev));
          setSpeechPaused(false);
        },
        onError: () => {
          setSpeakingMsgId((prev) => (prev === msg.id ? null : prev));
          setSpeechPaused(false);
        },
      });
    },
    [speechRate, voiceLang]
  );

  const handleTogglePauseResume = useCallback(async () => {
    try {
      if (speechPaused) {
        await Speech.resume();
        setSpeechPaused(false);
      } else {
        await Speech.pause();
        setSpeechPaused(true);
      }
    } catch {
      void Speech.stop().catch(() => {});
      setSpeakingMsgId(null);
      setSpeechPaused(false);
    }
  }, [speechPaused]);

  const handleStopSpeaking = useCallback(() => {
    void Speech.stop().catch(() => {});
    setSpeakingMsgId(null);
    setSpeechPaused(false);
  }, []);

  const handleToggleMic = useCallback(async () => {
    setVoiceError(null);
    if (isListening) {
      await stopNativeVoiceSosTest().catch(() => {});
      setIsListening(false);
      return;
    }
    // Interrupt AI voice before listening
    if (speakingMsgId) {
      handleStopSpeaking();
    }
    const micGranted = await requestAndroidMicrophonePermission();
    if (!micGranted) {
      setVoiceError('Microphone permission denied. Allow microphone access to use voice input.');
      return;
    }
    setIsListening(true);
    setListeningPartial('');
    const unsub = subscribeToNativeVoiceTestProgress((ev) => {
      if (ev.transcript) {
        setListeningPartial(ev.transcript);
      }
    });
    try {
      const result = await testNativeVoiceSosRecognition(
        '__chat_voice__',
        voiceLang.sttLocale
      );
      if (result.transcript && result.transcript.trim()) {
        const recognized = result.transcript.trim();
        setQuestion((prev) => (prev.trim() ? `${prev.trim()} ${recognized}` : recognized));
        setVoiceError(null);
      } else if (!result.recognizedSpeech) {
        setVoiceError(
          result.error ||
            `Could not recognize speech (${voiceLang.label}). Check microphone or language pack.`
        );
      } else {
        setVoiceError('No speech detected. Please tap the mic and speak clearly.');
      }
    } catch {
      setVoiceError('Voice recognition is unavailable on this device.');
    } finally {
      unsub();
      setIsListening(false);
      setListeningPartial('');
    }
  }, [handleStopSpeaking, isListening, speakingMsgId, voiceLang]);

  const handleCancelListening = useCallback(() => {
    void stopNativeVoiceSosTest().catch(() => {});
    setIsListening(false);
    setListeningPartial('');
    setVoiceError(null);
  }, []);

  const scrollRef = useRef<React.ComponentRef<typeof ScrollView>>(null);

  // Load user-scoped chat sessions whenever user changes
  useEffect(() => {
    let mounted = true;
    void loadChatSessions(userId).then((loaded) => {
      if (!mounted) return;
      if (loaded.length > 0) {
        setSessions(loaded);
        setCurrentSessionId(loaded[0].id);
      } else {
        const fresh = createEmptyChatSession(userId);
        setSessions([fresh]);
        setCurrentSessionId(fresh.id);
      }
    });
    return () => {
      mounted = false;
    };
  }, [userId]);

  const currentSession = useMemo(
    () =>
      sessions.find((s) => s.id === currentSessionId) ??
      sessions[0] ??
      createEmptyChatSession(userId),
    [sessions, currentSessionId, userId]
  );

  const messages = currentSession.messages;
  const activeMedicine = currentSession.activeMedicine;

  const commitSessionUpdate = useCallback(
    (
      sessionId: string,
      updater: (session: ChatSession) => ChatSession
    ) => {
      setSessions((prev) => {
        const exists = prev.some((s) => s.id === sessionId);
        const base = exists ? prev : [currentSession, ...prev];
        const next = base
          .map((s) => (s.id === sessionId ? updater(s) : s))
          .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
        void saveChatSessions(userId, next);
        return next;
      });
    },
    [currentSession, userId]
  );

  const handleNewChat = () => {
    const fresh = createEmptyChatSession(userId);
    setSessions((prev) => {
      const next = [fresh, ...prev];
      void saveChatSessions(userId, next);
      return next;
    });
    setCurrentSessionId(fresh.id);
    setPreviewUri(null);
    setHistoryOpen(false);
  };

  const handleDeleteSession = (session: ChatSession) => {
    Alert.alert(
      'Delete Conversation',
      `Delete "${session.title}" from chat history?`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete',
          style: 'destructive',
          onPress: () => {
            setSessions((prev) => {
              const remaining = prev.filter((s) => s.id !== session.id);
              const next =
                remaining.length > 0
                  ? remaining
                  : [createEmptyChatSession(userId)];
              if (currentSessionId === session.id) {
                setCurrentSessionId(next[0].id);
              }
              void saveChatSessions(userId, next);
              return next;
            });
          },
        },
      ]
    );
  };

  const handleClearAllHistory = () => {
    Alert.alert(
      'Clear All Chat History',
      'Delete all saved AI Medicine Chat conversations and image previews?',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Clear All',
          style: 'destructive',
          onPress: () => {
            const fresh = createEmptyChatSession(userId);
            setSessions([fresh]);
            setCurrentSessionId(fresh.id);
            void saveChatSessions(userId, [fresh]);
            setHistoryOpen(false);
          },
        },
      ]
    );
  };

  const fabBottom = useMemo(
    () => (isTabScreen ? 76 + insets.bottom : 18 + insets.bottom),
    [isTabScreen, insets.bottom]
  );

  if (isHidden) {
    return null;
  }

  const pickImage = async (source: 'camera' | 'gallery') => {
    try {
      if (source === 'camera') {
        const perm = await ImagePicker.requestCameraPermissionsAsync();
        if (!perm.granted) {
          Alert.alert(
            'Camera Permission Needed',
            'Please allow camera access to capture a medicine or prescription photo.'
          );
          return;
        }
        const res = await ImagePicker.launchCameraAsync({
          mediaTypes: ['images'],
          quality: 0.72,
        });
        if (!res.canceled && res.assets?.[0]?.uri) {
          setPreviewUri(res.assets[0].uri);
        }
      } else {
        const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
        if (!perm.granted) {
          Alert.alert(
            'Photo Permission Needed',
            'Please allow gallery access to upload a medicine photo.'
          );
          return;
        }
        const res = await ImagePicker.launchImageLibraryAsync({
          mediaTypes: ['images'],
          quality: 0.72,
        });
        if (!res.canceled && res.assets?.[0]?.uri) {
          setPreviewUri(res.assets[0].uri);
        }
      }
    } catch (err) {
      Alert.alert(
        'Image Error',
        err instanceof Error ? err.message : 'Unable to select image.'
      );
    }
  };

  const handleAnalyzeImage = async (retryImageUri?: string) => {
    const sourceUri = retryImageUri ?? previewUri;
    if (!sourceUri || analyzingImage) return;
    setAnalyzingImage(true);
    if (!retryImageUri) {
      setPreviewUri(null);
    }

    const sessionId = currentSession.id;
    const durableUri = retryImageUri
      ? retryImageUri
      : await persistChatImageLocally(sourceUri);
    const nowIso = new Date().toISOString();

    if (!retryImageUri) {
      const userImgMsg: StoredChatMessage = {
        id: makeChatId('user-img'),
        role: 'user',
        text: 'Uploaded a medicine / prescription image for analysis.',
        imageUri: durableUri,
        timestamp: nowIso,
      };
      commitSessionUpdate(sessionId, (s) => ({
        ...s,
        title:
          s.title === 'New Medicine Chat'
            ? generateChatTitle(userImgMsg.text, true)
            : s.title,
        messages: [...s.messages, userImgMsg],
        updatedAt: nowIso,
      }));
    }

    try {
      const extraction = await extractPrescriptionWithGemini(durableUri);
      const identified = extraction.medicines.find(
        (m) => m.name.trim().length > 0
      );

      if (!identified) {
        const unclearMsg: StoredChatMessage = {
          id: makeChatId('ai-unclear'),
          role: 'assistant',
          isUncertain: true,
          seekDoctorAdvice: true,
          timestamp: new Date().toISOString(),
          text:
            extraction.statusMessage ||
            'Unable to identify the medicine confidently from this image. Please take a clearer photo or type the medicine name directly.',
        };
        commitSessionUpdate(sessionId, (s) => ({
          ...s,
          messages: [...s.messages, unclearMsg],
          updatedAt: unclearMsg.timestamp,
        }));
        return;
      }

      const guideRes = await fetchMedicineGuide(identified);
      const guide = guideRes.guide;

      const lines: string[] = [
        `Medicine: ${identified.name}${
          identified.strength ? ` (${identified.strength})` : ''
        }${identified.dosage ? ` • ${identified.dosage}` : ''}`,
      ];

      if (identified.needsManualVerification || identified.confidence === 'low') {
        lines.push(
          'Note: Identification confidence is low — please verify the exact name and strength on the package or with a pharmacist.'
        );
      }

      if (guide) {
        lines.push(`Purpose: ${guide.generalPurpose}`);
        if (guide.whyDoctorMightPrescribe) {
          lines.push(`Why prescribed: ${guide.whyDoctorMightPrescribe}`);
        }
        if (
          identified.frequency ||
          identified.instructions ||
          guide.foodInstructions
        ) {
          lines.push(
            `Timing / Usage: ${[
              identified.frequency,
              identified.instructions,
              guide.foodInstructions,
            ]
              .filter(Boolean)
              .join(' • ')}`
          );
        }
        if (guide.commonSideEffects.length > 0) {
          lines.push(
            `Common side effects: ${guide.commonSideEffects.slice(0, 4).join(', ')}`
          );
        }
        if (guide.importantPrecautions.length > 0) {
          lines.push(
            `Precautions: ${guide.importantPrecautions.slice(0, 3).join('; ')}`
          );
        }
      } else if (guideRes.error) {
        lines.push(guideRes.error);
      }

      const replyMsg: StoredChatMessage = {
        id: makeChatId('ai-guide'),
        role: 'assistant',
        text: lines.join('\n\n'),
        timestamp: new Date().toISOString(),
        isUncertain:
          identified.needsManualVerification || Boolean(guide?.isUncertain),
        safetyReminder:
          'You can ask follow-up questions below. Always verify with a doctor or pharmacist.',
      };

      commitSessionUpdate(sessionId, (s) => ({
        ...s,
        title:
          s.title === 'New Medicine Chat' || s.title === 'Medicine Photo Analysis'
            ? identified.name
            : s.title,
        activeMedicine: identified,
        messages: [...s.messages, replyMsg],
        updatedAt: replyMsg.timestamp,
      }));
    } catch (err) {
      const errMsg: StoredChatMessage = {
        id: makeChatId('ai-err'),
        role: 'assistant',
        isUncertain: true,
        failed: true,
        retryImageUri: durableUri,
        timestamp: new Date().toISOString(),
        text:
          err instanceof Error
            ? err.message
            : 'Unable to analyze medicine image right now.',
      };
      commitSessionUpdate(sessionId, (s) => ({
        ...s,
        messages: [...s.messages, errMsg],
        updatedAt: errMsg.timestamp,
      }));
    } finally {
      setAnalyzingImage(false);
    }
  };

  const handleSendQuestion = async (
    overrideText?: string,
    isRetry = false
  ) => {
    const q = (overrideText ?? question).trim();
    if (!q || sendingChat) return;
    if (!overrideText) setQuestion('');

    const sessionId = currentSession.id;
    const nowIso = new Date().toISOString();

    let nextHistory = messages;
    if (!isRetry) {
      const userMsg: StoredChatMessage = {
        id: makeChatId('user'),
        role: 'user',
        text: q,
        timestamp: nowIso,
      };
      nextHistory = [...messages, userMsg];
      commitSessionUpdate(sessionId, (s) => ({
        ...s,
        title:
          s.title === 'New Medicine Chat'
            ? generateChatTitle(q, false)
            : s.title,
        messages: [...s.messages, userMsg],
        updatedAt: nowIso,
      }));
    }

    let targetMed: ExtractedMedicine | null = activeMedicine;
    if (!targetMed) {
      const matched = matchMedicineByName(q);
      if (matched) {
        targetMed = {
          id: matched.id,
          name: matched.name,
          confidence: 'medium',
          needsManualVerification: false,
        };
      } else {
        targetMed = {
          id: 'general-query',
          name: q.slice(0, 60),
          confidence: 'low',
          needsManualVerification: true,
        };
      }
    }

    setSendingChat(true);
    try {
      const res = await askMedicineChat({
        medicine: targetMed,
        otherMedicines: [],
        question: q,
        history: nextHistory,
        preferredLanguage: voiceLang.promptName,
      });

      if (res.reply) {
        const aiMsg: StoredChatMessage = {
          id: makeChatId('ai'),
          role: 'assistant',
          text: res.reply.answer,
          timestamp: new Date().toISOString(),
          isUncertain: res.reply.isUncertain,
          seekDoctorAdvice: res.reply.seekDoctorAdvice,
          safetyReminder: res.reply.safetyReminder,
        };
        commitSessionUpdate(sessionId, (s) => ({
          ...s,
          activeMedicine: s.activeMedicine ?? targetMed,
          messages: [...s.messages, aiMsg],
          updatedAt: aiMsg.timestamp,
        }));
        if (voiceModeEnabled) {
          speakAiMessage(aiMsg);
        }
      } else {
        const errMsg: StoredChatMessage = {
          id: makeChatId('ai-err'),
          role: 'assistant',
          isUncertain: true,
          failed: true,
          retryQuestion: q,
          timestamp: new Date().toISOString(),
          text:
            res.error ??
            'Unable to reach the AI Medicine Guide right now. Please try again later.',
        };
        commitSessionUpdate(sessionId, (s) => ({
          ...s,
          messages: [...s.messages, errMsg],
          updatedAt: errMsg.timestamp,
        }));
      }
    } finally {
      setSendingChat(false);
    }
  };

  return (
    <>
      {!open && (
        <>
          <FloatingAiGreetingBubble
            visible={greetingVisible && isHomeScreen}
            bottomOffset={fabBottom + 56}
            displayName={user?.name}
            onDismiss={() => setGreetingVisible(false)}
            onPress={() => {
              setGreetingVisible(false);
              setOpen(true);
            }}
          />
          <Pressable
            onPress={() => {
              setGreetingVisible(false);
              setOpen(true);
            }}
            accessibilityLabel="Open AI Medicine Chatbox"
            style={({ pressed }) => [
              styles.fab,
              Shadows.scanFab,
              {
                bottom: fabBottom,
                backgroundColor: colors.primary,
                opacity: pressed ? 0.9 : 1,
                transform: [{ scale: pressed ? 0.96 : 1 }],
              },
            ]}>
            <Ionicons name="chatbubble-ellipses" size={19} color="#04101D" />
            <Text style={styles.fabLabel}>AI</Text>
          </Pressable>
        </>
      )}

      <Modal
        visible={open}
        animationType="slide"
        presentationStyle="fullScreen"
        onRequestClose={() => {
          if (historyOpen) {
            setHistoryOpen(false);
          } else {
            setOpen(false);
          }
        }}>
        <SafeAreaView
          edges={['top', 'bottom', 'left', 'right']}
          style={[styles.fullScreen, { backgroundColor: colors.background }]}>
          <KeyboardAvoidingView
            behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
            style={{ flex: 1 }}>
            {/* Full-Screen Header */}
            <View
              style={[
                styles.header,
                {
                  backgroundColor: colors.surface,
                  borderBottomColor: colors.border,
                },
              ]}>
              <Pressable
                onPress={() => {
                  if (historyOpen) {
                    setHistoryOpen(false);
                  } else {
                    setOpen(false);
                  }
                }}
                accessibilityLabel={historyOpen ? 'Back to chat' : 'Close chat'}
                style={styles.headerIconBtn}>
                <Ionicons name="arrow-back" size={22} color={colors.text} />
              </Pressable>

              <View style={{ flex: 1 }}>
                <Text
                  style={[Typography.h3, { color: colors.text }]}
                  numberOfLines={1}>
                  {historyOpen ? 'Chat History' : 'AI Medicine Chat'}
                </Text>
                <Text
                  style={[Typography.small, { color: colors.textSecondary }]}
                  numberOfLines={1}>
                  {historyOpen
                    ? `${sessions.length} saved conversation${
                        sessions.length === 1 ? '' : 's'
                      }`
                    : activeMedicine
                      ? `Medicine: ${activeMedicine.name}${
                          activeMedicine.strength
                            ? ` (${activeMedicine.strength})`
                            : ''
                        }`
                      : 'Ask questions or scan a medicine photo'}
                </Text>
              </View>

              {!historyOpen && (
                <>
                  <Pressable
                    onPress={handleNewChat}
                    accessibilityLabel="New Chat"
                    style={styles.headerActionPill}>
                    <Ionicons
                      name="add-circle-outline"
                      size={18}
                      color={colors.primary}
                    />
                    <Text
                      style={[
                        Typography.small,
                        { color: colors.primary, fontWeight: '700' },
                      ]}>
                      New
                    </Text>
                  </Pressable>
                  <Pressable
                    onPress={() => setHistoryOpen(true)}
                    accessibilityLabel="Chat History"
                    style={styles.headerIconBtn}>
                    <Ionicons
                      name="time-outline"
                      size={22}
                      color={colors.text}
                    />
                  </Pressable>
                </>
              )}

              {historyOpen && sessions.length > 0 && (
                <Pressable
                  onPress={handleClearAllHistory}
                  accessibilityLabel="Clear All History"
                  style={styles.headerIconBtn}>
                  <Ionicons
                    name="trash-outline"
                    size={20}
                    color={colors.error}
                  />
                </Pressable>
              )}
            </View>

            {historyOpen ? (
              <ScrollView contentContainerStyle={styles.historyScroll}>
                {sessions.map((sess) => {
                  const isCurrent = sess.id === currentSession.id;
                  const imgCount = sess.messages.filter((m) => m.imageUri).length;
                  return (
                    <Pressable
                      key={sess.id}
                      onPress={() => {
                        setCurrentSessionId(sess.id);
                        setHistoryOpen(false);
                      }}>
                      <View
                        style={[
                          styles.historyCard,
                          {
                            backgroundColor: colors.surface,
                            borderColor: isCurrent
                              ? colors.primary
                              : colors.border,
                          },
                        ]}>
                        <View style={{ flex: 1, gap: 3 }}>
                          <View style={styles.historyTitleRow}>
                            <Text
                              style={[
                                Typography.bodyMedium,
                                { color: colors.text, flex: 1 },
                              ]}
                              numberOfLines={1}>
                              {sess.title}
                            </Text>
                            {isCurrent && (
                              <Badge label="Current" tone="primary" />
                            )}
                          </View>
                          <Text
                            style={[
                              Typography.small,
                              { color: colors.textSecondary },
                            ]}>
                            {sess.messages.length} messages
                            {imgCount > 0 ? ` • ${imgCount} photo(s)` : ''} •{' '}
                            {new Date(sess.updatedAt).toLocaleString()}
                          </Text>
                        </View>
                        <Pressable
                          onPress={(e) => {
                            e.stopPropagation();
                            handleDeleteSession(sess);
                          }}
                          accessibilityLabel={`Delete ${sess.title}`}
                          style={styles.headerIconBtn}>
                          <Ionicons
                            name="trash-outline"
                            size={18}
                            color={colors.error}
                          />
                        </Pressable>
                      </View>
                    </Pressable>
                  );
                })}
              </ScrollView>
            ) : (
              <>
                {/* Compact Educational Disclaimer */}
                <View
                  style={[
                    styles.compactDisclaimer,
                    {
                      backgroundColor: colors.primarySoft,
                      borderBottomColor: colors.border,
                    },
                  ]}>
                  <Ionicons
                    name="shield-checkmark-outline"
                    size={15}
                    color={colors.primaryDark}
                  />
                  <Text
                    style={[
                      Typography.small,
                      { color: colors.primaryDark, flex: 1, lineHeight: 16 },
                    ]}>
                    Educational only — always confirm doses and safety with a doctor or pharmacist.
                  </Text>
                </View>

                {/* Multilingual Voice Mode Toolbar */}
                <View
                  style={[
                    styles.voiceToolbar,
                    {
                      backgroundColor: colors.surface,
                      borderBottomColor: colors.border,
                    },
                  ]}>
                  <Pressable
                    onPress={() => {
                      const next = !voiceModeEnabled;
                      setVoiceModeEnabled(next);
                      if (!next && speakingMsgId) {
                        handleStopSpeaking();
                      }
                    }}
                    accessibilityLabel="Toggle Voice Mode"
                    style={[
                      styles.voiceModePill,
                      {
                        backgroundColor: voiceModeEnabled
                          ? colors.primary
                          : colors.background,
                        borderColor: voiceModeEnabled
                          ? colors.primary
                          : colors.border,
                      },
                    ]}>
                    <Ionicons
                      name={voiceModeEnabled ? 'volume-high' : 'volume-mute-outline'}
                      size={15}
                      color={voiceModeEnabled ? '#FFFFFF' : colors.textSecondary}
                    />
                    <Text
                      style={[
                        Typography.small,
                        {
                          color: voiceModeEnabled ? '#FFFFFF' : colors.text,
                          fontWeight: '700',
                        },
                      ]}>
                      Voice Mode {voiceModeEnabled ? 'ON' : 'OFF'}
                    </Text>
                  </Pressable>

                  <Pressable
                    onPress={() => setShowLangPicker((v) => !v)}
                    accessibilityLabel="Select voice language"
                    style={[
                      styles.voiceModePill,
                      {
                        backgroundColor: colors.background,
                        borderColor: colors.border,
                      },
                    ]}>
                    <Ionicons
                      name="language-outline"
                      size={15}
                      color={colors.primary}
                    />
                    <Text
                      style={[
                        Typography.small,
                        { color: colors.text, fontWeight: '600' },
                      ]}>
                      {voiceLang.nativeLabel}
                    </Text>
                    <Ionicons
                      name={showLangPicker ? 'chevron-up' : 'chevron-down'}
                      size={13}
                      color={colors.textSecondary}
                    />
                  </Pressable>

                  <Pressable
                    onPress={() => {
                      const idx = VOICE_SPEED_OPTIONS.indexOf(
                        speechRate as (typeof VOICE_SPEED_OPTIONS)[number]
                      );
                      const next =
                        VOICE_SPEED_OPTIONS[(idx + 1) % VOICE_SPEED_OPTIONS.length];
                      setSpeechRate(next);
                    }}
                    accessibilityLabel="Change speech speed"
                    style={[
                      styles.speedPill,
                      {
                        backgroundColor: colors.background,
                        borderColor: colors.border,
                      },
                    ]}>
                    <Text
                      style={[
                        Typography.small,
                        { color: colors.primary, fontWeight: '700' },
                      ]}>
                      {speechRate.toFixed(2).replace(/\.00$/, '.0')}×
                    </Text>
                  </Pressable>
                </View>

                {showLangPicker && (
                  <ScrollView
                    horizontal
                    showsHorizontalScrollIndicator={false}
                    style={[
                      styles.langPickerScroll,
                      {
                        backgroundColor: colors.surface,
                        borderBottomColor: colors.border,
                      },
                    ]}
                    contentContainerStyle={styles.langPickerRow}>
                    {CHAT_VOICE_LANGUAGES.map((lang) => {
                      const active = lang.id === voiceLangId;
                      return (
                        <Pressable
                          key={lang.id}
                          onPress={() => {
                            setVoiceLangId(lang.id);
                            setShowLangPicker(false);
                          }}
                          style={[
                            styles.langChip,
                            {
                              backgroundColor: active
                                ? colors.primary
                                : colors.background,
                              borderColor: active
                                ? colors.primary
                                : colors.border,
                            },
                          ]}>
                          <Text
                            style={[
                              Typography.small,
                              {
                                color: active ? '#FFFFFF' : colors.text,
                                fontWeight: active ? '700' : '500',
                              },
                            ]}>
                            {lang.nativeLabel}
                          </Text>
                        </Pressable>
                      );
                    })}
                  </ScrollView>
                )}

                {/* Scrollable Chat Conversation */}
                <ScrollView
                  ref={scrollRef}
                  style={{ flex: 1 }}
                  contentContainerStyle={styles.chatScroll}
                  keyboardShouldPersistTaps="handled"
                  onContentSizeChange={() =>
                    scrollRef.current?.scrollToEnd({ animated: true })
                  }>
                  {!messages.some((m) => m.id !== 'welcome') &&
                    !analyzingImage &&
                    !sendingChat && (
                      <FadeSlideIn offsetY={6} duration={180}>
                        <View
                          style={[
                            styles.greetingBubble,
                            {
                              backgroundColor: colors.surface,
                              borderColor: colors.border,
                            },
                          ]}>
                          <View style={styles.greetingIcon}>
                            <Ionicons
                              name="sparkles"
                              size={15}
                              color={colors.primary}
                            />
                          </View>
                          <Text
                            style={[
                              Typography.body,
                              { color: colors.text, flex: 1, lineHeight: 21 },
                            ]}>
                            Hi! I&apos;m MamoriRx AI, your personal medicine assistant.
                          </Text>
                        </View>
                      </FadeSlideIn>
                    )}

                  {messages
                    .filter((m) => m.id !== 'welcome')
                    .map((msg) => {
                    const isUser = msg.role === 'user';
                    return (
                      <FadeSlideIn key={msg.id} offsetY={8} duration={180}>
                        <View
                          style={[
                            styles.bubble,
                            isUser ? styles.userBubble : styles.aiBubble,
                            {
                              backgroundColor: isUser
                                ? colors.primary
                                : colors.surface,
                              borderColor: isUser
                                ? colors.primary
                                : colors.border,
                            },
                          ]}>
                          {!isUser && (
                            <View style={styles.aiMetaRow}>
                              <Text
                                style={[
                                  Typography.small,
                                  { color: colors.primary, fontWeight: '700' },
                                ]}>
                                MamoriRx AI
                              </Text>
                              {msg.isUncertain && (
                                <Badge label="Verify Manually" tone="warning" />
                              )}
                            </View>
                          )}

                          {msg.imageUri && <ChatImageThumb uri={msg.imageUri} />}

                          <Text
                            style={[
                              Typography.body,
                              {
                                color: isUser ? '#FFFFFF' : colors.text,
                                lineHeight: 21,
                              },
                            ]}>
                            {msg.text}
                          </Text>

                          {msg.safetyReminder && (
                            <Text
                              style={[
                                Typography.small,
                                {
                                  color: isUser
                                    ? 'rgba(255,255,255,0.85)'
                                    : colors.textSecondary,
                                  marginTop: 6,
                                },
                              ]}>
                              {msg.safetyReminder}
                            </Text>
                          )}

                          <View style={styles.bubbleFooter}>
                            <Text
                              style={[
                                Typography.small,
                                {
                                  color: isUser
                                    ? 'rgba(255,255,255,0.75)'
                                    : colors.textMuted,
                                  fontSize: 10,
                                },
                              ]}>
                              {new Date(msg.timestamp).toLocaleTimeString([], {
                                hour: '2-digit',
                                minute: '2-digit',
                              })}
                            </Text>
                            {!isUser && !msg.failed && (
                              <View style={styles.ttsControlsRow}>
                                {speakingMsgId === msg.id ? (
                                  <>
                                    <Pressable
                                      onPress={() => void handleTogglePauseResume()}
                                      accessibilityLabel={
                                        speechPaused ? 'Resume speech' : 'Pause speech'
                                      }
                                      style={[
                                        styles.ttsPill,
                                        { borderColor: colors.primary },
                                      ]}>
                                      <Ionicons
                                        name={speechPaused ? 'play' : 'pause'}
                                        size={13}
                                        color={colors.primary}
                                      />
                                      <Text
                                        style={[
                                          Typography.small,
                                          { color: colors.primary, fontWeight: '700' },
                                        ]}>
                                        {speechPaused ? 'Resume' : 'Pause'}
                                      </Text>
                                    </Pressable>
                                    <Pressable
                                      onPress={handleStopSpeaking}
                                      accessibilityLabel="Stop speech"
                                      style={[
                                        styles.ttsPill,
                                        { borderColor: colors.error },
                                      ]}>
                                      <Ionicons
                                        name="stop"
                                        size={13}
                                        color={colors.error}
                                      />
                                    </Pressable>
                                  </>
                                ) : (
                                  <Pressable
                                    onPress={() => speakAiMessage(msg)}
                                    accessibilityLabel="Read response aloud"
                                    style={[
                                      styles.ttsPill,
                                      { borderColor: colors.border },
                                    ]}>
                                    <Ionicons
                                      name="volume-high-outline"
                                      size={13}
                                      color={colors.primary}
                                    />
                                    <Text
                                      style={[
                                        Typography.small,
                                        { color: colors.primary, fontWeight: '600' },
                                      ]}>
                                      Listen
                                    </Text>
                                  </Pressable>
                                )}
                              </View>
                            )}
                            {msg.failed &&
                              (msg.retryQuestion || msg.retryImageUri) && (
                                <Pressable
                                  onPress={() => {
                                    if (msg.retryImageUri) {
                                      void handleAnalyzeImage(msg.retryImageUri);
                                    } else if (msg.retryQuestion) {
                                      void handleSendQuestion(
                                        msg.retryQuestion,
                                        true
                                      );
                                    }
                                  }}
                                  style={styles.retryPill}>
                                  <Ionicons
                                    name="refresh"
                                    size={13}
                                    color={colors.primary}
                                  />
                                  <Text
                                    style={[
                                      Typography.small,
                                      {
                                        color: colors.primary,
                                        fontWeight: '700',
                                      },
                                    ]}>
                                    Retry
                                  </Text>
                                </Pressable>
                              )}
                          </View>
                        </View>
                      </FadeSlideIn>
                    );
                  })}

                  {(analyzingImage || sendingChat) && (
                    <View
                      style={[
                        styles.bubble,
                        styles.aiBubble,
                        {
                          backgroundColor: colors.surface,
                          borderColor: colors.border,
                        },
                      ]}>
                      <View style={styles.loadingRow}>
                        <TypingDots color={colors.primary} />
                        <Text
                          style={[
                            Typography.small,
                            { color: colors.textSecondary },
                          ]}>
                          {analyzingImage
                            ? 'Analyzing medicine image...'
                            : 'MamoriRx AI is typing...'}
                        </Text>
                      </View>
                    </View>
                  )}
                </ScrollView>

                {/* Image Preview Before Sending */}
                {previewUri && (
                  <View
                    style={[
                      styles.previewBox,
                      {
                        backgroundColor: colors.surface,
                        borderColor: colors.border,
                      },
                    ]}>
                    <Image
                      source={{ uri: previewUri }}
                      style={styles.previewImg}
                      contentFit="cover"
                    />
                    <View style={{ flex: 1, gap: 6 }}>
                      <Text
                        style={[
                          Typography.small,
                          { color: colors.text, fontWeight: '600' },
                        ]}>
                        Medicine photo ready to analyze
                      </Text>
                      <View style={{ flexDirection: 'row', gap: 8 }}>
                        <Button
                          title="Analyze Photo"
                          onPress={() => void handleAnalyzeImage()}
                          style={{ minHeight: 36, paddingHorizontal: 14 }}
                        />
                        <Button
                          title="Remove"
                          variant="outline"
                          onPress={() => setPreviewUri(null)}
                          style={{ minHeight: 36, paddingHorizontal: 12 }}
                        />
                      </View>
                    </View>
                  </View>
                )}

                {/* Suggested Question Chips */}
                <ScrollView
                  horizontal
                  style={styles.quickScroll}
                  showsHorizontalScrollIndicator={false}
                  contentContainerStyle={styles.quickRow}>
                  {QUICK_QUESTIONS.map((qText) => (
                    <Pressable
                      key={qText}
                      onPress={() => void handleSendQuestion(qText)}
                      style={[
                        styles.quickChip,
                        {
                          backgroundColor: colors.surface,
                          borderColor: colors.border,
                        },
                      ]}>
                      <Text style={[Typography.small, { color: colors.text }]}>
                        {qText}
                      </Text>
                    </Pressable>
                  ))}
                </ScrollView>

                {/* Listening / Voice Error Banners */}
                {isListening && (
                  <View
                    style={[
                      styles.listeningBanner,
                      {
                        backgroundColor: colors.primarySoft,
                        borderColor: colors.primary,
                      },
                    ]}>
                    <Animated.View
                      style={{
                        transform: [{ scale: micPulseAnim }],
                      }}>
                      <Ionicons name="radio" size={18} color={colors.error} />
                    </Animated.View>
                    <View style={{ flex: 1 }}>
                      <Text
                        style={[
                          Typography.small,
                          { color: colors.primaryDark, fontWeight: '700' },
                        ]}>
                        Listening ({voiceLang.label})...
                      </Text>
                      {listeningPartial ? (
                        <Text
                          style={[Typography.small, { color: colors.text }]}
                          numberOfLines={2}>
                          {listeningPartial}
                        </Text>
                      ) : null}
                    </View>
                    <Pressable
                      onPress={() => void handleToggleMic()}
                      style={[
                        styles.listenActionBtn,
                        { backgroundColor: colors.primary },
                      ]}>
                      <Text style={[Typography.small, { color: '#FFFFFF', fontWeight: '700' }]}>
                        Stop
                      </Text>
                    </Pressable>
                    <Pressable
                      onPress={handleCancelListening}
                      style={[
                        styles.listenActionBtn,
                        { backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border },
                      ]}>
                      <Text style={[Typography.small, { color: colors.textSecondary, fontWeight: '700' }]}>
                        Cancel
                      </Text>
                    </Pressable>
                  </View>
                )}

                {voiceError && !isListening && (
                  <View
                    style={[
                      styles.voiceErrorBanner,
                      {
                        backgroundColor: 'rgba(239, 68, 68, 0.12)',
                        borderColor: colors.error,
                      },
                    ]}>
                    <Ionicons name="alert-circle-outline" size={15} color={colors.error} />
                    <Text
                      style={[Typography.small, { color: colors.error, flex: 1 }]}>
                      {voiceError}
                    </Text>
                    <Pressable onPress={() => setVoiceError(null)}>
                      <Ionicons name="close" size={16} color={colors.error} />
                    </Pressable>
                  </View>
                )}

                {/* Input Bar */}
                <View
                  style={[
                    styles.inputBar,
                    {
                      backgroundColor: colors.surface,
                      borderTopColor: colors.border,
                    },
                  ]}>
                  <Pressable
                    onPress={() => void pickImage('camera')}
                    accessibilityLabel="Capture medicine image"
                    style={[
                      styles.mediaIconBtn,
                      { backgroundColor: colors.background },
                    ]}>
                    <Ionicons
                      name="camera-outline"
                      size={20}
                      color={colors.primary}
                    />
                  </Pressable>
                  <Pressable
                    onPress={() => void pickImage('gallery')}
                    accessibilityLabel="Upload medicine image"
                    style={[
                      styles.mediaIconBtn,
                      { backgroundColor: colors.background },
                    ]}>
                    <Ionicons
                      name="image-outline"
                      size={20}
                      color={colors.primary}
                    />
                  </Pressable>
                  <Animated.View
                    style={{
                      transform: [{ scale: isListening ? micPulseAnim : 1 }],
                    }}>
                    <Pressable
                      onPress={() => void handleToggleMic()}
                      accessibilityLabel={
                        isListening ? 'Stop voice input' : 'Speak medicine question'
                      }
                      style={({ pressed }) => [
                        styles.micBtn,
                        {
                          backgroundColor: isListening
                            ? '#EF4444'
                            : colors.primarySoft,
                          borderColor: isListening ? '#EF4444' : colors.primary,
                          opacity: pressed ? 0.85 : 1,
                        },
                      ]}>
                      <Ionicons
                        name={isListening ? 'stop' : 'mic'}
                        size={21}
                        color={isListening ? '#FFFFFF' : colors.primaryDark}
                      />
                    </Pressable>
                  </Animated.View>
                  <TextInput
                    value={question}
                    onChangeText={setQuestion}
                    placeholder={
                      isListening ? 'Listening...' : 'Ask about a medicine...'
                    }
                    placeholderTextColor={colors.textMuted}
                    style={[
                      styles.textInput,
                      {
                        backgroundColor: colors.background,
                        borderColor: colors.border,
                        color: colors.text,
                      },
                    ]}
                    onSubmitEditing={() => void handleSendQuestion()}
                    returnKeyType="send"
                  />
                  <Pressable
                    onPress={() => void handleSendQuestion()}
                    disabled={sendingChat || !question.trim()}
                    accessibilityLabel="Send message"
                    style={[
                      styles.sendBtn,
                      {
                        backgroundColor: question.trim()
                          ? colors.primary
                          : colors.border,
                      },
                    ]}>
                    <Ionicons name="send" size={18} color="#FFFFFF" />
                  </Pressable>
                </View>
              </>
            )}
          </KeyboardAvoidingView>
        </SafeAreaView>
      </Modal>
    </>
  );
}

const styles = StyleSheet.create({
  fab: {
    position: 'absolute',
    right: 16,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 14,
    height: 44,
    borderRadius: Radii.pill,
    borderWidth: 1,
    borderColor: '#2DD4BF',
    zIndex: 50,
  },
  fabLabel: {
    color: '#04101D',
    fontSize: 13,
    fontWeight: '700',
  },
  fullScreen: {
    flex: 1,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: Spacing.sm,
    paddingVertical: Spacing.sm,
    borderBottomWidth: 1,
    gap: Spacing.xs,
  },
  headerIconBtn: {
    padding: 8,
  },
  headerActionPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: Radii.pill,
  },
  compactDisclaimer: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: Spacing.base,
    paddingVertical: 8,
    borderBottomWidth: 1,
  },
  historyScroll: {
    padding: Spacing.base,
    gap: Spacing.sm,
  },
  historyCard: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: Spacing.md,
    borderRadius: Radii.lg,
    borderWidth: 1,
    gap: Spacing.sm,
  },
  historyTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  chatScroll: {
    padding: Spacing.base,
    gap: Spacing.sm,
  },
  greetingBubble: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 14,
    paddingVertical: 12,
    borderRadius: Radii.lg,
    borderWidth: 1,
    alignSelf: 'flex-start',
    maxWidth: '90%',
  },
  greetingIcon: {
    width: 28,
    height: 28,
    borderRadius: Radii.pill,
    backgroundColor: 'rgba(13, 148, 136, 0.12)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  bubble: {
    maxWidth: '88%',
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: Radii.lg,
    borderWidth: 1,
  },
  userBubble: {
    alignSelf: 'flex-end',
    borderBottomRightRadius: 4,
  },
  aiBubble: {
    alignSelf: 'flex-start',
    borderBottomLeftRadius: 4,
  },
  aiMetaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    marginBottom: 4,
  },
  msgImage: {
    width: 190,
    height: 140,
    borderRadius: Radii.md,
    marginBottom: 8,
  },
  missingImageBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 10,
    paddingVertical: 8,
    borderRadius: Radii.sm,
    marginBottom: 6,
  },
  bubbleFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 6,
    gap: 10,
  },
  retryPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  loadingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  previewBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
    marginHorizontal: Spacing.base,
    marginBottom: 8,
    padding: Spacing.sm,
    borderRadius: Radii.md,
    borderWidth: 1,
  },
  previewImg: {
    width: 56,
    height: 56,
    borderRadius: Radii.sm,
  },
  quickScroll: {
    flexGrow: 0,
  },
  quickRow: {
    paddingHorizontal: Spacing.base,
    paddingBottom: 8,
    gap: 8,
  },
  quickChip: {
    borderWidth: 1,
    borderRadius: Radii.pill,
    paddingHorizontal: 12,
    paddingVertical: 6,
  },
  inputBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderTopWidth: 1,
  },
  mediaIconBtn: {
    width: 38,
    height: 38,
    borderRadius: Radii.pill,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  micBtn: {
    width: 42,
    height: 42,
    borderRadius: Radii.pill,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  textInput: {
    flex: 1,
    minWidth: 0,
    borderWidth: 1,
    borderRadius: Radii.pill,
    paddingHorizontal: 14,
    paddingVertical: 9,
    fontSize: 15,
  },
  sendBtn: {
    width: 40,
    height: 40,
    borderRadius: Radii.pill,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  voiceToolbar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: Spacing.base,
    paddingVertical: 7,
    borderBottomWidth: 1,
  },
  voiceModePill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    borderWidth: 1,
    borderRadius: Radii.pill,
    paddingHorizontal: 10,
    paddingVertical: 5,
  },
  speedPill: {
    marginLeft: 'auto',
    borderWidth: 1,
    borderRadius: Radii.pill,
    paddingHorizontal: 10,
    paddingVertical: 5,
  },
  langPickerScroll: {
    flexGrow: 0,
    borderBottomWidth: 1,
  },
  langPickerRow: {
    paddingHorizontal: Spacing.base,
    paddingVertical: 7,
    gap: 7,
  },
  langChip: {
    borderWidth: 1,
    borderRadius: Radii.pill,
    paddingHorizontal: 11,
    paddingVertical: 5,
  },
  ttsControlsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  ttsPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    borderWidth: 1,
    borderRadius: Radii.pill,
    paddingHorizontal: 8,
    paddingVertical: 3,
  },
  listeningBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginHorizontal: Spacing.base,
    marginBottom: 6,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: Radii.md,
    borderWidth: 1,
  },
  listenActionBtn: {
    borderRadius: Radii.pill,
    paddingHorizontal: 10,
    paddingVertical: 5,
  },
  voiceErrorBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginHorizontal: Spacing.base,
    marginBottom: 6,
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderRadius: Radii.md,
    borderWidth: 1,
  },
});
