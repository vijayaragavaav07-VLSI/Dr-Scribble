import { Ionicons } from '@expo/vector-icons';
import * as ImagePicker from 'expo-image-picker';
import { useRouter } from 'expo-router';
import * as Speech from 'expo-speech';
import React, { useMemo, useState } from 'react';
import {
  Alert,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import {
  getMedicineById,
  searchMedicines,
} from '@/ai/medicine-database';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { SectionHeader } from '@/components/ui/SectionHeader';
import { useAppState } from '@/hooks/use-app-state';
import { useAppTheme } from '@/hooks/use-app-theme';
import { persistImageLocally } from '@/scanner/image-processor';
import { generatePrescriptionPdf, shareFileUri } from '@/scanner/pdf-export';
import { Radii, Spacing, Typography } from '@/theme';

export default function ToolsScreen() {
  const { colors } = useAppTheme();
  const { strings, settings, favoriteMedicineIds } = useAppState();
  const router = useRouter();

  const [medSearchOpen, setMedSearchOpen] = useState(false);
  const [medQuery, setMedQuery] = useState('');

  const [favoritesOpen, setFavoritesOpen] = useState(false);

  const [ttsOpen, setTtsOpen] = useState(false);
  const [ttsText, setTtsText] = useState(
    'Paracetamol is used to reduce fever and relieve mild to moderate pain.'
  );
  const [ttsLang, setTtsLang] = useState<'en' | 'ta' | 'te'>(settings.language);
  const [speaking, setSpeaking] = useState(false);
  const [busyPdf, setBusyPdf] = useState(false);

  const searchResults = useMemo(() => searchMedicines(medQuery), [medQuery]);
  const favoriteMeds = useMemo(
    () =>
      favoriteMedicineIds
        .map((id) => getMedicineById(id))
        .filter((m): m is NonNullable<typeof m> => Boolean(m)),
    [favoriteMedicineIds]
  );

  const handleImageToPdf = async () => {
    setBusyPdf(true);
    try {
      const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (!perm.granted) {
        Alert.alert(
          'Permission Needed',
          'Please allow photo library access to convert images to PDF.'
        );
        return;
      }
      const res = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ['images'],
        allowsMultipleSelection: true,
        quality: 0.9,
      });
      if (res.canceled || !res.assets?.length) return;

      const pages = await Promise.all(
        res.assets.map(async (asset, idx) => ({
          id: `pdf-page-${idx}`,
          prescriptionId: 'tool-export',
          pageNumber: idx + 1,
          imageUri: await persistImageLocally(asset.uri),
          filterMode: 'original' as const,
          rotation: 0,
        }))
      );

      const pdfUri = await generatePrescriptionPdf({
        title: 'MamoriRx AI Exported PDF',
        pages,
        medicines: [],
      });
      await shareFileUri(pdfUri, 'Share Generated PDF');
    } catch (err) {
      Alert.alert(
        'PDF Error',
        err instanceof Error ? err.message : 'Unable to generate PDF.'
      );
    } finally {
      setBusyPdf(false);
    }
  };

  const toggleSpeak = () => {
    if (speaking) {
      void Speech.stop();
      setSpeaking(false);
      return;
    }
    if (!ttsText.trim()) return;
    setSpeaking(true);
    Speech.speak(ttsText, {
      language: ttsLang === 'ta' ? 'ta-IN' : ttsLang === 'te' ? 'te-IN' : 'en-US',
      rate: settings.ttsRate,
      onDone: () => setSpeaking(false),
      onStopped: () => setSpeaking(false),
      onError: () => setSpeaking(false),
    });
  };

  const tools = [
    {
      title: strings.familyConnect.title,
      desc: strings.familyConnect.subtitle,
      icon: 'chatbubbles-outline' as const,
      onPress: () => router.push('/family-connect'),
    },
    {
      title: strings.tools.healthTitle,
      desc: strings.tools.healthDesc,
      icon: 'fitness-outline' as const,
      onPress: () => router.push('/health'),
    },
    {
      title: strings.tools.hospitalsTitle,
      desc: strings.tools.hospitalsDesc,
      icon: 'medkit-outline' as const,
      onPress: () => router.push('/hospitals'),
    },
    {
      title: strings.tools.familyTitle,
      desc: strings.tools.familyDesc,
      icon: 'people-outline' as const,
      onPress: () => router.push('/family'),
    },
    {
      title: strings.tools.tempTitle,
      desc: strings.tools.tempDesc,
      icon: 'thermometer-outline' as const,
      onPress: () => router.push('/temperature'),
    },
    {
      title: strings.tools.scannerTitle,
      desc: strings.tools.scannerDesc,
      icon: 'scan-outline' as const,
      onPress: () => router.push('/scanner'),
    },
    {
      title: strings.tools.medSearchTitle,
      desc: strings.tools.medSearchDesc,
      icon: 'medkit-outline' as const,
      onPress: () => setMedSearchOpen(true),
    },
    {
      title: strings.tools.imgToPdfTitle,
      desc: busyPdf ? 'Generating PDF...' : strings.tools.imgToPdfDesc,
      icon: 'document-attach-outline' as const,
      onPress: handleImageToPdf,
    },
    {
      title: strings.tools.enhanceTitle,
      desc: strings.tools.enhanceDesc,
      icon: 'color-wand-outline' as const,
      onPress: () =>
        router.push({ pathname: '/scanner', params: { mode: 'gallery' } }),
    },
    {
      title: strings.tools.favoritesTitle,
      desc: `${favoriteMeds.length} saved • ${strings.tools.favoritesDesc}`,
      icon: 'heart-outline' as const,
      onPress: () => setFavoritesOpen(true),
    },
    {
      title: strings.tools.ttsTitle,
      desc: strings.tools.ttsDesc,
      icon: 'volume-high-outline' as const,
      onPress: () => setTtsOpen(true),
    },
  ];

  return (
    <SafeAreaView
      edges={['top', 'left', 'right']}
      style={[styles.container, { backgroundColor: colors.background }]}>
      <ScrollView contentContainerStyle={styles.scrollContent}>
        <Text style={[Typography.h1, { color: colors.text }]}>{strings.tools.title}</Text>
        <Text style={[Typography.body, { color: colors.textSecondary }]}>
          {strings.tools.subtitle}
        </Text>

        <SectionHeader
          title="Emergency & Care"
          subtitle="Location, family profiles & device health"
        />
        <View style={styles.grid}>
          {tools.slice(0, 4).map((t) => (
            <Pressable
              key={t.title}
              onPress={t.onPress}
              style={({ pressed }) => [{ opacity: pressed ? 0.85 : 1 }]}>
              <Card style={styles.toolCard}>
                <View style={[styles.toolIcon, { backgroundColor: colors.primarySoft }]}>
                  <Ionicons name={t.icon} size={22} color={colors.primary} />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={[Typography.h3, { color: colors.text }]}>{t.title}</Text>
                  <Text style={[Typography.caption, { color: colors.textSecondary }]}>
                    {t.desc}
                  </Text>
                </View>
                <Ionicons name="chevron-forward" size={18} color={colors.textMuted} />
              </Card>
            </Pressable>
          ))}
        </View>

        <SectionHeader
          title="Documents & Medicines"
          subtitle="Scanning, enhancement & educational lookup"
        />
        <View style={styles.grid}>
          {tools.slice(4).map((t) => (
            <Pressable
              key={t.title}
              onPress={t.onPress}
              style={({ pressed }) => [{ opacity: pressed ? 0.85 : 1 }]}>
              <Card style={styles.toolCard}>
                <View style={[styles.toolIcon, { backgroundColor: colors.primarySoft }]}>
                  <Ionicons name={t.icon} size={22} color={colors.primary} />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={[Typography.h3, { color: colors.text }]}>{t.title}</Text>
                  <Text style={[Typography.caption, { color: colors.textSecondary }]}>
                    {t.desc}
                  </Text>
                </View>
                <Ionicons name="chevron-forward" size={18} color={colors.textMuted} />
              </Card>
            </Pressable>
          ))}
        </View>
      </ScrollView>

      {/* Medicine Search Modal */}
      <Modal visible={medSearchOpen} animationType="slide">
        <SafeAreaView style={[styles.container, { backgroundColor: colors.background }]}>
          <View style={styles.modalHeader}>
            <Pressable onPress={() => setMedSearchOpen(false)}>
              <Ionicons name="close" size={26} color={colors.text} />
            </Pressable>
            <Text style={[Typography.h3, { color: colors.text }]}>
              {strings.tools.medSearchTitle}
            </Text>
            <View style={{ width: 26 }} />
          </View>
          <View style={{ paddingHorizontal: Spacing.base, marginBottom: Spacing.sm }}>
            <TextInput
              value={medQuery}
              onChangeText={setMedQuery}
              placeholder="Search by medicine, generic, or brand..."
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
          <ScrollView contentContainerStyle={{ padding: Spacing.base, gap: Spacing.sm }}>
            {searchResults.map((med) => (
              <Pressable
                key={med.id}
                onPress={() => {
                  setMedSearchOpen(false);
                  router.push(`/medicine/${med.id}`);
                }}>
                <Card style={styles.toolCard}>
                  <View style={{ flex: 1 }}>
                    <Text style={[Typography.bodyMedium, { color: colors.text }]}>
                      {med.name}
                    </Text>
                    <Text style={[Typography.caption, { color: colors.textSecondary }]}>
                      {med.purpose}
                    </Text>
                  </View>
                  <Ionicons name="chevron-forward" size={18} color={colors.textMuted} />
                </Card>
              </Pressable>
            ))}
          </ScrollView>
        </SafeAreaView>
      </Modal>

      {/* Favorites Modal */}
      <Modal visible={favoritesOpen} animationType="slide">
        <SafeAreaView style={[styles.container, { backgroundColor: colors.background }]}>
          <View style={styles.modalHeader}>
            <Pressable onPress={() => setFavoritesOpen(false)}>
              <Ionicons name="close" size={26} color={colors.text} />
            </Pressable>
            <Text style={[Typography.h3, { color: colors.text }]}>
              {strings.tools.favoritesTitle}
            </Text>
            <View style={{ width: 26 }} />
          </View>
          <ScrollView contentContainerStyle={{ padding: Spacing.base, gap: Spacing.sm }}>
            {favoriteMeds.length === 0 ? (
              <Text style={[Typography.body, { color: colors.textSecondary }]}>
                No favorite medicines saved yet.
              </Text>
            ) : (
              favoriteMeds.map((med) => (
                <Pressable
                  key={med.id}
                  onPress={() => {
                    setFavoritesOpen(false);
                    router.push(`/medicine/${med.id}`);
                  }}>
                  <Card style={styles.toolCard}>
                    <Ionicons name="heart" size={20} color={colors.error} />
                    <View style={{ flex: 1 }}>
                      <Text style={[Typography.bodyMedium, { color: colors.text }]}>
                        {med.name}
                      </Text>
                      <Text style={[Typography.caption, { color: colors.textSecondary }]}>
                        {med.purpose}
                      </Text>
                    </View>
                  </Card>
                </Pressable>
              ))
            )}
          </ScrollView>
        </SafeAreaView>
      </Modal>

      {/* TTS Reader Modal */}
      <Modal visible={ttsOpen} animationType="slide">
        <SafeAreaView style={[styles.container, { backgroundColor: colors.background }]}>
          <View style={styles.modalHeader}>
            <Pressable
              onPress={() => {
                void Speech.stop();
                setSpeaking(false);
                setTtsOpen(false);
              }}>
              <Ionicons name="close" size={26} color={colors.text} />
            </Pressable>
            <Text style={[Typography.h3, { color: colors.text }]}>
              {strings.tools.ttsTitle}
            </Text>
            <View style={{ width: 26 }} />
          </View>
          <View style={{ padding: Spacing.base, gap: Spacing.md }}>
            <View style={{ flexDirection: 'row', gap: Spacing.sm }}>
              {(['en', 'ta', 'te'] as const).map((code) => (
                <Button
                  key={code}
                  title={
                    code === 'en' ? 'English' : code === 'ta' ? 'தமிழ்' : 'తెలుగు'
                  }
                  variant={ttsLang === code ? 'primary' : 'outline'}
                  onPress={() => setTtsLang(code)}
                  style={{ flex: 1 }}
                />
              ))}
            </View>
            <TextInput
              value={ttsText}
              onChangeText={setTtsText}
              multiline
              numberOfLines={5}
              style={[
                styles.textArea,
                {
                  backgroundColor: colors.surface,
                  borderColor: colors.border,
                  color: colors.text,
                },
              ]}
            />
            <Button
              title={
                speaking ? strings.medicine.stopReading : strings.medicine.readAloud
              }
              variant={speaking ? 'danger' : 'primary'}
              onPress={toggleSpeak}
            />
          </View>
        </SafeAreaView>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  scrollContent: { padding: Spacing.base, gap: Spacing.md, paddingBottom: Spacing.xxxl },
  grid: { gap: Spacing.sm },
  toolCard: { flexDirection: 'row', alignItems: 'center', gap: Spacing.md },
  toolIcon: {
    width: 48,
    height: 48,
    borderRadius: Radii.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
  modalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: Spacing.base,
  },
  input: {
    minHeight: 44,
    borderWidth: 1,
    borderRadius: Radii.md,
    paddingHorizontal: Spacing.md,
    fontSize: 14,
  },
  textArea: {
    minHeight: 120,
    borderWidth: 1,
    borderRadius: Radii.md,
    padding: Spacing.md,
    textAlignVertical: 'top',
    fontSize: 15,
  },
});
