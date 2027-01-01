import AsyncStorage from '@react-native-async-storage/async-storage';
import { Platform } from 'react-native';

import { getSupabaseClient } from '@/backend/supabase-client';
import { getPublicSupabaseConfig } from '@/backend/supabase-config';
import { formatFamilyConnectError } from '@/family-connect/family-connect-errors';
import type { SupportedLanguage } from '@/types';
import { NativeSos } from '../../modules/native-sos';

const LOCK_SCREEN_PREVIEW_KEY = 'mamori_fc_lock_screen_preview';
const VOICE_BUCKET = 'family-voice-audio';

export type FamilyLinkStatus = 'pending' | 'accepted' | 'rejected' | 'unlinked';
export type FamilyMessageType = 'text' | 'voice' | 'emergency_voice' | 'emergency_sos';
export type FamilyDeliveryStatus = 'sent' | 'delivered' | 'acknowledged' | 'failed';

export interface MamoriAccountProfile {
  user_id: string;
  username: string;
  display_name: string;
  phone_number?: string | null;
  created_at?: string;
  updated_at?: string;
}

export interface FamilyConnectLink {
  id: string;
  requester_id: string;
  recipient_id: string;
  status: FamilyLinkStatus;
  created_at: string;
  updated_at: string;
  responded_at?: string | null;
  peerProfile?: MamoriAccountProfile | null;
  direction?: 'incoming' | 'outgoing';
}

export interface FamilyMessage {
  id: string;
  link_id: string;
  sender_id: string;
  recipient_id: string;
  message_type: FamilyMessageType;
  transcript: string;
  language: SupportedLanguage;
  audio_storage_path?: string | null;
  audio_duration_ms?: number | null;
  latitude?: number | null;
  longitude?: number | null;
  location_url?: string | null;
  delivery_status: FamilyDeliveryStatus;
  is_emergency: boolean;
  acknowledged_at?: string | null;
  acknowledged_by?: string | null;
  created_at: string;
  senderProfile?: MamoriAccountProfile | null;
  recipientProfile?: MamoriAccountProfile | null;
}

async function getAuthenticatedUserId(): Promise<{
  userId: string;
  accessToken: string;
  email: string;
}> {
  const supabase = getSupabaseClient();
  if (!supabase) {
    throw new Error('Supabase is not configured. Please sign in to use Family Connect.');
  }
  const { data, error } = await supabase.auth.getSession();
  if (error || !data.session?.user) {
    throw new Error('Please sign in with your MamoriRx AI account first.');
  }
  return {
    userId: data.session.user.id,
    accessToken: data.session.access_token,
    email: data.session.user.email ?? '',
  };
}

function logSafeDbDiagnostic(params: {
  action: string;
  source: 'edge_function' | 'rpc' | 'direct_table';
  operation: string;
  pgCode?: string | null;
}) {
  console.warn('[FamilyConnect]', {
    action: params.action,
    source: params.source,
    operation: params.operation,
    pgCode: params.pgCode ?? 'unknown',
  });
}

async function callFamilyConnectEdge(
  accessToken: string,
  body: Record<string, unknown>
): Promise<{
  ok: boolean;
  notDeployed?: boolean;
  data?: Record<string, unknown>;
  error?: string;
  pgCode?: string | null;
}> {
  const { url, publishableKey, isConfigured } = getPublicSupabaseConfig();
  if (!isConfigured) return { ok: false, notDeployed: true };
  try {
    const res = await fetch(`${url}/functions/v1/family-connect`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        apikey: publishableKey,
        Authorization: `Bearer ${accessToken}`,
      },
      body: JSON.stringify(body),
    });
    if (res.status === 404) {
      return { ok: false, notDeployed: true };
    }
    const json = (await res.json().catch(() => ({}))) as Record<string, unknown>;
    if (!res.ok) {
      const pgCode = typeof json.code === 'string' ? json.code : null;
      logSafeDbDiagnostic({
        action: String(body.action ?? 'unknown'),
        source: 'edge_function',
        operation: typeof json.operation === 'string' ? json.operation : 'edge_invoke',
        pgCode,
      });
      return {
        ok: false,
        error: typeof json.error === 'string' ? json.error : `Request failed (${res.status})`,
        pgCode,
      };
    }
    return { ok: true, data: json };
  } catch {
    return { ok: false, notDeployed: true };
  }
}

