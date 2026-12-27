import { Ionicons } from '@expo/vector-icons';
import { Image } from 'expo-image';
import * as ImagePicker from 'expo-image-picker';
import { useSegments } from 'expo-router';
import React, { useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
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
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { extractPrescriptionWithGemini } from '@/ai/gemini-prescription';
import { matchMedicineByName } from '@/ai/medicine-database';
import {
  askMedicineChat,
  fetchMedicineGuide,
  type MedicineChatMessage,
} from '@/ai/medicine-guide';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { useAppTheme } from '@/hooks/use-app-theme';
import { Radii, Shadows, Spacing, Typography } from '@/theme';
import type { ExtractedMedicine } from '@/types';

const EXCLUDED_SEGMENTS = new Set([
  'onboarding',
  'auth',
  'hidden-sos',
  'sos-history',
  'scanner',
]);

const QUICK_QUESTIONS = [
  'What is this medicine used for?',
  'What are common side effects?',
  'Should I take it before or after food?',
  'What precautions should I know?',
];

export function FloatingMedicineChatbox() {
  const { colors } = useAppTheme();
  const segments = useSegments();
  const insets = useSafeAreaInsets();

  const topSegment = segments[0] ?? '';
  const isHidden = EXCLUDED_SEGMENTS.has(topSegment);
  const isTabScreen = topSegment === '(tabs)';

  const [open, setOpen] = useState(false);
  const [activeMedicine, setActiveMedicine] = useState<ExtractedMedicine | null>(
    null
  );
  const [previewUri, setPreviewUri] = useState<string | null>(null);
  const [analyzingImage, setAnalyzingImage] = useState(false);
  const [sendingChat, setSendingChat] = useState(false);
  const [question, setQuestion] = useState('');
  const [messages, setMessages] = useState<MedicineChatMessage[]>([
    {
      id: 'welcome',
      role: 'assistant',
      text: 'Ask a medicine question or capture/upload a medicine label or prescription photo to inspect its details safely.',
      safetyReminder:
        'Educational only — never change or stop prescribed medicine without consulting a doctor or pharmacist.',
    },
  ]);
  const scrollRef = useRef<React.ComponentRef<typeof ScrollView>>(null);

  const fabBottom = useMemo(
    () => (isTabScreen ? 76 + insets.bottom : 20 + insets.bottom),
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
          quality: 0.8,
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
          quality: 0.8,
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

  const handleAnalyzeImage = async () => {
    if (!previewUri || analyzingImage) return;
    setAnalyzingImage(true);
    const imageToAnalyze = previewUri;
    setPreviewUri(null);

    setMessages((prev) => [
      ...prev,
      {
        id: `user-img-${Date.now()}`,
        role: 'user',
        text: 'Uploaded a medicine / prescription image for analysis.',
      },
    ]);

    try {
      const extraction = await extractPrescriptionWithGemini(imageToAnalyze);
      const identified = extraction.medicines.find(
        (m) => m.name.trim().length > 0
      );

      if (!identified) {
        setMessages((prev) => [
          ...prev,
          {
            id: `ai-unclear-${Date.now()}`,
            role: 'assistant',
            isUncertain: true,
            seekDoctorAdvice: true,
            text:
              extraction.statusMessage ||
              'Unable to identify the medicine confidently from this image. Please take a clearer photo or type the medicine name directly.',
          },
        ]);
        return;
      }

      setActiveMedicine(identified);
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
        if (identified.frequency || identified.instructions || guide.foodInstructions) {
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

      setMessages((prev) => [
        ...prev,
        {
          id: `ai-guide-${Date.now()}`,
          role: 'assistant',
          text: lines.join('\n\n'),
          isUncertain:
            identified.needsManualVerification || Boolean(guide?.isUncertain),
          safetyReminder:
            'You can ask follow-up questions below. Always verify with a doctor or pharmacist.',
        },
      ]);
    } catch (err) {
      setMessages((prev) => [
        ...prev,
        {
          id: `ai-err-${Date.now()}`,
          role: 'assistant',
          isUncertain: true,
          text:
            err instanceof Error
              ? err.message
              : 'Unable to analyze medicine image right now.',
        },
      ]);
    } finally {
      setAnalyzingImage(false);
    }
  };

  const handleSendQuestion = async (overrideText?: string) => {
    const q = (overrideText ?? question).trim();
    if (!q || sendingChat) return;
    setQuestion('');

    const userMsg: MedicineChatMessage = {
      id: `user-${Date.now()}`,
      role: 'user',
      text: q,
    };
    const nextHistory = [...messages, userMsg];
    setMessages(nextHistory);

    // Resolve medicine context: active scanned medicine, or match known medicine in question
    let targetMed = activeMedicine;
    if (!targetMed) {
      const matched = matchMedicineByName(q);
      if (matched) {
        targetMed = {
          id: matched.id,
          name: matched.name,
          confidence: 'medium',
          needsManualVerification: false,
        };
        setActiveMedicine(targetMed);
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
      });

      if (res.reply) {
        setMessages((prev) => [
          ...prev,
          {
            id: `ai-${Date.now()}`,
            role: 'assistant',
            text: res.reply!.answer,
            isUncertain: res.reply!.isUncertain,
            seekDoctorAdvice: res.reply!.seekDoctorAdvice,
            safetyReminder: res.reply!.safetyReminder,
          },
        ]);
      } else {
        setMessages((prev) => [
          ...prev,
          {
            id: `ai-err-${Date.now()}`,
            role: 'assistant',
            isUncertain: true,
            text:
              res.error ??
              'Unable to reach the AI Medicine Guide right now. Please try again later.',
          },
        ]);
      }
    } finally {
      setSendingChat(false);
    }
  };

  return (
    <>
      <Pressable
        onPress={() => setOpen(true)}
        accessibilityLabel="Open AI Medicine Chatbox"
        style={({ pressed }) => [
          styles.fab,
          Shadows.scanFab,
          {
            bottom: fabBottom,
            backgroundColor: colors.primary,
            opacity: pressed ? 0.9 : 1,
          },
        ]}>
        <Ionicons name="chatbubble-ellipses" size={22} color="#FFFFFF" />
        <Text style={styles.fabLabel}>AI</Text>
      </Pressable>

      <Modal
        visible={open}
        transparent
        animationType="slide"
        onRequestClose={() => setOpen(false)}>
        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
          style={styles.modalBackdrop}>
          <Pressable
            style={styles.backdropDismiss}
            onPress={() => setOpen(false)}
          />
          <View
            style={[
              styles.sheet,
              {
                backgroundColor: colors.surface,
                borderColor: colors.border,
                paddingBottom: Math.max(insets.bottom, 12),
              },
            ]}>
            {/* Navy CareShield AI Header */}
            <View style={styles.sheetHeader}>
              <View style={styles.headerBrandIcon}>
                <Ionicons name="medkit" size={18} color="#2DD4BF" />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.headerTitle}>
                  CareShield AI Medicine Chat
                </Text>
                <Text style={styles.headerSubtitle} numberOfLines={1}>
                  {activeMedicine
                    ? `Active: ${activeMedicine.name}${
                        activeMedicine.strength
                          ? ` (${activeMedicine.strength})`
                          : ''
                      }`
                    : 'Medicine Q&A & Label Photo Analysis'}
                </Text>
              </View>
              {activeMedicine && (
                <Pressable
                  onPress={() => setActiveMedicine(null)}
                  style={styles.resetPill}>
                  <Text style={styles.resetPillText}>Reset</Text>
                </Pressable>
              )}
              <Pressable
                onPress={() => setOpen(false)}
                accessibilityLabel="Close AI Medicine Chat"
                style={styles.closeBtn}>
                <Ionicons name="close" size={18} color="#E2E8F0" />
              </Pressable>
            </View>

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
                size={14}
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

            {/* Scrollable Chat Conversation */}
            <ScrollView
              ref={scrollRef}
              style={{ flex: 1 }}
              contentContainerStyle={styles.chatScroll}
              keyboardShouldPersistTaps="handled"
              onContentSizeChange={() =>
                scrollRef.current?.scrollToEnd({ animated: true })
              }>
              {messages.map((msg) => {
                const isUser = msg.role === 'user';
                return (
                  <View
                    key={msg.id}
                    style={[
                      styles.bubble,
                      isUser ? styles.userBubble : styles.aiBubble,
                      {
                        backgroundColor: isUser
                          ? colors.primary
                          : colors.background,
                        borderColor: isUser ? colors.primary : colors.border,
                      },
                    ]}>
                    {!isUser && (
                      <View style={styles.aiMetaRow}>
                        <Text
                          style={[
                            Typography.small,
                            { color: colors.primary, fontWeight: '700' },
                          ]}>
                          CareShield AI
                        </Text>
                        {msg.isUncertain && (
                          <Badge label="Verify Manually" tone="warning" />
                        )}
                      </View>
                    )}
                    <Text
                      style={[
                        Typography.caption,
                        {
                          color: isUser ? '#FFFFFF' : colors.text,
                          lineHeight: 20,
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
                  </View>
                );
              })}

              {(analyzingImage || sendingChat) && (
                <View style={styles.loadingRow}>
                  <ActivityIndicator size="small" color={colors.primary} />
                  <Text
                    style={[Typography.small, { color: colors.textSecondary }]}>
                    {analyzingImage
                      ? 'Analyzing medicine image with Gemini...'
                      : 'Preparing educational response...'}
                  </Text>
                </View>
              )}
            </ScrollView>

            {/* Image Preview Before Analysis */}
            {previewUri && (
              <View
                style={[
                  styles.previewBox,
                  {
                    backgroundColor: colors.background,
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
                    Image ready to analyze
                  </Text>
                  <View style={{ flexDirection: 'row', gap: 8 }}>
                    <Button
                      title="Analyze"
                      onPress={() => void handleAnalyzeImage()}
                      style={{ minHeight: 34, paddingHorizontal: 14 }}
                    />
                    <Button
                      title="Remove"
                      variant="outline"
                      onPress={() => setPreviewUri(null)}
                      style={{ minHeight: 34, paddingHorizontal: 12 }}
                    />
                  </View>
                </View>
              </View>
            )}

            {/* Compact Quick Question Chips */}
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
                      backgroundColor: colors.background,
                      borderColor: colors.border,
                    },
                  ]}>
                  <Text style={[Typography.small, { color: colors.text }]}>
                    {qText}
                  </Text>
                </Pressable>
              ))}
            </ScrollView>

            {/* Input Bar */}
            <View
              style={[
                styles.inputBar,
                { borderTopColor: colors.border },
              ]}>
              <Pressable
                onPress={() => void pickImage('camera')}
                accessibilityLabel="Capture medicine image"
                style={[
                  styles.mediaIconBtn,
                  { backgroundColor: colors.background },
                ]}>
                <Ionicons name="camera-outline" size={20} color={colors.primary} />
              </Pressable>
              <Pressable
                onPress={() => void pickImage('gallery')}
                accessibilityLabel="Upload medicine image"
                style={[
                  styles.mediaIconBtn,
                  { backgroundColor: colors.background },
                ]}>
                <Ionicons name="image-outline" size={20} color={colors.primary} />
              </Pressable>
              <TextInput
                value={question}
                onChangeText={setQuestion}
                placeholder="Ask about a medicine..."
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
          </View>
        </KeyboardAvoidingView>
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
    gap: 4,
    paddingHorizontal: 14,
    height: 46,
    borderRadius: Radii.pill,
    zIndex: 50,
  },
  fabLabel: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '700',
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(2, 11, 38, 0.55)',
    justifyContent: 'flex-end',
  },
  backdropDismiss: {
    flex: 1,
  },
  sheet: {
    height: '80%',
    maxHeight: 680,
    borderTopLeftRadius: Radii.xl,
    borderTopRightRadius: Radii.xl,
    borderWidth: 1,
    overflow: 'hidden',
  },
  sheetHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#020B26',
    paddingHorizontal: Spacing.base,
    paddingVertical: 12,
    gap: Spacing.sm,
  },
  headerBrandIcon: {
    width: 34,
    height: 34,
    borderRadius: Radii.md,
    backgroundColor: 'rgba(13, 148, 136, 0.22)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerTitle: {
    color: '#FFFFFF',
    fontSize: 16,
    fontWeight: '700',
  },
  headerSubtitle: {
    color: '#94A3B8',
    fontSize: 12,
    marginTop: 1,
  },
  resetPill: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: Radii.pill,
    backgroundColor: 'rgba(45, 212, 191, 0.16)',
  },
  resetPillText: {
    color: '#2DD4BF',
    fontSize: 12,
    fontWeight: '600',
  },
  closeBtn: {
    width: 32,
    height: 32,
    borderRadius: Radii.pill,
    backgroundColor: 'rgba(255, 255, 255, 0.1)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  compactDisclaimer: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: Spacing.base,
    paddingVertical: 7,
    borderBottomWidth: 1,
  },
  chatScroll: {
    padding: Spacing.base,
    gap: Spacing.sm,
  },
  bubble: {
    maxWidth: '88%',
    paddingHorizontal: 12,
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
  loadingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingVertical: 4,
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
    width: 54,
    height: 54,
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
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  inputBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: Spacing.base,
    paddingTop: 8,
    borderTopWidth: 1,
  },
  mediaIconBtn: {
    width: 38,
    height: 38,
    borderRadius: Radii.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  textInput: {
    flex: 1,
    borderWidth: 1,
    borderRadius: Radii.pill,
    paddingHorizontal: 14,
    paddingVertical: 8,
    fontSize: 14,
  },
  sendBtn: {
    width: 38,
    height: 38,
    borderRadius: Radii.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
