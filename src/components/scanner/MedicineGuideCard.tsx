import { Ionicons } from '@expo/vector-icons';
import React, { useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';

import {
  askMedicineChat,
  fetchMedicineGuide,
  SUGGESTED_MEDICINE_QUESTIONS,
  type MedicineChatMessage,
  type MedicineGuideData,
} from '@/ai/medicine-guide';
import { parseMedicineTiming } from '@/ai/medicine-timing';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { DisclaimerBanner } from '@/components/ui/DisclaimerBanner';
import { useAppTheme } from '@/hooks/use-app-theme';
import { Radii, Spacing, Typography } from '@/theme';
import type { ExtractedMedicine } from '@/types';

interface MedicineGuideCardProps {
  medicine: ExtractedMedicine;
  otherMedicineNames: string[];
}

export function MedicineGuideCard({
  medicine,
  otherMedicineNames,
}: MedicineGuideCardProps) {
  const { colors } = useAppTheme();

  const timing = useMemo(() => parseMedicineTiming(medicine), [medicine]);

  const [expanded, setExpanded] = useState(false);
  const [guideLoading, setGuideLoading] = useState(false);
  const [guideError, setGuideError] = useState<string | null>(null);
  const [guide, setGuide] = useState<MedicineGuideData | null>(null);

  const [chatOpen, setChatOpen] = useState(false);
  const [messages, setMessages] = useState<MedicineChatMessage[]>([]);
  const [questionInput, setQuestionInput] = useState('');
  const [chatLoading, setChatLoading] = useState(false);
  const [chatError, setChatError] = useState<string | null>(null);
  const msgCounterRef = useRef(0);

  const loadGuide = async () => {
    setGuideLoading(true);
    setGuideError(null);
    try {
      const res = await fetchMedicineGuide(medicine);
      if (res.guide) {
        setGuide(res.guide);
      } else {
        setGuideError(res.error ?? 'Unable to load medicine guide.');
      }
    } finally {
      setGuideLoading(false);
    }
  };

  const handleToggleGuide = () => {
    const next = !expanded;
    setExpanded(next);
    if (next && !guide && !guideLoading) {
      void loadGuide();
    }
  };

  const handleSendQuestion = async (rawQuestion: string) => {
    const q = rawQuestion.trim();
    if (!q || chatLoading) return;

    setChatError(null);
    msgCounterRef.current += 1;
    const userMsg: MedicineChatMessage = {
      id: `u-${msgCounterRef.current}`,
      role: 'user',
      text: q,
    };
    const nextHistory = [...messages, userMsg];
    setMessages(nextHistory);
    setQuestionInput('');
    setChatLoading(true);

    try {
      const res = await askMedicineChat({
        medicine,
        otherMedicines: otherMedicineNames,
        question: q,
        history: nextHistory,
      });
      if (res.reply) {
        msgCounterRef.current += 1;
        setMessages((prev) => [
          ...prev,
          {
            id: `a-${msgCounterRef.current}`,
            role: 'assistant',
            text: res.reply!.answer,
            isUncertain: res.reply!.isUncertain,
            seekDoctorAdvice: res.reply!.seekDoctorAdvice,
            safetyReminder: res.reply!.safetyReminder,
          },
        ]);
      } else {
        setChatError(res.error ?? 'Unable to get an answer right now.');
      }
    } finally {
      setChatLoading(false);
    }
  };

  return (
    <View style={[styles.wrapper, { borderTopColor: colors.borderLight }]}>
      {/* 1. Medicine Timing Schedule */}
      <View
        style={[
          styles.timingBox,
          { backgroundColor: colors.background, borderColor: colors.border },
        ]}>
        <View style={styles.sectionHeaderRow}>
          <Ionicons name="time-outline" size={16} color={colors.primary} />
          <Text style={[Typography.captionMedium, { color: colors.text }]}>
            Medicine Timing Schedule
          </Text>
        </View>

        {!timing.hasClearSchedule ? (
          <Text style={[Typography.caption, { color: colors.warning }]}>
            {timing.unclearNotice}
          </Text>
        ) : (
          <>
            <View style={styles.slotsRow}>
              {[
                { label: 'Morning', value: timing.morning },
                { label: 'Afternoon', value: timing.afternoon },
                { label: 'Night', value: timing.night },
              ].map((slot) => (
                <View
                  key={slot.label}
                  style={[
                    styles.slotPill,
                    {
                      backgroundColor:
                        slot.value === 'Yes'
                          ? colors.primarySoft
                          : colors.surfaceSecondary,
                    },
                  ]}>
                  <Text
                    style={[
                      Typography.small,
                      {
                        color:
                          slot.value === 'Yes'
                            ? colors.primaryDark
                            : colors.textSecondary,
                        fontWeight: '700',
                      },
                    ]}>
                    {slot.label}: {slot.value}
                  </Text>
                </View>
              ))}
            </View>
            <Text style={[Typography.small, { color: colors.textSecondary }]}>
              Meal: {timing.mealTiming} • Frequency: {timing.frequency} • Duration:{' '}
              {timing.duration}
            </Text>
          </>
        )}
      </View>

      {/* 2. Expand / Collapse Buttons */}
      <View style={styles.actionRow}>
        <Pressable
          onPress={handleToggleGuide}
          style={[
            styles.toggleBtn,
            {
              backgroundColor: expanded ? colors.primarySoft : colors.background,
              borderColor: colors.primary,
            },
          ]}>
          <Ionicons
            name={expanded ? 'chevron-up' : 'information-circle-outline'}
            size={16}
            color={colors.primaryDark}
          />
          <Text style={[Typography.small, { color: colors.primaryDark, fontWeight: '700' }]}>
            {expanded ? 'Hide Medicine Guide' : 'AI Medicine Guide'}
          </Text>
        </Pressable>

        <Pressable
          onPress={() => setChatOpen((c) => !c)}
          style={[
            styles.toggleBtn,
            {
              backgroundColor: chatOpen ? colors.primarySoft : colors.background,
              borderColor: colors.primary,
            },
          ]}>
          <Ionicons name="chatbubbles-outline" size={16} color={colors.primaryDark} />
          <Text style={[Typography.small, { color: colors.primaryDark, fontWeight: '700' }]}>
            {chatOpen ? 'Hide AI Chat' : 'Ask AI'}
          </Text>
        </Pressable>
      </View>

      {/* 3. Expandable AI Medicine Guide */}
      {expanded && (
        <View
          style={[
            styles.guidePanel,
            { backgroundColor: colors.background, borderColor: colors.border },
          ]}>
          {guideLoading ? (
            <View style={styles.centerBox}>
              <ActivityIndicator color={colors.primary} />
              <Text style={[Typography.caption, { color: colors.textSecondary }]}>
                Loading educational medicine guide...
              </Text>
            </View>
          ) : guideError ? (
            <View style={{ gap: Spacing.xs }}>
              <Text style={[Typography.caption, { color: colors.error }]}>
                {guideError}
              </Text>
              <Button
                title="Retry Medicine Guide"
                variant="outline"
                onPress={loadGuide}
                style={{ minHeight: 38 }}
              />
            </View>
          ) : guide ? (
            <View style={{ gap: Spacing.sm }}>
              <View style={styles.guideTitleRow}>
                <View style={{ flex: 1 }}>
                  <Text style={[Typography.h3, { color: colors.text }]}>
                    {guide.medicineName}
                  </Text>
                  <Text style={[Typography.small, { color: colors.textSecondary }]}>
                    {guide.genericName ? `Generic: ${guide.genericName} • ` : ''}
                    {guide.brandName ? `Brand: ${guide.brandName} • ` : ''}
                    {[medicine.strength, guide.dosageForm || medicine.dosage]
                      .filter(Boolean)
                      .join(' ')}
                  </Text>
                </View>
                <Badge
                  label={guide.source === 'gemini' ? 'Gemini AI' : 'Local Ref'}
                  tone={guide.source === 'gemini' ? 'primary' : 'neutral'}
                />
              </View>

              {guide.isUncertain && guide.uncertaintyNote && (
                <DisclaimerBanner tone="warning" text={guide.uncertaintyNote} />
              )}

              <GuideSection title="General Medical Purpose" body={guide.generalPurpose} />
              <GuideListSection
                title="Commonly Used For"
                items={guide.commonConditions}
              />
              <GuideSection
                title="How It Works in the Body"
                body={guide.howItWorks}
              />
              <GuideSection
                title="Why a Doctor Might Prescribe It"
                body={guide.whyDoctorMightPrescribe}
              />
              <GuideListSection
                title="Common Side Effects"
                items={guide.commonSideEffects}
              />
              <GuideListSection
                title="Important Precautions"
                items={guide.importantPrecautions}
              />
              {guide.foodInstructions ? (
                <GuideSection
                  title="Food-Related Instructions"
                  body={guide.foodInstructions}
                />
              ) : null}
              {guide.missedDoseGuidance ? (
                <GuideSection
                  title="Missed-Dose Guidance"
                  body={guide.missedDoseGuidance}
                />
              ) : null}
              <GuideListSection
                title="Warning Signs Requiring Medical Attention"
                items={guide.warningSigns}
                isWarning
              />

              <DisclaimerBanner
                text="Educational only — does not diagnose your condition or replace your doctor. Never change or stop prescribed medicine without medical advice."
              />
            </View>
          ) : null}
        </View>
      )}

      {/* 4. Interactive Medicine AI Chatbox */}
      {chatOpen && (
        <View
          style={[
            styles.chatPanel,
            { backgroundColor: colors.background, borderColor: colors.border },
          ]}>
          <View style={styles.sectionHeaderRow}>
            <Ionicons name="sparkles-outline" size={16} color={colors.primary} />
            <Text style={[Typography.captionMedium, { color: colors.text }]}>
              Ask AI about this medicine ({medicine.name || 'Unselected'})
            </Text>
          </View>

          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.suggestedScroll}>
            {SUGGESTED_MEDICINE_QUESTIONS.map((q) => (
              <Pressable
                key={q}
                onPress={() => void handleSendQuestion(q)}
                style={[
                  styles.suggestChip,
                  { backgroundColor: colors.surface, borderColor: colors.border },
                ]}>
                <Text style={[Typography.small, { color: colors.primaryDark }]}>
                  {q}
                </Text>
              </Pressable>
            ))}
          </ScrollView>

          {messages.length > 0 && (
            <View style={{ gap: Spacing.xs }}>
              {messages.map((m) => (
                <View
                  key={m.id}
                  style={[
                    styles.bubble,
                    m.role === 'user'
                      ? {
                          alignSelf: 'flex-end',
                          backgroundColor: colors.primary,
                        }
                      : {
                          alignSelf: 'flex-start',
                          backgroundColor: colors.surface,
                          borderColor: colors.border,
                          borderWidth: 1,
                        },
                  ]}>
                  <Text
                    style={[
                      Typography.caption,
                      { color: m.role === 'user' ? '#FFFFFF' : colors.text },
                    ]}>
                    {m.text}
                  </Text>
                  {m.seekDoctorAdvice && (
                    <Text
                      style={[
                        Typography.small,
                        { color: colors.error, marginTop: 4, fontWeight: '600' },
                      ]}>
                      Seek prompt medical attention if you experience severe symptoms.
                    </Text>
                  )}
                  {m.isUncertain && (
                    <Text
                      style={[
                        Typography.small,
                        { color: colors.warning, marginTop: 4 },
                      ]}>
                      Uncertain — please confirm with your doctor or pharmacist.
                    </Text>
                  )}
                </View>
              ))}
            </View>
          )}

          {chatLoading && (
            <View style={styles.loadingRow}>
              <ActivityIndicator size="small" color={colors.primary} />
              <Text style={[Typography.small, { color: colors.textSecondary }]}>
                Thinking...
              </Text>
            </View>
          )}

          {chatError && (
            <Text style={[Typography.small, { color: colors.error }]}>
              {chatError}
            </Text>
          )}

          <View style={styles.chatInputRow}>
            <TextInput
              value={questionInput}
              onChangeText={setQuestionInput}
              placeholder="Ask a question about this medicine..."
              placeholderTextColor={colors.textMuted}
              style={[
                styles.chatInput,
                {
                  backgroundColor: colors.surface,
                  borderColor: colors.border,
                  color: colors.text,
                },
              ]}
            />
            <Pressable
              onPress={() => void handleSendQuestion(questionInput)}
              disabled={chatLoading || !questionInput.trim()}
              style={[
                styles.sendBtn,
                {
                  backgroundColor: colors.primary,
                  opacity: chatLoading || !questionInput.trim() ? 0.5 : 1,
                },
              ]}>
              <Ionicons name="send" size={16} color="#FFFFFF" />
            </Pressable>
          </View>
        </View>
      )}
    </View>
  );
}