export async function getLockScreenPreviewEnabled(): Promise<boolean> {
  const raw = await AsyncStorage.getItem(LOCK_SCREEN_PREVIEW_KEY);
  return raw === 'true';
}

export async function setLockScreenPreviewEnabled(enabled: boolean): Promise<void> {
  await AsyncStorage.setItem(LOCK_SCREEN_PREVIEW_KEY, enabled ? 'true' : 'false');
  await syncNativeBackgroundPoller();
}

export async function syncNativeBackgroundPoller(): Promise<void> {
  if (Platform.OS !== 'android' || !NativeSos?.configureFamilyConnectSync) return;
  try {
    const supabase = getSupabaseClient();
    const { url, publishableKey, isConfigured } = getPublicSupabaseConfig();
    if (!supabase || !isConfigured) return;
    const { data } = await supabase.auth.getSession();
    if (!data.session?.user) {
      await NativeSos.stopFamilyConnectSync?.();
      return;
    }
    const preview = await getLockScreenPreviewEnabled();
    await NativeSos.configureFamilyConnectSync(
      url,
      publishableKey,
      data.session.access_token,
      data.session.user.id,
      preview
    );
  } catch {
    // Ignore native sync setup errors
  }
}

export async function getMyMamoriProfile(): Promise<MamoriAccountProfile | null> {
  const supabase = getSupabaseClient();
  if (!supabase) return null;
  const { data: sessionData } = await supabase.auth.getSession();
  const uid = sessionData.session?.user?.id;
  if (!uid) return null;
  const { data } = await supabase
    .from('mamori_profiles')
    .select('user_id, username, display_name, phone_number, created_at, updated_at')
    .eq('user_id', uid)
    .maybeSingle();
  return (data as MamoriAccountProfile | null) ?? null;
}

export async function registerMamoriProfile(params: {
  username: string;
  displayName: string;
  phoneNumber?: string;
}): Promise<MamoriAccountProfile> {
  const supabase = getSupabaseClient();
  const { accessToken } = await getAuthenticatedUserId();
  const normalizedUsername = params.username.trim().toLowerCase();
  const displayName = params.displayName.trim();
  const phoneNumber = params.phoneNumber?.trim() || null;

  const edge = await callFamilyConnectEdge(accessToken, {
    action: 'register_profile',
    username: normalizedUsername,
    displayName,
    phoneNumber,
  });
  if (edge.ok && edge.data?.profile) {
    return edge.data.profile as MamoriAccountProfile;
  }
  const edgePermissionDenied =
    edge.pgCode === '42501' ||
    Boolean(edge.error?.toLowerCase().includes('permission denied'));
  if (!edge.notDeployed && !edgePermissionDenied && edge.error) {
    throw new Error(edge.error);
  }

  const { data, error } = await supabase!.rpc('register_mamori_profile', {
    p_username: normalizedUsername,
    p_display_name: displayName,
    p_phone_number: phoneNumber,
  });
  if (error) {
    logSafeDbDiagnostic({
      action: 'register_profile',
      source: 'rpc',
      operation: 'rpc.register_mamori_profile',
      pgCode: error.code ?? null,
    });
    const msg = error.message || '';
    if (msg.toLowerCase().includes('duplicate key') || msg.includes('23505')) {
      throw new Error('This username is already taken. Please choose another.');
    }
    throw new Error(
      formatFamilyConnectError(
        msg,
        error.code ?? null,
        'Unable to save your Family Connect profile. Please try again.'
      )
    );
  }
  return data as MamoriAccountProfile;
}

