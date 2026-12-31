import { useEffect } from 'react';
import { Platform } from 'react-native';

import { getSupabaseClient } from '@/backend/supabase-client';
import {
  acknowledgeFamilyMessage,
  getLockScreenPreviewEnabled,
  syncNativeBackgroundPoller,
  type FamilyMessage,
} from '@/family-connect/family-connect-service';
import { useAppState } from '@/hooks/use-app-state';
import { NativeSos } from '../../modules/native-sos';

/**
 * Listens for incoming Family Connect link requests and messages via Supabase Realtime
 * while active/backgrounded, fires local high-priority Android notifications, and keeps
 * the native JobScheduler background poller synced.
 */
export function FamilyConnectRealtimeBridge() {
  const { user } = useAppState();

  useEffect(() => {
    if (!user || user.isGuest) return;
    const supabase = getSupabaseClient();
    if (!supabase) return;

    void syncNativeBackgroundPoller();

    const channel = supabase
      .channel(`mamori-family-connect-${user.id}`)
      .on(
        'postgres_changes',
        {
          event: 'INSERT',
          schema: 'public',
          table: 'family_messages',
          filter: `recipient_id=eq.${user.id}`,
        },
        async (payload) => {
          const msg = payload.new as FamilyMessage;
          if (!msg?.id) return;
          try {
            const { data: sender } = await supabase
              .from('mamori_profiles')
              .select('display_name')
              .eq('user_id', msg.sender_id)
              .maybeSingle();
            const senderName =
              (sender?.display_name as string | undefined) || 'Family Member';
            const showPreview = await getLockScreenPreviewEnabled();
            if (Platform.OS === 'android' && NativeSos?.showFamilyConnectNotification) {
              await NativeSos.showFamilyConnectNotification(
                msg.id,
                senderName,
                msg.message_type,
                Boolean(msg.is_emergency),
                msg.created_at,
                msg.transcript || '',
                showPreview
              );
            }
            if (msg.delivery_status === 'sent') {
              await acknowledgeFamilyMessage(msg.id, 'delivered');
            }
          } catch {
            // Best-effort notification
          }
        }
      )
      .on(
        'postgres_changes',
        {
          event: 'INSERT',
          schema: 'public',
          table: 'family_connect_links',
          filter: `recipient_id=eq.${user.id}`,
        },
        async (payload) => {
          const link = payload.new as { id?: string; requester_id?: string };
          if (!link?.id || !link.requester_id) return;
          try {
            const { data: sender } = await supabase
              .from('mamori_profiles')
              .select('display_name')
              .eq('user_id', link.requester_id)
              .maybeSingle();
            const senderName =
              (sender?.display_name as string | undefined) || 'Family Member';
            const showPreview = await getLockScreenPreviewEnabled();
            if (Platform.OS === 'android' && NativeSos?.showFamilyLinkNotification) {
              await NativeSos.showFamilyLinkNotification(
                link.id,
                senderName,
                showPreview
              );
            }
          } catch {
            // Best-effort notification
          }
        }
      )
      .subscribe();

    return () => {
      void supabase.removeChannel(channel);
    };
  }, [user]);

  return null;
}