function GuideSection({ title, body }: { title: string; body: string }) {
  const { colors } = useAppTheme();
  return (
    <View style={{ gap: 2 }}>
      <Text style={[Typography.captionMedium, { color: colors.text }]}>{title}</Text>
      <Text style={[Typography.caption, { color: colors.textSecondary }]}>{body}</Text>
    </View>
  );
}

function GuideListSection({
  title,
  items,
  isWarning = false,
}: {
  title: string;
  items: string[];
  isWarning?: boolean;
}) {
  const { colors } = useAppTheme();
  if (!items || items.length === 0) return null;
  return (
    <View style={{ gap: 2 }}>
      <Text
        style={[
          Typography.captionMedium,
          { color: isWarning ? colors.error : colors.text },
        ]}>
        {title}
      </Text>
      {items.map((item, idx) => (
        <Text
          key={`${title}-${idx}`}
          style={[Typography.caption, { color: colors.textSecondary }]}>
          • {item}
        </Text>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  wrapper: {
    marginTop: Spacing.xs,
    paddingTop: Spacing.sm,
    borderTopWidth: 1,
    gap: Spacing.sm,
  },
  timingBox: {
    borderWidth: 1,
    borderRadius: Radii.md,
    padding: Spacing.sm,
    gap: Spacing.xs,
  },
  sectionHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  slotsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  slotPill: {
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: Radii.sm,
  },
  actionRow: {
    flexDirection: 'row',
    gap: Spacing.sm,
  },
  toggleBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 8,
    borderRadius: Radii.md,
    borderWidth: 1,
  },
  guidePanel: {
    borderWidth: 1,
    borderRadius: Radii.md,
    padding: Spacing.md,
    gap: Spacing.sm,
  },
  centerBox: {
    alignItems: 'center',
    gap: Spacing.xs,
    paddingVertical: Spacing.sm,
  },
  guideTitleRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: Spacing.sm,
  },
  chatPanel: {
    borderWidth: 1,
    borderRadius: Radii.md,
    padding: Spacing.md,
    gap: Spacing.sm,
  },
  suggestedScroll: {
    gap: Spacing.xs,
  },
  suggestChip: {
    borderWidth: 1,
    borderRadius: Radii.pill,
    paddingHorizontal: Spacing.md,
    paddingVertical: 6,
  },
  bubble: {
    maxWidth: '90%',
    borderRadius: Radii.md,
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.sm,
  },
  loadingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.xs,
  },
  chatInputRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.xs,
  },
  chatInput: {
    flex: 1,
    minHeight: 40,
    borderWidth: 1,
    borderRadius: Radii.md,
    paddingHorizontal: Spacing.md,
    fontSize: 13,
  },
  sendBtn: {
    width: 40,
    height: 40,
    borderRadius: Radii.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