export async function sendFamilyLinkRequest(params: {
  username: string;
  email: string;
}): Promise<{ link: FamilyConnectLink; target: MamoriAccountProfile }> {
  const supabase = getSupabaseClient();
  const { accessToken } = await getAuthenticatedUserId();
  const username = params.username.trim().toLowerCase();
  const email = params.email.trim().toLowerCase();

  if (!username || !email || !email.includes('@')) {
    throw new Error('Please enter both a valid username and registered email address.');
  }

  const edge = await callFamilyConnectEdge(accessToken, {
    action: 'lookup_and_request',
    username,
    email,
  });
  if (edge.ok && edge.data?.link && edge.data?.target) {
    return {
      link: edge.data.link as FamilyConnectLink,
      target: edge.data.target as MamoriAccountProfile,
    };
  }
  if (!edge.notDeployed && edge.error) {
    throw new Error(
      formatFamilyConnectError(
        edge.error,
        edge.pgCode ?? null,
        'Unable to send link request. Please try again.'
      )
    );
  }

  const { data, error } = await supabase!.rpc('request_family_link', {
    p_username: username,
    p_email: email,
  });
  if (error) {
    logSafeDbDiagnostic({
      action: 'lookup_and_request',
      source: 'rpc',
      operation: 'rpc.request_family_link',
      pgCode: error.code ?? null,
    });
    throw new Error(
      formatFamilyConnectError(
        error.message,
        error.code ?? null,
        'Unable to send link request. Please try again.'
      )
    );
  }
  return data as { link: FamilyConnectLink; target: MamoriAccountProfile };
}

export async function respondToFamilyLink(
  linkId: string,
  status: 'accepted' | 'rejected' | 'unlinked'
): Promise<FamilyConnectLink> {
  const supabase = getSupabaseClient();
  const { accessToken } = await getAuthenticatedUserId();

  const edge = await callFamilyConnectEdge(accessToken, {
    action: 'respond_link',
    linkId,
    status,
  });
  if (edge.ok && edge.data?.link) {
    return edge.data.link as FamilyConnectLink;
  }
  if (!edge.notDeployed && edge.error) {
    throw new Error(
      formatFamilyConnectError(
        edge.error,
        edge.pgCode ?? null,
        'Unable to update family link status. Please try again.'
      )
    );
  }

  const { data, error } = await supabase!
    .from('family_connect_links')
    .update({
      status,
      responded_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    })
    .eq('id', linkId)
    .select('*')
    .single();
  if (error) {
    logSafeDbDiagnostic({
      action: 'respond_link',
      source: 'direct_table',
      operation: 'family_connect_links.update',
      pgCode: error.code ?? null,
    });
    throw new Error(
      formatFamilyConnectError(
        error.message,
        error.code ?? null,
        'Unable to update family link status. Please try again.'
      )
    );
  }
  return data as FamilyConnectLink;
}

export async function listFamilyLinks(): Promise<FamilyConnectLink[]> {
  const supabase = getSupabaseClient();
  if (!supabase) return [];
  const { data: sessionData } = await supabase.auth.getSession();
  const uid = sessionData.session?.user?.id;
  if (!uid) return [];

  const { data: links, error } = await supabase
    .from('family_connect_links')
    .select('*')
    .or(`requester_id.eq.${uid},recipient_id.eq.${uid}`)
    .order('updated_at', { ascending: false });

  if (error || !links) return [];

  const peerIds = Array.from(
    new Set(
      links.map((l) => (l.requester_id === uid ? l.recipient_id : l.requester_id))
    )
  );
  const profilesById = new Map<string, MamoriAccountProfile>();
  if (peerIds.length > 0) {
    const { data: profiles } = await supabase
      .from('mamori_profiles')
      .select('user_id, username, display_name, phone_number, created_at, updated_at')
      .in('user_id', peerIds);
    for (const p of (profiles ?? []) as MamoriAccountProfile[]) {
      profilesById.set(p.user_id, p);
    }
  }

  return (links as FamilyConnectLink[]).map((l) => {
    const peerId = l.requester_id === uid ? l.recipient_id : l.requester_id;
    return {
      ...l,
      direction: l.requester_id === uid ? 'outgoing' : 'incoming',
      peerProfile: profilesById.get(peerId) ?? null,
    };
  });
}

