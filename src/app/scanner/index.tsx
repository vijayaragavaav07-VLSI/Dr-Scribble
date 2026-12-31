import { Ionicons } from '@expo/vector-icons';
import { CameraView, useCameraPermissions } from 'expo-camera';
import { Image } from 'expo-image';
import * as ImagePicker from 'expo-image-picker';
import { useLocalSearchParams, useRouter } from 'expo-router';
import React, { useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import {
  extractPrescriptionWithGemini,
  type ExtractionSource,
  type ExtractionStage,
} from '@/ai/gemini-prescription';
import { parsePrescriptionText } from '@/ai/ocr-service';
import { MedicineGuideCard } from '@/components/scanner/MedicineGuideCard';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { DisclaimerBanner } from '@/components/ui/DisclaimerBanner';
import { SkeletonBlock } from '@/components/ui/SkeletonBlock';
import { formatRelationshipLabel } from '@/family/family-store';
import { useFamilyState } from '@/family/use-family-state';
import { useAppState } from '@/hooks/use-app-state';
import { useAppTheme } from '@/hooks/use-app-theme';
import {
  autoCropDocument,
  optimizeForExport,
  persistImageLocally,
  rotateImage90,
  type ScanFilterMode,
} from '@/scanner/image-processor';
import { generatePrescriptionPdf, shareFileUri } from '@/scanner/pdf-export';
import type {
  DocumentCategory,
  ExtractedMedicine,
  PrescriptionDocument,
  PrescriptionPage,
} from '@/types';
import { Radii, Spacing, Typography } from '@/theme';

interface DraftPage {
  id: string;
  imageUri: string;
  width: number;
  height: number;
  filterMode: ScanFilterMode;
  rotation: number;
  brightnessOffset: number; // -2 to +2
  contrastLevel: number; // 0 to 2
}

type Stage = 'capture' | 'edit' | 'review';

export default function ScannerScreen() {
  const { mode, patientId: routePatientId } = useLocalSearchParams<{
    mode?: string;
    patientId?: string;
  }>();
  const { colors } = useAppTheme();
  const { strings, settings, folders, addDocument } = useAppState();
  const { patients, defaultPatient, recordPrescriptionMedicines } =
    useFamilyState();
  const router = useRouter();
  const cameraRef = useRef<CameraView>(null);

  const [selectedPatientId, setSelectedPatientId] = useState<string>(
    routePatientId || defaultPatient.id
  );

  const [permission, requestPermission] = useCameraPermissions();
  const [stage, setStage] = useState<Stage>('capture');
  const [flash, setFlash] = useState<'off' | 'on'>('off');
  const [busy, setBusy] = useState(false);

  const [pages, setPages] = useState<DraftPage[]>([]);
  const [activeIndex, setActiveIndex] = useState(0);

  // Review / OCR fields
  const [rawOcrText, setRawOcrText] = useState('');
  const [title, setTitle] = useState('Prescription Scan');
  const [category, setCategory] = useState<DocumentCategory>('prescriptions');
  const [folderId] = useState<string>(folders[0]?.id ?? '');
  const [patientName, setPatientName] = useState('');
  const [doctorName, setDoctorName] = useState('');
  const [hospitalName, setHospitalName] = useState('');
  const [prescriptionDate, setPrescriptionDate] = useState(
    new Date().toISOString().slice(0, 10)
  );
  const [notes, setNotes] = useState('');
  const [medicines, setMedicines] = useState<ExtractedMedicine[]>([]);
  const [extracting, setExtracting] = useState(false);
  const [extractionStage, setExtractionStage] =
    useState<ExtractionStage>('preparing');
  const [extractionSource, setExtractionSource] =
    useState<ExtractionSource>('local_fallback');
  const [extractionBanner, setExtractionBanner] = useState<string>('');

  const activePage = pages[activeIndex];

  const handlePickGallery = async () => {
    if (busy) return;
    setBusy(true);
    try {
      const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (!perm.granted) {
        Alert.alert(
          'Gallery Permission Required',
          'Please allow photo library access to upload prescription images.'
        );
        return;
      }
      const res = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ['images'],
        allowsMultipleSelection: true,
        quality: 0.92,
      });
      if (res.canceled || !res.assets?.length) return;

      const added: DraftPage[] = [];
      for (const asset of res.assets) {
        const savedUri = await persistImageLocally(asset.uri);
        added.push({
          id: `page-${Date.now()}-${added.length}`,
          imageUri: savedUri,
          width: asset.width || 1200,
          height: asset.height || 1600,
          filterMode: settings.autoEnhanceScans ? 'enhanced' : 'original',
          rotation: 0,
          brightnessOffset: 0,
          contrastLevel: 1,
        });
      }
      setPages((prev) => {
        const next = [...prev, ...added];
        setActiveIndex(next.length - 1);
        return next;
      });
      setStage('edit');
    } catch (err) {
      Alert.alert(
        'Upload Failed',
        err instanceof Error ? err.message : 'Could not load image from gallery.'
      );
    } finally {
      setBusy(false);
    }
  };

  useEffect(() => {
    if (mode === 'gallery' && pages.length === 0) {
      const timer = setTimeout(() => {
        void handlePickGallery();
      }, 0);
      return () => clearTimeout(timer);
    }
    return undefined;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mode]);

  const handleCapture = async () => {
    if (!cameraRef.current || busy) return;
    setBusy(true);
    try {
      const photo = await cameraRef.current.takePictureAsync({ quality: 0.9 });
      if (!photo?.uri) return;
      const savedUri = await persistImageLocally(photo.uri);
      const newPage: DraftPage = {
        id: `page-${Date.now()}`,
        imageUri: savedUri,
        width: photo.width || 1200,
        height: photo.height || 1600,
        filterMode: settings.autoEnhanceScans ? 'enhanced' : 'original',
        rotation: 0,
        brightnessOffset: 0,
        contrastLevel: 1,
      };
      setPages((prev) => {
        const next = [...prev, newPage];
        setActiveIndex(next.length - 1);
        return next;
      });
      setStage('edit');
    } catch (err) {
      Alert.alert(
        'Capture Failed',
        err instanceof Error ? err.message : 'Unable to capture image.'
      );
    } finally {
      setBusy(false);
    }
  };

  const updateActivePage = (partial: Partial<DraftPage>) => {
    setPages((prev) =>
      prev.map((p, idx) => (idx === activeIndex ? { ...p, ...partial } : p))
    );
  };

  const handleRotate = async () => {
    if (!activePage || busy) return;
    setBusy(true);
    try {
      const rotatedUri = await rotateImage90(activePage.imageUri);
      updateActivePage({
        imageUri: rotatedUri,
        width: activePage.height,
        height: activePage.width,
        rotation: (activePage.rotation + 90) % 360,
      });
    } finally {
      setBusy(false);
    }
  };

  const handleAutoCrop = async () => {
    if (!activePage || busy) return;
    setBusy(true);
    try {
      const cropped = await autoCropDocument(
        activePage.imageUri,
        activePage.width,
        activePage.height
      );
      updateActivePage({
        imageUri: cropped.uri,
        width: cropped.width,
        height: cropped.height,
      });
    } finally {
      setBusy(false);
    }
  };

  const handleRetakeCurrent = () => {
    setPages((prev) => prev.filter((_, idx) => idx !== activeIndex));
    setActiveIndex(0);
    setStage('capture');
  };

  const handleProceedToReview = async () => {
    if (!activePage || extracting) return;
    setExtracting(true);
    setExtractionStage('preparing');
    setStage('review');
    try {
      const result = await extractPrescriptionWithGemini(
        activePage.imageUri,
        rawOcrText,
        setExtractionStage
      );
      setExtractionSource(result.source);
      setExtractionBanner(result.statusMessage);
      if (result.patientName) setPatientName(result.patientName);
      if (result.doctorName) setDoctorName(result.doctorName);
      if (result.hospitalName) setHospitalName(result.hospitalName);
      if (result.prescriptionDate) setPrescriptionDate(result.prescriptionDate);
      if (result.notes) setNotes(result.notes);
      setMedicines(result.medicines);
    } finally {
      setExtracting(false);
    }
  };

  const handleRunTextParse = () => {
    const parsed = parsePrescriptionText(rawOcrText);
    setPatientName((prev) => parsed.patientName || prev);
    setDoctorName((prev) => parsed.doctorName || prev);
    setHospitalName((prev) => parsed.hospitalName || prev);
    setPrescriptionDate((prev) => parsed.prescriptionDate || prev);
    setMedicines(parsed.medicines);
  };

  const updateMedicine = (id: string, partial: Partial<ExtractedMedicine>) => {
    setMedicines((prev) =>
      prev.map((m) =>
        m.id === id
          ? {
              ...m,
              ...partial,
              confidence:
                (partial.name ?? m.name).trim().length > 0 &&
                (partial.strength ?? m.strength ?? '').trim().length > 0
                  ? 'high'
                  : 'low',
              needsManualVerification:
                (partial.name ?? m.name).trim().length === 0 ||
                (partial.strength ?? m.strength ?? '').trim().length === 0,
            }
          : m
      )
    );
  };

  const addEmptyMedicine = () => {
    setMedicines((prev) => [
      ...prev,
      {
        id: `med-${Date.now()}`,
        name: '',
        brandName: '',
        strength: '',
        dosage: '',
        frequency: '',
        duration: '',
        route: '',
        instructions: '',
        confidence: 'low',
        needsManualVerification: true,
      },
    ]);
  };

  const buildDocumentObject = (pdfUri?: string): PrescriptionDocument => {
    const docId = `doc-${Date.now()}`;
    const now = new Date().toISOString();
    const mappedPages: PrescriptionPage[] = pages.map((p, idx) => ({
      id: p.id,
      prescriptionId: docId,
      pageNumber: idx + 1,
      imageUri: p.imageUri,
      enhancedImageUri: p.imageUri,
      filterMode: p.filterMode,
      rotation: p.rotation,
    }));

    return {
      id: docId,
      patientId: selectedPatientId || defaultPatient.id,
      title: title.trim() || `Prescription ${now.slice(0, 10)}`,
      category,
      folderId: folderId || undefined,
      patientName: patientName.trim() || undefined,
      doctorName: doctorName.trim() || undefined,
      hospitalName: hospitalName.trim() || undefined,
      prescriptionDate: prescriptionDate.trim() || undefined,
      notes: notes.trim() || undefined,
      pages: mappedPages,
      medicines: medicines.filter(
        (m) => m.name.trim().length > 0 || (m.instructions ?? '').trim().length > 0
      ),
      pdfUri,
      isFavorite: false,
      createdAt: now,
      updatedAt: now,
    };
  };

  const handleSaveDocument = async () => {
    if (pages.length === 0) return;
    setBusy(true);
    try {
      const targetPatientId = selectedPatientId || defaultPatient.id;
      const draftDoc = buildDocumentObject();
      const pdfUri = await generatePrescriptionPdf(draftDoc);
      const savedDoc: PrescriptionDocument = {
        ...draftDoc,
        patientId: targetPatientId,
        pdfUri,
      };
      await addDocument(savedDoc);
      await recordPrescriptionMedicines(savedDoc, targetPatientId);
      const selectedPatient = patients.find((p) => p.id === targetPatientId);
      Alert.alert(
        'Saved',
        `Prescription saved for ${selectedPatient?.name ?? 'patient'} in Document Library & Family Health.`,
        [{ text: 'OK', onPress: () => router.replace('/(tabs)/library') }]
      );
    } catch (err) {
      Alert.alert(
        'Save Failed',
        err instanceof Error ? err.message : 'Unable to save document.'
      );
    } finally {
      setBusy(false);
    }
  };

  const handleExportPdf = async () => {
    if (pages.length === 0) return;
    setBusy(true);
    try {
      const draftDoc = buildDocumentObject();
      const pdfUri = await generatePrescriptionPdf(draftDoc);
      await shareFileUri(pdfUri, 'Export Prescription PDF');
    } catch (err) {
      Alert.alert(
        'Export Failed',
        err instanceof Error ? err.message : 'Unable to export PDF.'
      );
    } finally {
      setBusy(false);
    }
  };

  const handleExportImage = async (format: 'jpeg' | 'png') => {
    if (!activePage) return;
    setBusy(true);
    try {
      const outUri = await optimizeForExport(activePage.imageUri, format);
      await shareFileUri(outUri, `Export ${format.toUpperCase()}`);
    } catch (err) {
      Alert.alert(
        'Export Failed',
        err instanceof Error ? err.message : 'Unable to export image.'
      );
    } finally {
      setBusy(false);
    }
  };

  // --- STAGE 1: CAPTURE ---
  if (stage === 'capture') {
    if (!permission) {
      return (
        <SafeAreaView style={[styles.center, { backgroundColor: colors.background }]}>
          <ActivityIndicator size="large" color={colors.primary} />
        </SafeAreaView>
      );
    }

    if (!permission.granted) {
      return (
        <SafeAreaView style={[styles.container, { backgroundColor: colors.background }]}>
          <View style={styles.topHeader}>
            <Pressable onPress={() => router.back()} style={styles.iconBtn}>
              <Ionicons name="close" size={24} color={colors.text} />
            </Pressable>
            <Text style={[Typography.h3, { color: colors.text }]}>
              {strings.scanner.title}
            </Text>
            <View style={{ width: 40 }} />
          </View>
          <View style={styles.permBox}>
            <View style={[styles.permIcon, { backgroundColor: colors.primarySoft }]}>
              <Ionicons name="camera-outline" size={44} color={colors.primary} />
            </View>
            <Text style={[Typography.h2, { color: colors.text, textAlign: 'center' }]}>
              {strings.scanner.cameraPermissionTitle}
            </Text>
            <Text
              style={[
                Typography.body,
                { color: colors.textSecondary, textAlign: 'center' },
              ]}>
              {strings.scanner.cameraPermissionDesc}
            </Text>
            <Button title={strings.scanner.grantPermission} onPress={requestPermission} />
            <Button
              title={strings.home.uploadPrescription}
              variant="outline"
              onPress={handlePickGallery}
            />
          </View>
        </SafeAreaView>
      );
    }

    return (
      <View style={styles.cameraRoot}>
        <CameraView
          ref={cameraRef}
          style={StyleSheet.absoluteFill}
          facing="back"
          flash={flash}
        />
        <SafeAreaView style={styles.cameraOverlay}>
          <View style={styles.cameraTopBar}>
            <Pressable onPress={() => router.back()} style={styles.camCircleBtn}>
              <Ionicons name="close" size={24} color="#FFFFFF" />
            </Pressable>
            <View style={styles.pagePill}>
              <Text style={styles.pagePillText}>
                {pages.length} {strings.scanner.pagesCount}
              </Text>
            </View>
            <Pressable
              onPress={() => setFlash((f) => (f === 'off' ? 'on' : 'off'))}
              style={styles.camCircleBtn}>
              <Ionicons
                name={flash === 'on' ? 'flash' : 'flash-off'}
                size={22}
                color="#FFFFFF"
              />
            </Pressable>
          </View>

          {/* Document alignment frame */}
          <View style={styles.guideFrame}>
            <View style={[styles.corner, styles.tl]} />
            <View style={[styles.corner, styles.tr]} />
            <View style={[styles.corner, styles.bl]} />
            <View style={[styles.corner, styles.br]} />
            <Text style={styles.guideText}>Align prescription inside frame</Text>
          </View>

          <View style={styles.cameraBottomBar}>
            <Pressable onPress={handlePickGallery} style={styles.camActionSide}>
              <Ionicons name="images-outline" size={26} color="#FFFFFF" />
              <Text style={styles.camSideLabel}>{strings.scanner.uploadGallery}</Text>
            </Pressable>

            <Pressable
              onPress={handleCapture}
              disabled={busy}
              style={styles.shutterOuter}>
              <View style={styles.shutterInner}>
                {busy && <ActivityIndicator color="#0D9488" />}
              </View>
            </Pressable>

            {pages.length > 0 ? (
              <Pressable onPress={() => setStage('edit')} style={styles.camActionSide}>
                <Ionicons name="checkmark-circle" size={28} color="#14B8A6" />
                <Text style={styles.camSideLabel}>Edit ({pages.length})</Text>
              </Pressable>
            ) : (
              <View style={styles.camActionSide} />
            )}
          </View>
        </SafeAreaView>
      </View>
    );
  }

  // --- STAGE 2: EDIT & ENHANCE ---
  if (stage === 'edit' && activePage) {
    const filterOverlayOpacity =
      activePage.filterMode === 'bw'
        ? 0.25
        : activePage.filterMode === 'grayscale'
          ? 0.12
          : 0;

    return (
      <SafeAreaView style={[styles.container, { backgroundColor: colors.background }]}>
        <View style={styles.topHeader}>
          <Pressable onPress={() => setStage('capture')} style={styles.iconBtn}>
            <Ionicons name="arrow-back" size={24} color={colors.text} />
          </Pressable>
          <Text style={[Typography.h3, { color: colors.text }]}>
            Page {activeIndex + 1} of {pages.length}
          </Text>
          <Pressable onPress={() => setStage('capture')} style={styles.iconBtn}>
            <Ionicons name="add-circle-outline" size={24} color={colors.primary} />
          </Pressable>
        </View>

        <View style={[styles.previewBox, { backgroundColor: '#0F172A' }]}>
          <Image
            source={{ uri: activePage.imageUri }}
            style={[
              styles.previewImage,
              {
                opacity: Math.max(0.65, 1 + activePage.brightnessOffset * 0.1),
              },
            ]}
            contentFit="contain"
          />
          {filterOverlayOpacity > 0 && (
            <View
              pointerEvents="none"
              style={[
                StyleSheet.absoluteFill,
                {
                  backgroundColor:
                    activePage.filterMode === 'bw' ? '#000000' : '#64748B',
                  opacity: filterOverlayOpacity,
                },
              ]}
            />
          )}
          {busy && (
            <View style={styles.busyOverlay}>
              <ActivityIndicator size="large" color="#FFFFFF" />
            </View>
          )}
        </View>

        {/* Multi-page thumbnails */}
        {pages.length > 1 && (
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.thumbStrip}>
            {pages.map((p, idx) => (
              <Pressable
                key={p.id}
                onPress={() => setActiveIndex(idx)}
                style={[
                  styles.thumbItem,
                  {
                    borderColor:
                      idx === activeIndex ? colors.primary : colors.border,
                  },
                ]}>
                <Image source={{ uri: p.imageUri }} style={styles.thumbImg} />
                <Text style={[Typography.small, { color: colors.text }]}>P{idx + 1}</Text>
              </Pressable>
            ))}
          </ScrollView>
        )}

        <ScrollView contentContainerStyle={styles.editControls}>
          {/* Filter Modes */}
          <Text style={[Typography.captionMedium, { color: colors.textSecondary }]}>
            {strings.scanner.filters}
          </Text>
          <View style={styles.filterRow}>
            {(
              [
                { key: 'original', label: strings.scanner.filterOriginal },
                { key: 'enhanced', label: strings.scanner.filterEnhanced },
                { key: 'grayscale', label: strings.scanner.filterGrayscale },
                { key: 'bw', label: strings.scanner.filterBw },
              ] as { key: ScanFilterMode; label: string }[]
            ).map((f) => {
              const active = activePage.filterMode === f.key;
              return (
                <Pressable
                  key={f.key}
                  onPress={() => updateActivePage({ filterMode: f.key })}
                  style={[
                    styles.filterChip,
                    {
                      backgroundColor: active ? colors.primarySoft : colors.surface,
                      borderColor: active ? colors.primary : colors.border,
                    },
                  ]}>
                  <Text
                    style={[
                      Typography.small,
                      { color: active ? colors.primaryDark : colors.text },
                    ]}>
                    {f.label}
                  </Text>
                </Pressable>
              );
            })}
          </View>

          {/* Image Tools */}
          <View style={styles.toolRow}>
            <Button
              title={strings.scanner.rotate}
              variant="outline"
              onPress={handleRotate}
              style={{ flex: 1 }}
            />
            <Button
              title={strings.scanner.cropDocument}
              variant="outline"
              onPress={handleAutoCrop}
              style={{ flex: 1 }}
            />
          </View>

          <View style={styles.toolRow}>
            <Button
              title={strings.scanner.retake}
              variant="ghost"
              onPress={handleRetakeCurrent}
              style={{ flex: 1 }}
            />
            <Button
              title="Export PNG"
              variant="secondary"
              onPress={() => handleExportImage('png')}
              style={{ flex: 1 }}
            />
          </View>

          <Button
            title={`${strings.scanner.extractInfo} (${pages.length} page${
              pages.length > 1 ? 's' : ''
            })`}
            onPress={handleProceedToReview}
          />
        </ScrollView>
      </SafeAreaView>
    );
  }

  // --- STAGE 3: OCR EXTRACTION & REVIEW ---
  return (
    <SafeAreaView style={[styles.container, { backgroundColor: colors.background }]}>
      <View style={styles.topHeader}>
        <Pressable onPress={() => setStage('edit')} style={styles.iconBtn}>
          <Ionicons name="arrow-back" size={24} color={colors.text} />
        </Pressable>
        <Text style={[Typography.h3, { color: colors.text }]}>
          {strings.scanner.extractInfo}
        </Text>
        <Pressable onPress={() => router.back()} style={styles.iconBtn}>
          <Ionicons name="close" size={24} color={colors.text} />
        </Pressable>
      </View>

      <ScrollView contentContainerStyle={styles.reviewScroll}>
        {extracting ? (
          <Card style={{ gap: Spacing.md, padding: Spacing.lg }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: Spacing.md }}>
              <ActivityIndicator size="small" color={colors.primary} />
              <View style={{ flex: 1 }}>
                <Text style={[Typography.h3, { color: colors.text }]}>
                  {extractionStage === 'preparing'
                    ? 'Optimizing Prescription Image...'
                    : extractionStage === 'analyzing'
                      ? 'Analyzing Prescription...'
                      : extractionStage === 'identifying'
                        ? 'Identifying Medicines & Dosages...'
                        : 'Preparing Medicine Information...'}
                </Text>
                <Text style={[Typography.small, { color: colors.textSecondary }]}>
                  Secure Gemini AI extraction in progress
                </Text>
              </View>
            </View>
            <SkeletonBlock width="70%" height={14} />
            <SkeletonBlock width="92%" height={12} />
            <SkeletonBlock width="58%" height={12} />
          </Card>
        ) : (
          <DisclaimerBanner
            tone={extractionSource === 'gemini' ? 'info' : 'warning'}
            text={extractionBanner || strings.scanner.phase1OcrNotice}
          />
        )}

        {!extracting && (
          <Button
            title="Retry Gemini Image Analysis"
            variant="outline"
            onPress={handleProceedToReview}
          />
        )}

        {/* Optional OCR Text Paste / Local Parse */}
        <Card style={{ gap: Spacing.sm }}>
          <Text style={[Typography.h3, { color: colors.text }]}>
            OCR Text / Prescription Notes
          </Text>
          <Text style={[Typography.caption, { color: colors.textSecondary }]}>
            Paste or type prescription text to extract structured medicine fields locally:
          </Text>
          <TextInput
            value={rawOcrText}
            onChangeText={setRawOcrText}
            multiline
            numberOfLines={3}
            placeholder="e.g. Dr. Kumar | Patient: Arun | Paracetamol 500mg 1-0-1 for 3 days"
            placeholderTextColor={colors.textMuted}
            style={[
              styles.textArea,
              {
                backgroundColor: colors.background,
                borderColor: colors.border,
                color: colors.text,
              },
            ]}
          />
          <Button
            title="Parse Prescription Text"
            variant="secondary"
            onPress={handleRunTextParse}
          />
        </Card>

        {/* Select Patient Profile before saving */}
        <Card style={{ gap: Spacing.sm }}>
          <View style={styles.medHeader}>
            <Text style={[Typography.h3, { color: colors.text }]}>
              Patient Profile
            </Text>
            <Pressable onPress={() => router.push('/family')}>
              <Text style={[Typography.small, { color: colors.primary }]}>
                Manage Family
              </Text>
            </Pressable>
          </View>
          <Text style={[Typography.caption, { color: colors.textSecondary }]}>
            Choose which family member this prescription belongs to:
          </Text>
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={{ gap: 8 }}>
            {patients.map((p) => {
              const active = selectedPatientId === p.id;
              return (
                <Pressable
                  key={p.id}
                  onPress={() => {
                    setSelectedPatientId(p.id);
                    if (!patientName.trim()) {
                      setPatientName(p.name);
                    }
                  }}
                  style={[
                    styles.filterChip,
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
                      {
                        color: active ? colors.primaryDark : colors.text,
                        fontWeight: active ? '700' : '500',
                      },
                    ]}>
                    {p.name} ({formatRelationshipLabel(p.relationship, p.customRelationship)})
                  </Text>
                </Pressable>
              );
            })}
          </ScrollView>
        </Card>

        {/* Document Metadata */}
        <Card style={{ gap: Spacing.sm }}>
          <Text style={[Typography.h3, { color: colors.text }]}>Document Details</Text>
          {[
            { label: 'Title', value: title, setter: setTitle },
            { label: 'Patient Name', value: patientName, setter: setPatientName },
            { label: 'Doctor Name', value: doctorName, setter: setDoctorName },
            { label: 'Hospital / Clinic', value: hospitalName, setter: setHospitalName },
            { label: 'Date', value: prescriptionDate, setter: setPrescriptionDate },
            { label: 'Additional Notes', value: notes, setter: setNotes },
          ].map((f) => (
            <View key={f.label} style={{ gap: 4 }}>
              <Text style={[Typography.small, { color: colors.textSecondary }]}>
                {f.label}
              </Text>
              <TextInput
                value={f.value}
                onChangeText={f.setter}
                placeholder={`Enter ${f.label.toLowerCase()}`}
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
            </View>
          ))}

          <Text style={[Typography.small, { color: colors.textSecondary }]}>Category</Text>
          <View style={styles.filterRow}>
            {(
              [
                { key: 'prescriptions', label: 'Prescription' },
                { key: 'medical_reports', label: 'Medical' },
                { key: 'lab_reports', label: 'Lab' },
                { key: 'other', label: 'Other' },
              ] as { key: DocumentCategory; label: string }[]
            ).map((c) => {
              const active = category === c.key;
              return (
                <Pressable
                  key={c.key}
                  onPress={() => setCategory(c.key)}
                  style={[
                    styles.filterChip,
                    {
                      backgroundColor: active ? colors.primarySoft : colors.background,
                      borderColor: active ? colors.primary : colors.border,
                    },
                  ]}>
                  <Text
                    style={[
                      Typography.small,
                      { color: active ? colors.primaryDark : colors.text },
                    ]}>
                    {c.label}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        </Card>

        {/* Extracted Medicines */}
        <View style={styles.medHeader}>
          <Text style={[Typography.h3, { color: colors.text }]}>
            Extracted Medicines ({medicines.length})
          </Text>
          <Pressable onPress={addEmptyMedicine}>
            <Text style={[Typography.bodyMedium, { color: colors.primary }]}>+ Add</Text>
          </Pressable>
        </View>

        {medicines.map((med, idx) => (
          <Card key={med.id} style={{ gap: Spacing.sm }}>
            <View style={styles.medCardTop}>
              <Text style={[Typography.bodyMedium, { color: colors.text }]}>
                Medicine #{idx + 1}
              </Text>
              <Badge
                label={med.needsManualVerification ? 'Verify Manually' : 'Identified'}
                tone={med.needsManualVerification ? 'warning' : 'success'}
              />
            </View>

            {med.needsManualVerification && (
              <DisclaimerBanner
                tone="warning"
                text={strings.scanner.lowConfidenceWarning}
              />
            )}

            <TextInput
              value={med.name}
              onChangeText={(v) => updateMedicine(med.id, { name: v })}
              placeholder="Medicine Name"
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
            <View style={styles.toolRow}>
              <TextInput
                value={med.brandName ?? ''}
                onChangeText={(v) => updateMedicine(med.id, { brandName: v })}
                placeholder="Brand Name (optional)"
                placeholderTextColor={colors.textMuted}
                style={[
                  styles.input,
                  {
                    flex: 1,
                    backgroundColor: colors.background,
                    borderColor: colors.border,
                    color: colors.text,
                  },
                ]}
              />
              <TextInput
                value={med.dosage ?? ''}
                onChangeText={(v) => updateMedicine(med.id, { dosage: v })}
                placeholder="Dosage (e.g. 1 tab)"
                placeholderTextColor={colors.textMuted}
                style={[
                  styles.input,
                  {
                    flex: 1,
                    backgroundColor: colors.background,
                    borderColor: colors.border,
                    color: colors.text,
                  },
                ]}
              />
            </View>
            <View style={styles.toolRow}>
              <TextInput
                value={med.strength ?? ''}
                onChangeText={(v) => updateMedicine(med.id, { strength: v })}
                placeholder="Strength (e.g. 500mg)"
                placeholderTextColor={colors.textMuted}
                style={[
                  styles.input,
                  {
                    flex: 1,
                    backgroundColor: colors.background,
                    borderColor: colors.border,
                    color: colors.text,
                  },
                ]}
              />
              <TextInput
                value={med.frequency ?? ''}
                onChangeText={(v) => updateMedicine(med.id, { frequency: v })}
                placeholder="Frequency (e.g. 1-0-1)"
                placeholderTextColor={colors.textMuted}
                style={[
                  styles.input,
                  {
                    flex: 1,
                    backgroundColor: colors.background,
                    borderColor: colors.border,
                    color: colors.text,
                  },
                ]}
              />
            </View>
            <View style={styles.toolRow}>
              <TextInput
                value={med.duration ?? ''}
                onChangeText={(v) => updateMedicine(med.id, { duration: v })}
                placeholder="Duration (e.g. 5 days)"
                placeholderTextColor={colors.textMuted}
                style={[
                  styles.input,
                  {
                    flex: 1,
                    backgroundColor: colors.background,
                    borderColor: colors.border,
                    color: colors.text,
                  },
                ]}
              />
              <TextInput
                value={med.route ?? ''}
                onChangeText={(v) => updateMedicine(med.id, { route: v })}
                placeholder="Route (e.g. Oral)"
                placeholderTextColor={colors.textMuted}
                style={[
                  styles.input,
                  {
                    flex: 1,
                    backgroundColor: colors.background,
                    borderColor: colors.border,
                    color: colors.text,
                  },
                ]}
              />
            </View>
            <TextInput
              value={med.instructions ?? ''}
              onChangeText={(v) => updateMedicine(med.id, { instructions: v })}
              placeholder="Instructions (e.g. After food)"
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

            <MedicineGuideCard
              medicine={med}
              otherMedicineNames={medicines
                .map((m) => m.name.trim())
                .filter(Boolean)}
            />
          </Card>
        ))}

        <View style={styles.finalActions}>
          <Button
            title={strings.scanner.saveDocument}
            onPress={handleSaveDocument}
            loading={busy}
          />
          <Button
            title={strings.scanner.exportPdf}
            variant="outline"
            onPress={handleExportPdf}
            disabled={busy}
          />
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  center: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  topHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: Spacing.sm,
    paddingVertical: Spacing.sm,
  },
  iconBtn: { width: 40, height: 40, alignItems: 'center', justifyContent: 'center' },
  permBox: {
    flex: 1,
    padding: Spacing.xl,
    justifyContent: 'center',
    gap: Spacing.md,
  },
  permIcon: {
    width: 84,
    height: 84,
    borderRadius: Radii.pill,
    alignItems: 'center',
    justifyContent: 'center',
    alignSelf: 'center',
  },
  cameraRoot: { flex: 1, backgroundColor: '#000000' },
  cameraOverlay: { flex: 1, justifyContent: 'space-between', padding: Spacing.base },
  cameraTopBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  camCircleBtn: {
    width: 44,
    height: 44,
    borderRadius: Radii.pill,
    backgroundColor: 'rgba(0,0,0,0.5)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  pagePill: {
    paddingHorizontal: Spacing.md,
    paddingVertical: 6,
    borderRadius: Radii.pill,
    backgroundColor: 'rgba(0,0,0,0.6)',
  },
  pagePillText: { color: '#FFFFFF', fontWeight: '600', fontSize: 13 },
  guideFrame: {
    flex: 1,
    marginVertical: Spacing.xl,
    marginHorizontal: Spacing.md,
    justifyContent: 'center',
    alignItems: 'center',
  },
  corner: {
    position: 'absolute',
    width: 28,
    height: 28,
    borderColor: '#14B8A6',
  },
  tl: { top: 0, left: 0, borderTopWidth: 3, borderLeftWidth: 3 },
  tr: { top: 0, right: 0, borderTopWidth: 3, borderRightWidth: 3 },
  bl: { bottom: 0, left: 0, borderBottomWidth: 3, borderLeftWidth: 3 },
  br: { bottom: 0, right: 0, borderBottomWidth: 3, borderRightWidth: 3 },
  guideText: {
    color: 'rgba(255,255,255,0.85)',
    backgroundColor: 'rgba(0,0,0,0.45)',
    paddingHorizontal: Spacing.md,
    paddingVertical: 6,
    borderRadius: Radii.pill,
    fontSize: 12,
  },
  cameraBottomBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-around',
    paddingBottom: Spacing.md,
  },
  camActionSide: { width: 72, alignItems: 'center', gap: 4 },
  camSideLabel: { color: '#FFFFFF', fontSize: 12, fontWeight: '600' },
  shutterOuter: {
    width: 74,
    height: 74,
    borderRadius: Radii.pill,
    borderWidth: 4,
    borderColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  shutterInner: {
    width: 58,
    height: 58,
    borderRadius: Radii.pill,
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  previewBox: { height: 280, position: 'relative' },
  previewImage: { width: '100%', height: '100%' },
  busyOverlay: {
    ...StyleSheet.absoluteFill,
    backgroundColor: 'rgba(0,0,0,0.45)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  thumbStrip: { paddingHorizontal: Spacing.base, paddingVertical: Spacing.sm, gap: Spacing.sm },
  thumbItem: {
    borderWidth: 2,
    borderRadius: Radii.sm,
    padding: 2,
    alignItems: 'center',
    gap: 2,
  },
  thumbImg: { width: 48, height: 60, borderRadius: 4 },
  editControls: { padding: Spacing.base, gap: Spacing.md },
  filterRow: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.xs },
  filterChip: {
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.xs,
    borderRadius: Radii.pill,
    borderWidth: 1,
  },
  toolRow: { flexDirection: 'row', gap: Spacing.sm },
  reviewScroll: { padding: Spacing.base, gap: Spacing.md, paddingBottom: Spacing.xxxl },
  textArea: {
    borderWidth: 1,
    borderRadius: Radii.md,
    padding: Spacing.md,
    minHeight: 80,
    textAlignVertical: 'top',
    fontSize: 14,
  },
  input: {
    minHeight: 44,
    borderWidth: 1,
    borderRadius: Radii.md,
    paddingHorizontal: Spacing.md,
    fontSize: 14,
  },
  medHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  medCardTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  finalActions: { gap: Spacing.sm, marginTop: Spacing.sm },
});
