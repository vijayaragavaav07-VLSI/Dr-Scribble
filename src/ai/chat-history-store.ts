import AsyncStorage from '@react-native-async-storage/async-storage';
import * as FileSystem from 'expo-file-system/legacy';

import type { ExtractedMedicine } from '@/types';

const CHAT_IMAGES_DIR = `${FileSystem.documentDirectory ?? ''}careshield_chat_images/`;

export interface StoredChatMessage {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  timestamp: string;
  imageUri?: string;
  isUncertain?: boolean;
  seekDoctorAdvice?: boolean;
  safetyReminder?: string | null;
  failed?: boolean;
  retryQuestion?: string;
  retryImageUri?: string;
}

export interface ChatSession {
  id: string;
  userId: string;
  title: string;
  activeMedicine: ExtractedMedicine | null;
  messages: StoredChatMessage[];
  createdAt: string;
  updatedAt: string;
}

export const WELCOME_CHAT_MESSAGE: StoredChatMessage = {
  id: 'welcome',
  role: 'assistant',
  text: 'Ask a medicine question or capture/upload a medicine label or prescription photo to inspect its details safely.',
  timestamp: new Date().toISOString(),
  safetyReminder:
    'Educational only — never change or stop prescribed medicine without consulting a doctor or pharmacist.',
};

function chatStorageKey(userId?: string): string {
  const scope = userId && userId.trim().length > 0 ? userId.trim() : 'local';
  return `@careshield/ai_chat/${scope}/sessions`;
}

export async function persistChatImageLocally(
  sourceUri: string
): Promise<string> {
  if (!FileSystem.documentDirectory) return sourceUri;
  try {
    const dirInfo = await FileSystem.getInfoAsync(CHAT_IMAGES_DIR);
    if (!dirInfo.exists) {
      await FileSystem.makeDirectoryAsync(CHAT_IMAGES_DIR, {
        intermediates: true,
      });
    }
    const filename = `chat_${Date.now()}_${Math.floor(Math.random() * 1000)}.jpg`;
    const dest = `${CHAT_IMAGES_DIR}${filename}`;
    await FileSystem.copyAsync({ from: sourceUri, to: dest });
    return dest;
  } catch {
    return sourceUri;
  }
}

export function generateChatTitle(
  firstUserText: string,
  hasImage = false
): string {
  const cleaned = firstUserText.replace(/\s+/g, ' ').trim();
  if (!cleaned || cleaned.startsWith('Uploaded a medicine')) {
    return hasImage ? 'Medicine Photo Analysis' : 'Medicine Chat';
  }
  return cleaned.length > 42 ? `${cleaned.slice(0, 42)}…` : cleaned;
}

export function makeChatId(prefix: string): string {
  return `${prefix}-${Date.now()}-${Math.floor(Math.random() * 1000)}`;
}

export function createEmptyChatSession(userId?: string): ChatSession {
  const now = new Date().toISOString();
  return {
    id: `chat-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
    userId: userId?.trim() || 'local',
    title: 'New Medicine Chat',
    activeMedicine: null,
    messages: [{ ...WELCOME_CHAT_MESSAGE, timestamp: now }],
    createdAt: now,
    updatedAt: now,
  };
}

export async function loadChatSessions(userId?: string): Promise<ChatSession[]> {
  try {
    const raw = await AsyncStorage.getItem(chatStorageKey(userId));
    if (!raw) return [];
    const parsed = JSON.parse(raw) as ChatSession[];
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter((s) => s && typeof s.id === 'string' && Array.isArray(s.messages))
      .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  } catch {
    return [];
  }
}

export async function saveChatSessions(
  userId: string | undefined,
  sessions: ChatSession[]
): Promise<void> {
  // Keep up to 40 most recent sessions to prevent unbounded AsyncStorage growth
  const trimmed = [...sessions]
    .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
    .slice(0, 40);
  await AsyncStorage.setItem(chatStorageKey(userId), JSON.stringify(trimmed));
}