async function uploadPrivateAudio(
  userId: string,
  localUri: string
): Promise<string | null> {
  const supabase = getSupabaseClient();
  if (!supabase || !localUri) return null;
  try {
    const res = await fetch(localUri);
    const arrayBuffer = await res.arrayBuffer();
    const path = `${userId}/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.m4a`;
    const { error } = await supabase.storage
      .from(VOICE_BUCKET)
      .upload(path, arrayBuffer, {
        contentType: 'audio/mp4',
        upsert: false,
      });
    if (error) return null;
    return path;
  } catch {
    return null;
  }
}

export async function sendFamilyMessage(params: {
  linkId: string;
  recipientId: string;
  messageType: FamilyMessageType;
  transcript: string;
  language: SupportedLanguage;
  audioUri?: string;
  audioDurationMs?: number;
  latitude?: number;
  longitude?: number;
  isEmergency?: boolean;
}): Promise<FamilyMessage> {
  const supabase = getSupabaseClient();
  const { userId, accessToken } = await getAuthenticatedUserId();

  let audioStoragePath: string | null = null;
  if (params.audioUri) {
    audioStoragePath = await uploadPrivateAudio(userId, params.audioUri);
  }

  const locationUrl =
    typeof params.latitude === 'number' && typeof params.longitude === 'number'
      ? `https://www.google.com/maps?q=${params.latitude.toFixed(6)},${params.longitude.toFixed(6)}`
      : null;

  const isEmergency =
    Boolean(params.isEmergency) ||
    params.messageType === 'emergency_voice' ||
    params.messageType === 'emergency_sos';

  const edge = await callFamilyConnectEdge(accessToken, {
    action: 'send_message',
    linkId: params.linkId,
    recipientId: params.recipientId,
    messageType: params.messageType,
    transcript: params.transcript,
    language: params.language,
    audioStoragePath,
    audioDurationMs: params.audioDurationMs ?? null,
    latitude: params.latitude ?? null,
    longitude: params.longitude ?? null,
    locationUrl,
    isEmergency,
  });

  if (edge.ok && edge.data?.message) {
    return edge.data.message as FamilyMessage;
  }
  if (!edge.notDeployed && edge.error) {
    throw new Error(edge.error);
  }

  const { data, error } = await supabase!
    .from('family_messages')
    .insert({
      link_id: params.linkId,
      sender_id: userId,
      recipient_id: params.recipientId,
      message_type: params.messageType,
      transcript: params.transcript,
      language: params.language,
      audio_storage_path: audioStoragePath,
      audio_duration_ms: params.audioDurationMs ?? null,
      latitude: params.latitude ?? null,
      longitude: params.longitude ?? null,
      location_url: locationUrl,
      delivery_status: 'sent',
      is_emergency: isEmergency,
    })
    .select('*')
    .single();
  if (error) {
    throw new Error(error.message);
  }
  return data as FamilyMessage;
}

export async function dispatchEmergencyToFamilyConnect(params: {
  transcript: string;
  language: SupportedLanguage;
  messageType?: 'emergency_voice' | 'emergency_sos';
  audioUri?: string;
  audioDurationMs?: number;
  latitude?: number;
  longitude?: number;
}): Promise<{ sentCount: number; failedCount: number }> {
  try {
    const links = await listFamilyLinks();
    const accepted = links.filter((l) => l.status === 'accepted');
    if (accepted.length === 0) {
      return { sentCount: 0, failedCount: 0 };
    }
    const { userId } = await getAuthenticatedUserId();
    let sentCount = 0;
    let failedCount = 0;
    for (const link of accepted) {
      const recipientId =
        link.requester_id === userId ? link.recipient_id : link.requester_id;
      try {
        await sendFamilyMessage({
          linkId: link.id,
          recipientId,
          messageType: params.messageType ?? 'emergency_sos',
          transcript: params.transcript,
          language: params.language,
          audioUri: params.audioUri,
          audioDurationMs: params.audioDurationMs,
          latitude: params.latitude,
          longitude: params.longitude,
          isEmergency: true,
        });
        sentCount += 1;
      } catch {
        failedCount += 1;
      }
    }
    return { sentCount, failedCount };
  } catch {
    return { sentCount: 0, failedCount: 0 };
  }
}

