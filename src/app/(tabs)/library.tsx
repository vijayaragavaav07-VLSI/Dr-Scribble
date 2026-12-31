import { Ionicons } from '@expo/vector-icons';
import { Image } from 'expo-image';
import { useRouter } from 'expo-router';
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

import { matchMedicineByName } from '@/ai/medicine-database';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { EmptyState } from '@/components/ui/EmptyState';
import { useAppState } from '@/hooks/use-app-state';
import { useAppTheme } from '@/hooks/use-app-theme';
import { optimizeForExport } from '@/scanner/image-processor';
import {
  generatePrescriptionPdf,
  printPrescriptionDocument,
  shareFileUri,
} from '@/scanner/pdf-export';
import type { DocumentCategory, PrescriptionDocument } from '@/types';
import { Radii, Spacing, Typography } from '@/theme';

type FilterTab = 'all' | 'favorites' | DocumentCategory;

export default function LibraryScreen() {
  const { colors } = useAppTheme();
  const {
    strings,
    documents,
    folders,
    addFolder,
    updateDocument,
    deleteDocuments,
    toggleDocumentFavorite,
  } = useAppState();
  const router = useRouter();

  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<FilterTab>('all');
  const [selectedFolderId, setSelectedFolderId] = useState<string | null>(null);
  const [sortBy, setSortBy] = useState<'date' | 'name'>('date');
  const [multiSelect, setMultiSelect] = useState(false);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);

  const [detailDoc, setDetailDoc] = useState<PrescriptionDocument | null>(null);
  const [renameText, setRenameText] = useState('');
  const [renaming, setRenaming] = useState(false);

  const [folderModalOpen, setFolderModalOpen] = useState(false);
  const [newFolderName, setNewFolderName] = useState('');
  const [busy, setBusy] = useState(false);

  const filteredDocs = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = documents.filter((doc) => {
      if (filter === 'favorites' && !doc.isFavorite) return false;
      if (
        filter !== 'all' &&
        filter !== 'favorites' &&
        doc.category !== filter
      ) {
        return false;
      }
      if (selectedFolderId && doc.folderId !== selectedFolderId) return false;
      if (!q) return true;
      return (
        doc.title.toLowerCase().includes(q) ||
        (doc.doctorName?.toLowerCase().includes(q) ?? false) ||
        (doc.patientName?.toLowerCase().includes(q) ?? false) ||
        doc.medicines.some((m) => m.name.toLowerCase().includes(q))
      );
    });

    return [...list].sort((a, b) =>
      sortBy === 'name'
        ? a.title.localeCompare(b.title)
        : b.createdAt.localeCompare(a.createdAt)
    );
  }, [documents, filter, selectedFolderId, query, sortBy]);

  const toggleSelectId = (id: string) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  const handleBatchDelete = () => {
    if (selectedIds.length === 0) return;
    Alert.alert(
      'Delete Documents',
      `Delete ${selectedIds.length} selected document(s)?`,
      [
        { text: strings.common.cancel, style: 'cancel' },
        {
          text: strings.common.delete,
          style: 'destructive',
          onPress: async () => {
            await deleteDocuments(selectedIds);
            setSelectedIds([]);
            setMultiSelect(false);
          },
        },
      ]
    );
  };

  const handleCreateFolder = async () => {
    if (!newFolderName.trim()) return;
    await addFolder(newFolderName);
    setNewFolderName('');
    setFolderModalOpen(false);
  };

  const handleRenameSave = async () => {
    if (!detailDoc || !renameText.trim()) return;
    const updated = {
      ...detailDoc,
      title: renameText.trim(),
      updatedAt: new Date().toISOString(),
    };
    await updateDocument(updated);
    setDetailDoc(updated);
    setRenaming(false);
  };

  const handleSharePdf = async (doc: PrescriptionDocument) => {
    setBusy(true);
    try {
      const pdfUri = doc.pdfUri ?? (await generatePrescriptionPdf(doc));
      await shareFileUri(pdfUri, doc.title);
    } catch (err) {
      Alert.alert(
        'Export Error',
        err instanceof Error ? err.message : 'Unable to share PDF.'
      );
    } finally {
      setBusy(false);
    }
  };

  const handlePrintPdf = async (doc: PrescriptionDocument) => {
    setBusy(true);
    try {
      await printPrescriptionDocument(doc);
    } catch (err) {
      Alert.alert(
        'Print Error',
        err instanceof Error ? err.message : 'Printing is unavailable.'
      );
    } finally {
      setBusy(false);
    }
  };

  const handleExportPng = async (doc: PrescriptionDocument) => {
    const first = doc.pages[0]?.imageUri;
    if (!first) return;
    setBusy(true);
    try {
      const pngUri = await optimizeForExport(first, 'png');
      await shareFileUri(pngUri, `${doc.title}.png`);
    } catch (err) {
      Alert.alert(
        'Export Error',
        err instanceof Error ? err.message : 'Unable to export PNG.'
      );
    } finally {
      setBusy(false);
    }
  };

  return (
    <SafeAreaView
      edges={['top', 'left', 'right']}
      style={[styles.container, { backgroundColor: colors.background }]}>
      <View style={styles.header}>
        <Text style={[Typography.h1, { color: colors.text }]}>
          {strings.library.title}
        </Text>
        <View style={styles.headerActions}>
          <Pressable
            onPress={() => setFolderModalOpen(true)}
            style={[styles.chipBtn, { backgroundColor: colors.surface, borderColor: colors.border }]}>
            <Ionicons name="folder-open-outline" size={16} color={colors.primary} />
            <Text style={[Typography.small, { color: colors.text }]}>
              {strings.library.newFolder}
            </Text>
          </Pressable>
          <Pressable
            onPress={() => {
              setMultiSelect((m) => !m);
              setSelectedIds([]);
            }}
            style={[
              styles.chipBtn,
              {
                backgroundColor: multiSelect ? colors.primarySoft : colors.surface,
                borderColor: multiSelect ? colors.primary : colors.border,
              },
            ]}>
            <Text
              style={[
                Typography.small,
                { color: multiSelect ? colors.primaryDark : colors.text },
              ]}>
              {multiSelect ? strings.common.done : strings.library.multiSelect}
            </Text>
          </Pressable>
        </View>
      </View>

      {/* Search + Sort */}
      <View style={styles.searchRow}>
        <View
          style={[
            styles.searchBox,
            { backgroundColor: colors.surface, borderColor: colors.border },
          ]}>
          <Ionicons name="search" size={18} color={colors.textMuted} />
          <TextInput
            value={query}
            onChangeText={setQuery}
            placeholder={strings.library.searchPlaceholder}
            placeholderTextColor={colors.textMuted}
            style={[styles.searchInput, { color: colors.text }]}
          />
          {query.length > 0 && (
            <Pressable onPress={() => setQuery('')}>
              <Ionicons name="close-circle" size={18} color={colors.textMuted} />
            </Pressable>
          )}
        </View>
        <Pressable
          onPress={() => setSortBy((s) => (s === 'date' ? 'name' : 'date'))}
          style={[
            styles.sortBtn,
            { backgroundColor: colors.surface, borderColor: colors.border },
          ]}>
          <Ionicons name="swap-vertical" size={18} color={colors.primary} />
          <Text style={[Typography.small, { color: colors.text }]}>
            {sortBy === 'date' ? strings.library.sortByDate : strings.library.sortByName}
          </Text>
        </Pressable>
      </View>

      {/* Category Filter Chips */}
      <View style={styles.filterSection}>
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.chipsScroll}>
          {(
            [
              { key: 'all', label: strings.library.all },
              { key: 'favorites', label: strings.library.favorites },
              { key: 'prescriptions', label: strings.library.prescriptions },
              { key: 'medical_reports', label: strings.library.medicalReports },
              { key: 'lab_reports', label: strings.library.labReports },
              { key: 'other', label: strings.library.other },
            ] as { key: FilterTab; label: string }[]
          ).map((item) => {
            const active = filter === item.key;
            return (
              <Pressable
                key={item.key}
                onPress={() => setFilter(item.key)}
                style={[
                  styles.filterChip,
                  {
                    backgroundColor: active ? colors.primary : colors.surface,
                    borderColor: active ? colors.primary : colors.border,
                  },
                ]}>
                <Text
                  style={[
                    Typography.captionMedium,
                    { color: active ? colors.textOnPrimary : colors.textSecondary },
                  ]}>
                  {item.label}
                </Text>
              </Pressable>
            );
          })}
        </ScrollView>
      </View>

      {/* Folder Navigation Row */}
      {folders.length > 0 && (
        <View
          style={[
            styles.folderSection,
            { borderBottomColor: colors.borderLight },
          ]}>
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.foldersScroll}>
            <Pressable
              onPress={() => setSelectedFolderId(null)}
              style={[
                styles.folderPill,
                {
                  backgroundColor:
                    selectedFolderId === null
                      ? colors.primarySoft
                      : colors.surface,
                  borderColor:
                    selectedFolderId === null
                      ? colors.primary
                      : colors.border,
                },
              ]}>
              <Ionicons
                name="albums-outline"
                size={14}
                color={
                  selectedFolderId === null
                    ? colors.primaryDark
                    : colors.textSecondary
                }
              />
              <Text
                style={[
                  Typography.small,
                  {
                    color:
                      selectedFolderId === null
                        ? colors.primaryDark
                        : colors.textSecondary,
                  },
                ]}>
                All Folders
              </Text>
            </Pressable>
            {folders.map((f) => {
              const active = selectedFolderId === f.id;
              return (
                <Pressable
                  key={f.id}
                  onPress={() => setSelectedFolderId(active ? null : f.id)}
                  style={[
                    styles.folderPill,
                    {
                      backgroundColor: active
                        ? colors.primarySoft
                        : colors.surface,
                      borderColor: active ? colors.primary : colors.border,
                    },
                  ]}>
                  <Ionicons
                    name="folder-outline"
                    size={14}
                    color={active ? colors.primaryDark : colors.textSecondary}
                  />
                  <Text
                    style={[
                      Typography.small,
                      {
                        color: active
                          ? colors.primaryDark
                          : colors.textSecondary,
                      },
                    ]}>
                    {f.name}
                  </Text>
                </Pressable>
              );
            })}
          </ScrollView>
        </View>
      )}

      {/* Multi-select action bar */}
      {multiSelect && selectedIds.length > 0 && (
        <View style={[styles.batchBar, { backgroundColor: colors.primarySoft }]}>
          <Text style={[Typography.bodyMedium, { color: colors.primaryDark }]}>
            {selectedIds.length} selected
          </Text>
          <Button
            title={strings.common.delete}
            variant="danger"
            onPress={handleBatchDelete}
            style={{ minHeight: 36, paddingVertical: 4 }}
          />
        </View>
      )}

      {/* Document List */}
      <ScrollView contentContainerStyle={styles.listContent}>
        {filteredDocs.length === 0 ? (
          <EmptyState
            icon="folder-open-outline"
            title={strings.library.emptyTitle}
            description={strings.library.emptyDesc}
            actionLabel={strings.home.scanPrescription}
            onAction={() => router.push('/scanner')}
          />
        ) : (
          filteredDocs.map((doc) => {
            const isSelected = selectedIds.includes(doc.id);
            return (
              <Pressable
                key={doc.id}
                onPress={() => {
                  if (multiSelect) {
                    toggleSelectId(doc.id);
                  } else {
                    setDetailDoc(doc);
                    setRenameText(doc.title);
                    setRenaming(false);
                  }
                }}>
                <Card
                  style={[
                    styles.docCard,
                    isSelected && { borderColor: colors.primary, borderWidth: 2 },
                  ]}>
                  {doc.pages[0]?.imageUri ? (
                    <Image
                      source={{ uri: doc.pages[0].imageUri }}
                      style={styles.docThumb}
                      contentFit="cover"
                    />
                  ) : (
                    <View
                      style={[
                        styles.docThumb,
                        {
                          backgroundColor: colors.surfaceSecondary,
                          alignItems: 'center',
                          justifyContent: 'center',
                        },
                      ]}>
                      <Ionicons
                        name="document-text-outline"
                        size={24}
                        color={colors.textMuted}
                      />
                    </View>
                  )}

                  <View style={{ flex: 1, gap: 4 }}>
                    <Text
                      style={[Typography.bodyMedium, { color: colors.text }]}
                      numberOfLines={1}>
                      {doc.title}
                    </Text>
                    <Text style={[Typography.caption, { color: colors.textSecondary }]}>
                      {doc.doctorName ? `Dr. ${doc.doctorName} • ` : ''}
                      {doc.pages.length} page(s) • {doc.medicines.length} med(s)
                    </Text>
                    <View style={styles.docMetaRow}>
                      <Badge label={doc.category.replace('_', ' ')} tone="neutral" />
                      <Text style={[Typography.small, { color: colors.textMuted }]}>
                        {doc.createdAt.slice(0, 10)}
                      </Text>
                    </View>
                  </View>

                  <Pressable
                    onPress={() => toggleDocumentFavorite(doc.id)}
                    hitSlop={10}>
                    <Ionicons
                      name={doc.isFavorite ? 'heart' : 'heart-outline'}
                      size={22}
                      color={doc.isFavorite ? colors.error : colors.textMuted}
                    />
                  </Pressable>
                </Card>
              </Pressable>
            );
          })
        )}
      </ScrollView>

      {/* New Folder Modal */}
      <Modal visible={folderModalOpen} transparent animationType="fade">
        <View style={styles.modalBackdrop}>
          <Card style={styles.modalCard}>
            <Text style={[Typography.h3, { color: colors.text }]}>
              {strings.library.newFolder}
            </Text>
            <TextInput
              value={newFolderName}
              onChangeText={setNewFolderName}
              placeholder="Folder name (e.g. Cardiology)"
              placeholderTextColor={colors.textMuted}
              style={[
                styles.modalInput,
                {
                  backgroundColor: colors.background,
                  borderColor: colors.border,
                  color: colors.text,
                },
              ]}
            />
            <View style={styles.modalBtns}>
              <Button
                title={strings.common.cancel}
                variant="ghost"
                onPress={() => setFolderModalOpen(false)}
                style={{ flex: 1 }}
              />
              <Button
                title={strings.common.add}
                onPress={handleCreateFolder}
                style={{ flex: 1 }}
              />
            </View>
          </Card>
        </View>
      </Modal>

      {/* Document Details Modal */}
      <Modal visible={detailDoc !== null} animationType="slide">
        {detailDoc && (
          <SafeAreaView
            style={[styles.container, { backgroundColor: colors.background }]}>
            <View style={styles.header}>
              <Pressable onPress={() => setDetailDoc(null)}>
                <Ionicons name="close" size={26} color={colors.text} />
              </Pressable>
              <Text style={[Typography.h3, { color: colors.text, flex: 1, marginLeft: 12 }]} numberOfLines={1}>
                {detailDoc.title}
              </Text>
              <Pressable
                onPress={() => {
                  void toggleDocumentFavorite(detailDoc.id);
                  setDetailDoc({ ...detailDoc, isFavorite: !detailDoc.isFavorite });
                }}>
                <Ionicons
                  name={detailDoc.isFavorite ? 'heart' : 'heart-outline'}
                  size={24}
                  color={detailDoc.isFavorite ? colors.error : colors.textMuted}
                />
              </Pressable>
            </View>

            <ScrollView contentContainerStyle={styles.detailScroll}>
              {/* Rename */}
              {renaming ? (
                <Card style={{ gap: Spacing.sm }}>
                  <TextInput
                    value={renameText}
                    onChangeText={setRenameText}
                    style={[
                      styles.modalInput,
                      {
                        backgroundColor: colors.background,
                        borderColor: colors.border,
                        color: colors.text,
                      },
                    ]}
                  />
                  <View style={styles.modalBtns}>
                    <Button
                      title={strings.common.cancel}
                      variant="ghost"
                      onPress={() => setRenaming(false)}
                      style={{ flex: 1 }}
                    />
                    <Button
                      title={strings.common.save}
                      onPress={handleRenameSave}
                      style={{ flex: 1 }}
                    />
                  </View>
                </Card>
              ) : (
                <Button
                  title={strings.common.rename}
                  variant="outline"
                  onPress={() => setRenaming(true)}
                />
              )}

              {/* Page Previews */}
              <Text style={[Typography.h3, { color: colors.text }]}>
                Pages ({detailDoc.pages.length})
              </Text>
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={{ gap: Spacing.md }}>
                {detailDoc.pages.map((p) => (
                  <Card key={p.id} style={{ padding: Spacing.xs }}>
                    <Image
                      source={{ uri: p.imageUri }}
                      style={styles.detailPageImg}
                      contentFit="contain"
                    />
                    <Text
                      style={[
                        Typography.small,
                        { color: colors.textSecondary, textAlign: 'center', marginTop: 4 },
                      ]}>
                      Page {p.pageNumber} ({p.filterMode})
                    </Text>
                  </Card>
                ))}
              </ScrollView>

              {/* Metadata */}
              <Card style={{ gap: 6 }}>
                <Text style={[Typography.h3, { color: colors.text }]}>
                  Prescription Info
                </Text>
                <Text style={[Typography.caption, { color: colors.textSecondary }]}>
                  Patient: {detailDoc.patientName || 'Not specified'}
                </Text>
                <Text style={[Typography.caption, { color: colors.textSecondary }]}>
                  Doctor: {detailDoc.doctorName || 'Not specified'}
                </Text>
                <Text style={[Typography.caption, { color: colors.textSecondary }]}>
                  Hospital: {detailDoc.hospitalName || 'Not specified'}
                </Text>
                <Text style={[Typography.caption, { color: colors.textSecondary }]}>
                  Date: {detailDoc.prescriptionDate || detailDoc.createdAt.slice(0, 10)}
                </Text>
              </Card>

              {/* Medicines */}
              {detailDoc.medicines.length > 0 && (
                <Card style={{ gap: Spacing.sm }}>
                  <Text style={[Typography.h3, { color: colors.text }]}>
                    Extracted Medicines
                  </Text>
                  {detailDoc.medicines.map((m) => {
                    const matched = matchMedicineByName(m.name);
                    return (
                      <Pressable
                        key={m.id}
                        disabled={!matched}
                        onPress={() => {
                          if (!matched) return;
                          setDetailDoc(null);
                          router.push(`/medicine/${matched.id}`);
                        }}
                        style={[
                          styles.medItemRow,
                          { borderBottomColor: colors.borderLight },
                        ]}>
                        <View style={{ flex: 1 }}>
                          <Text style={[Typography.bodyMedium, { color: colors.text }]}>
                            {m.name || 'Unidentified Medicine'} {m.strength}
                          </Text>
                          <Text style={[Typography.small, { color: colors.textSecondary }]}>
                            {[m.frequency, m.duration].filter(Boolean).join(' • ') ||
                              'Verify manually'}
                          </Text>
                        </View>
                        {matched && (
                          <Badge label="View Info" tone="primary" />
                        )}
                      </Pressable>
                    );
                  })}
                </Card>
              )}

              {/* Export & Actions */}
              <View style={{ gap: Spacing.sm }}>
                <Button
                  title="Share / Export PDF"
                  onPress={() => handleSharePdf(detailDoc)}
                  loading={busy}
                />
                <View style={styles.modalBtns}>
                  <Button
                    title="Export PNG"
                    variant="outline"
                    onPress={() => handleExportPng(detailDoc)}
                    style={{ flex: 1 }}
                    disabled={busy}
                  />
                  <Button
                    title={strings.common.print}
                    variant="outline"
                    onPress={() => handlePrintPdf(detailDoc)}
                    style={{ flex: 1 }}
                    disabled={busy}
                  />
                </View>
                <Button
                  title={strings.common.delete}
                  variant="danger"
                  onPress={() => {
                    Alert.alert('Delete Document', 'Remove this document?', [
                      { text: strings.common.cancel, style: 'cancel' },
                      {
                        text: strings.common.delete,
                        style: 'destructive',
                        onPress: async () => {
                          await deleteDocuments([detailDoc.id]);
                          setDetailDoc(null);
                        },
                      },
                    ]);
                  }}
                />
              </View>
            </ScrollView>
          </SafeAreaView>
        )}
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: Spacing.base,
    paddingVertical: Spacing.sm,
  },
  headerActions: { flexDirection: 'row', gap: Spacing.xs },
  chipBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: Spacing.sm,
    paddingVertical: 6,
    borderRadius: Radii.pill,
    borderWidth: 1,
  },
  searchRow: {
    flexDirection: 'row',
    paddingHorizontal: Spacing.base,
    gap: Spacing.sm,
    marginBottom: Spacing.sm,
  },
  searchBox: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.xs,
    borderWidth: 1,
    borderRadius: Radii.md,
    paddingHorizontal: Spacing.md,
    minHeight: 44,
  },
  searchInput: { flex: 1, fontSize: 14 },
  sortBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    borderWidth: 1,
    borderRadius: Radii.md,
    paddingHorizontal: Spacing.md,
  },
  filterSection: {
    flexShrink: 0,
    paddingBottom: Spacing.xs,
  },
  chipsScroll: {
    paddingHorizontal: Spacing.base,
    gap: Spacing.sm,
    alignItems: 'center',
  },
  filterChip: {
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderRadius: Radii.md,
    borderWidth: 1,
    minHeight: 36,
    justifyContent: 'center',
  },
  folderSection: {
    flexShrink: 0,
    paddingTop: 4,
    paddingBottom: Spacing.sm,
    borderBottomWidth: 1,
  },
  foldersScroll: {
    paddingHorizontal: Spacing.base,
    gap: Spacing.sm,
    alignItems: 'center',
  },
  folderPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderRadius: Radii.md,
    borderWidth: 1,
    minHeight: 34,
  },
  batchBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginHorizontal: Spacing.base,
    marginBottom: Spacing.xs,
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.xs,
    borderRadius: Radii.md,
  },
  listContent: {
    paddingHorizontal: Spacing.base,
    paddingTop: Spacing.sm,
    gap: Spacing.sm,
    paddingBottom: 84,
  },
  docCard: { flexDirection: 'row', alignItems: 'center', gap: Spacing.md, padding: Spacing.md },
  docThumb: { width: 56, height: 68, borderRadius: Radii.sm },
  docMetaRow: { flexDirection: 'row', alignItems: 'center', gap: Spacing.sm, marginTop: 2 },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(15,23,42,0.5)',
    justifyContent: 'center',
    padding: Spacing.xl,
  },
  modalCard: { gap: Spacing.md },
  modalInput: {
    minHeight: 44,
    borderWidth: 1,
    borderRadius: Radii.md,
    paddingHorizontal: Spacing.md,
    fontSize: 14,
  },
  modalBtns: { flexDirection: 'row', gap: Spacing.sm },
  detailScroll: { padding: Spacing.base, gap: Spacing.md, paddingBottom: Spacing.xxxl },
  detailPageImg: { width: 220, height: 280, borderRadius: Radii.sm },
  medItemRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: Spacing.xs,
    borderBottomWidth: 1,
  },
});
