import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.49.1';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

function jsonResponse(body: Record<string, unknown>, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, 'Content-Type': 'application/json' },
  });
}

async function sha256Hex(value: string): Promise<string> {
  const bytes = new TextEncoder().encode(value.trim().toLowerCase());
  const hash = await crypto.subtle.digest('SHA-256', bytes);
  return Array.from(new Uint8Array(hash))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

async function sendExpoPushIfAvailable(
  tokens: { token: string; lock_screen_preview: boolean }[],
  title: string,
  body: string,
  data: Record<string, unknown>,
  isEmergency: boolean
) {
  const expoTokens = tokens.filter((t) => t.token.startsWith('ExponentPushToken['));
  if (expoTokens.length === 0) return;
  try {
    const messages = expoTokens.map((t) => ({
      to: t.token,
      sound: 'default',
      priority: isEmergency ? 'high' : 'default',
      title,
      body: t.lock_screen_preview ? body : isEmergency ? 'Emergency alert received. Open MamoriRx AI.' : 'New Family Connect message. Open MamoriRx AI.',
      data,
      channelId: isEmergency ? 'mamori_family_connect_emergency' : 'mamori_family_connect_normal',
    }));
    await fetch('https://exp.host/--/api/v2/push/send', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(messages),
    });
  } catch {
    // Best-effort push dispatch
  }
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }
  if (req.method !== 'POST') {
    return jsonResponse({ error: 'Method not allowed' }, 405);
  }

  const supabaseUrl = Deno.env.get('SUPABASE_URL') ?? '';
  const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '';
  if (!supabaseUrl || !serviceRoleKey) {
    return jsonResponse({ error: 'Server configuration error' }, 500);
  }

  const authHeader = req.headers.get('Authorization') ?? '';
  const token = authHeader.replace(/^Bearer\s+/i, '').trim();
  if (!token) {
    return jsonResponse({ error: 'Missing Authorization token' }, 401);
  }

  const admin = createClient(supabaseUrl, serviceRoleKey);
  const { data: authData, error: authErr } = await admin.auth.getUser(token);
  if (authErr || !authData.user) {
    return jsonResponse({ error: 'Invalid or expired session' }, 401);
  }
  const user = authData.user;

  let payload: Record<string, unknown>;
  try {
    payload = await req.json();
  } catch {
    return jsonResponse({ error: 'Invalid JSON body' }, 400);
  }

  const action = String(payload.action ?? '');

  if (action === 'register_profile') {
    const username = String(payload.username ?? '').trim().toLowerCase();
    const displayName = String(payload.displayName ?? '').trim();
    const phoneNumber = typeof payload.phoneNumber === 'string' ? payload.phoneNumber.trim() : null;
    if (!/^[a-z0-9_.-]{3,32}$/.test(username)) {
      return jsonResponse({ error: 'Username must be 3-32 characters (a-z, 0-9, _, ., -).' }, 400);
    }
    if (!displayName) {
      return jsonResponse({ error: 'Display name is required.' }, 400);
    }
    const emailHash = await sha256Hex(user.email ?? '');
    const { data, error } = await admin
      .from('mamori_profiles')
      .upsert(
        {
          user_id: user.id,
          username,
          display_name: displayName,
          email_hash: emailHash,
          phone_number: phoneNumber || null,
          updated_at: new Date().toISOString(),
        },
        { onConflict: 'user_id' }
      )
      .select('user_id, username, display_name, phone_number, created_at, updated_at')
      .single();
    if (error) {
      console.error('[family-connect]', {
        action: 'register_profile',
        source: 'edge_table',
        operation: 'mamori_profiles.upsert',
        pgCode: error.code ?? null,
      });
      if (error.code === '23505') {
        return jsonResponse(
          {
            error: 'This username is already taken. Please choose another.',
            code: error.code,
            source: 'edge_table',
            operation: 'mamori_profiles.upsert',
          },
          409
        );
      }
      return jsonResponse(
        {
          error: error.message,
          code: error.code ?? null,
          source: 'edge_table',
          operation: 'mamori_profiles.upsert',
        },
        400
      );
    }
    return jsonResponse({ profile: data });
  }

  if (action === 'lookup_and_request') {
    const username = String(payload.username ?? '').trim().toLowerCase();
    const email = String(payload.email ?? '').trim().toLowerCase();
    if (!username || !email) {
      return jsonResponse({ error: 'Username and registered email are required.' }, 400);
    }
    const emailHash = await sha256Hex(email);
    const { data: target, error: lookupErr } = await admin
      .from('mamori_profiles')
      .select('user_id, username, display_name')
      .eq('username', username)
      .eq('email_hash', emailHash)
      .maybeSingle();

    if (lookupErr) {
      return jsonResponse({ error: 'Account lookup failed.' }, 500);
    }
    if (!target) {
      return jsonResponse({ error: 'No registered MamoriRx AI account matched that username and email.' }, 404);
    }
    if (target.user_id === user.id) {
      return jsonResponse({ error: 'You cannot link your own account.' }, 400);
    }

    const pairKey = [user.id, target.user_id].sort().join(':');
    const { data: existing } = await admin
      .from('family_connect_links')
      .select('id, status')
      .eq('pair_key', pairKey)
      .in('status', ['pending', 'accepted'])
      .maybeSingle();

    if (existing) {
      return jsonResponse({
        error:
          existing.status === 'accepted'
            ? 'This account is already linked with you.'
            : 'A link request is already pending between these accounts.',
      }, 409);
    }

    const { data: link, error: insertErr } = await admin
      .from('family_connect_links')
      .insert({
        requester_id: user.id,
        recipient_id: target.user_id,
        status: 'pending',
      })
      .select('*')
      .single();

    if (insertErr) {
      return jsonResponse({ error: insertErr.message }, 400);
    }

    const { data: senderProfile } = await admin
      .from('mamori_profiles')
      .select('display_name, username')
      .eq('user_id', user.id)
      .maybeSingle();

    const { data: tokens } = await admin
      .from('device_push_tokens')
      .select('token, lock_screen_preview')
      .eq('user_id', target.user_id);

    if (tokens && tokens.length > 0) {
      await sendExpoPushIfAvailable(
        tokens,
        'Family Connect Request',
        `${senderProfile?.display_name ?? 'A family member'} wants to link with your MamoriRx AI account.`,
        { type: 'family_link_request', linkId: link.id },
        false
      );
    }

    return jsonResponse({ link, target });
  }

  if (action === 'respond_link') {
    const linkId = String(payload.linkId ?? '');
    const nextStatus = String(payload.status ?? '');
    if (!linkId || !['accepted', 'rejected', 'unlinked'].includes(nextStatus)) {
      return jsonResponse({ error: 'Invalid link response.' }, 400);
    }
    const { data: link, error: fetchErr } = await admin
      .from('family_connect_links')
      .select('*')
      .eq('id', linkId)
      .maybeSingle();
    if (fetchErr || !link) {
      return jsonResponse({ error: 'Link not found.' }, 404);
    }
    const isRecipient = link.recipient_id === user.id;
    const isRequester = link.requester_id === user.id;
    if (!isRecipient && !isRequester) {
      return jsonResponse({ error: 'Not authorized.' }, 403);
    }
    if ((nextStatus === 'accepted' || nextStatus === 'rejected') && !isRecipient) {
      return jsonResponse({ error: 'Only the recipient can accept or reject a request.' }, 403);
    }

    const { data: updated, error: updErr } = await admin
      .from('family_connect_links')
      .update({
        status: nextStatus,
        responded_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      })
      .eq('id', linkId)
      .select('*')
      .single();

    if (updErr) {
      return jsonResponse({ error: updErr.message }, 400);
    }
    return jsonResponse({ link: updated });
  }

  if (action === 'send_message') {
    const linkId = String(payload.linkId ?? '');
    const recipientId = String(payload.recipientId ?? '');
    const messageType = String(payload.messageType ?? 'text');
    const transcript = String(payload.transcript ?? '');
    const language = ['en', 'ta', 'te'].includes(String(payload.language))
      ? String(payload.language)
      : 'en';
    const rawAudioPath =
      typeof payload.audioStoragePath === 'string' ? payload.audioStoragePath.trim() : '';
    if (rawAudioPath && !rawAudioPath.startsWith(`${user.id}/`)) {
      return jsonResponse({ error: 'Invalid audio storage path.' }, 403);
    }
    const audioStoragePath = rawAudioPath || null;
    const audioDurationMs =
      typeof payload.audioDurationMs === 'number' ? payload.audioDurationMs : null;
    const latitude = typeof payload.latitude === 'number' ? payload.latitude : null;
    const longitude = typeof payload.longitude === 'number' ? payload.longitude : null;
    const locationUrl =
      typeof payload.locationUrl === 'string' ? payload.locationUrl : null;
    const isEmergency =
      Boolean(payload.isEmergency) ||
      messageType === 'emergency_voice' ||
      messageType === 'emergency_sos';

    if (!linkId || !recipientId) {
      return jsonResponse({ error: 'Missing link or recipient.' }, 400);
    }

    const { data: link } = await admin
      .from('family_connect_links')
      .select('*')
      .eq('id', linkId)
      .eq('status', 'accepted')
      .maybeSingle();

    const validParticipants =
      link &&
      ((link.requester_id === user.id && link.recipient_id === recipientId) ||
        (link.recipient_id === user.id && link.requester_id === recipientId));

    if (!validParticipants) {
      return jsonResponse({ error: 'Only accepted linked accounts can exchange messages.' }, 403);
    }

    const { data: msg, error: insertErr } = await admin
      .from('family_messages')
      .insert({
        link_id: linkId,
        sender_id: user.id,
        recipient_id: recipientId,
        message_type: messageType,
        transcript,
        language,
        audio_storage_path: audioStoragePath,
        audio_duration_ms: audioDurationMs,
        latitude,
        longitude,
        location_url: locationUrl,
        delivery_status: 'sent',
        is_emergency: isEmergency,
      })
      .select('*')
      .single();

    if (insertErr) {
      return jsonResponse({ error: insertErr.message }, 400);
    }

    const { data: senderProfile } = await admin
      .from('mamori_profiles')
      .select('display_name')
      .eq('user_id', user.id)
      .maybeSingle();

    const { data: tokens } = await admin
      .from('device_push_tokens')
      .select('token, lock_screen_preview')
      .eq('user_id', recipientId);

    if (tokens && tokens.length > 0) {
      await sendExpoPushIfAvailable(
        tokens,
        isEmergency
          ? `EMERGENCY: ${senderProfile?.display_name ?? 'Family Member'}`
          : `${senderProfile?.display_name ?? 'Family Member'}`,
        transcript || 'Sent a voice message',
        { type: 'family_message', messageId: msg.id, isEmergency },
        isEmergency
      );
    }

    return jsonResponse({ message: msg });
  }

  if (action === 'acknowledge_message') {
    const messageId = String(payload.messageId ?? '');
    const status = payload.status === 'delivered' ? 'delivered' : 'acknowledged';
    const { data: msg } = await admin
      .from('family_messages')
      .select('id, recipient_id')
      .eq('id', messageId)
      .maybeSingle();
    if (!msg || msg.recipient_id !== user.id) {
      return jsonResponse({ error: 'Not authorized to update this message.' }, 403);
    }
    const updateData: Record<string, unknown> = { delivery_status: status };
    if (status === 'acknowledged') {
      updateData.acknowledged_at = new Date().toISOString();
      updateData.acknowledged_by = user.id;
    }
    const { data: updated, error: updErr } = await admin
      .from('family_messages')
      .update(updateData)
      .eq('id', messageId)
      .select('*')
      .single();
    if (updErr) {
      return jsonResponse({ error: updErr.message }, 400);
    }
    return jsonResponse({ message: updated });
  }

  if (action === 'get_audio_signed_url') {
    const messageId = String(payload.messageId ?? '');
    const { data: msg } = await admin
      .from('family_messages')
      .select('sender_id, recipient_id, audio_storage_path')
      .eq('id', messageId)
      .maybeSingle();
    if (!msg || (msg.sender_id !== user.id && msg.recipient_id !== user.id)) {
      return jsonResponse({ error: 'Not authorized to access this recording.' }, 403);
    }
    if (!msg.audio_storage_path) {
      return jsonResponse({ error: 'No audio recording attached.' }, 404);
    }
    const { data: signed, error: signErr } = await admin.storage
      .from('family-voice-audio')
      .createSignedUrl(msg.audio_storage_path, 120);
    if (signErr || !signed?.signedUrl) {
      return jsonResponse({ error: 'Unable to generate signed audio URL.' }, 500);
    }
    return jsonResponse({ signedUrl: signed.signedUrl, expiresInSeconds: 120 });
  }

  return jsonResponse({ error: 'Unsupported action' }, 400);
});