export async function listFamilyMessages(limit = 40): Promise<FamilyMessage[]> {
  const supabase = getSupabaseClient();
  if (!supabase) return [];
  const { data: sessionData } = await supabase.auth.getSession();
  const uid = sessionData.session?.user?.id;
  if (!uid) return [];

  const { data: msgs, error } = await supabase
    .from('family_messages')
    .select('*')
    .or(`sender_id.eq.${uid},recipient_id.eq.${uid}`)
    .order('created_at', { ascending: false })
    .limit(limit);

  if (error || !msgs) return [];

  const userIds = Array.from(
    new Set(msgs.flatMap((m) => [m.sender_id, m.recipient_id]))
  );
  const profilesById = new Map<string, MamoriAccountProfile>();
  if (userIds.length > 0) {
    const { data: profiles } = await supabase
      .from('mamori_profiles')
      .select('user_id, username, display_name, phone_number')
      .in('user_id', userIds);
    for (const p of (profiles ?? []) as MamoriAccountProfile[]) {
      profilesById.set(p.user_id, p);
    }
  }

  return (msgs as FamilyMessage[]).map((m) => ({
    ...m,
    senderProfile: profilesById.get(m.sender_id) ?? null,
    recipientProfile: profilesById.get(m.recipient_id) ?? null,
  }));
}

export async function getFamilyMessageById(
  messageId: string
): Promise<FamilyMessage | null> {
  const supabase = getSupabaseClient();
  if (!supabase) return null;
  const { data: msg, error } = await supabase
    .from('family_messages')
    .select('*')
    .eq('id', messageId)
    .maybeSingle();
  if (error || !msg) return null;

  const { data: profiles } = await supabase
    .from('mamori_profiles')
    .select('user_id, username, display_name, phone_number')
    .in('user_id', [msg.sender_id, msg.recipient_id]);
  const map = new Map<string, MamoriAccountProfile>();
  for (const p of (profiles ?? []) as MamoriAccountProfile[]) {
    map.set(p.user_id, p);
  }
  return {
    ...(msg as FamilyMessage),
    senderProfile: map.get(msg.sender_id) ?? null,
    recipientProfile: map.get(msg.recipient_id) ?? null,
  };
}

export async function acknowledgeFamilyMessage(
  messageId: string,
  status: 'delivered' | 'acknowledged' = 'acknowledged'
): Promise<FamilyMessage | null> {
  const supabase = getSupabaseClient();
  if (!supabase) return null;
  const { userId, accessToken } = await getAuthenticatedUserId();

  const edge = await callFamilyConnectEdge(accessToken, {
    action: 'acknowledge_message',
    messageId,
    status,
  });
  if (edge.ok && edge.data?.message) {
    return edge.data.message as FamilyMessage;
  }

  const updateData: Record<string, unknown> = { delivery_status: status };
  if (status === 'acknowledged') {
    updateData.acknowledged_at = new Date().toISOString();
    updateData.acknowledged_by = userId;
  }
  const { data } = await supabase
    .from('family_messages')
    .update(updateData)
    .eq('id', messageId)
    .select('*')
    .single();
  return (data as FamilyMessage | null) ?? null;
}

export async function getSignedAudioUrl(messageId: string, storagePath?: string | null): Promise<string | null> {
  const supabase = getSupabaseClient();
  if (!supabase) return null;
  try {
    const { accessToken } = await getAuthenticatedUserId();
    const edge = await callFamilyConnectEdge(accessToken, {
      action: 'get_audio_signed_url',
      messageId,
    });
    if (edge.ok && typeof edge.data?.signedUrl === 'string') {
      return edge.data.signedUrl;
    }
  } catch {
    // fallback below
  }
  if (!storagePath) return null;
  const { data } = await supabase.storage
    .from(VOICE_BUCKET)
    .createSignedUrl(storagePath, 120);
  return data?.signedUrl ?? null;
}
