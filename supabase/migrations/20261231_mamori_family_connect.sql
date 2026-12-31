-- Mamori Family Connect & Mamori Voice schema, RLS, RPCs, and Private Storage
-- Minimal, idempotent migration. Does not alter or delete existing tables.

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- 1. User profiles for Family Connect (never exposes raw email addresses)
CREATE TABLE IF NOT EXISTS public.mamori_profiles (
  user_id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  username text NOT NULL UNIQUE,
  display_name text NOT NULL,
  email_hash text NOT NULL,
  phone_number text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT mamori_profiles_username_format CHECK (username ~ '^[a-z0-9_.-]{3,32}$')
);

CREATE INDEX IF NOT EXISTS idx_mamori_profiles_username_email_hash
  ON public.mamori_profiles (username, email_hash);

ALTER TABLE public.mamori_profiles ENABLE ROW LEVEL SECURITY;

-- 2. Two-way Family Connect links
CREATE TABLE IF NOT EXISTS public.family_connect_links (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  requester_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  recipient_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  status text NOT NULL DEFAULT 'pending'
    CHECK (status IN ('pending', 'accepted', 'rejected', 'unlinked')),
  pair_key text GENERATED ALWAYS AS (
    LEAST(requester_id::text, recipient_id::text) || ':' ||
    GREATEST(requester_id::text, recipient_id::text)
  ) STORED,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  responded_at timestamptz,
  CONSTRAINT family_connect_no_self_link CHECK (requester_id <> recipient_id)
);

-- Prevent duplicate pending or accepted links between the same two accounts
CREATE UNIQUE INDEX IF NOT EXISTS idx_family_connect_active_pair
  ON public.family_connect_links (pair_key)
  WHERE status IN ('pending', 'accepted');

CREATE INDEX IF NOT EXISTS idx_family_connect_requester
  ON public.family_connect_links (requester_id, status);

CREATE INDEX IF NOT EXISTS idx_family_connect_recipient
  ON public.family_connect_links (recipient_id, status);

ALTER TABLE public.family_connect_links ENABLE ROW LEVEL SECURITY;

-- RLS for mamori_profiles (defined after family_connect_links exists)
DROP POLICY IF EXISTS "mamori_profiles_select_own_or_linked" ON public.mamori_profiles;
CREATE POLICY "mamori_profiles_select_own_or_linked"
  ON public.mamori_profiles
  FOR SELECT
  TO authenticated
  USING (
    auth.uid() = user_id
    OR EXISTS (
      SELECT 1 FROM public.family_connect_links l
      WHERE l.status IN ('pending', 'accepted')
        AND (
          (l.requester_id = auth.uid() AND l.recipient_id = mamori_profiles.user_id)
          OR (l.recipient_id = auth.uid() AND l.requester_id = mamori_profiles.user_id)
        )
    )
  );

DROP POLICY IF EXISTS "mamori_profiles_insert_own" ON public.mamori_profiles;
CREATE POLICY "mamori_profiles_insert_own"
  ON public.mamori_profiles
  FOR INSERT
  TO authenticated
  WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "mamori_profiles_update_own" ON public.mamori_profiles;
CREATE POLICY "mamori_profiles_update_own"
  ON public.mamori_profiles
  FOR UPDATE
  TO authenticated
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

-- RLS for family_connect_links
DROP POLICY IF EXISTS "family_links_select_own" ON public.family_connect_links;
CREATE POLICY "family_links_select_own"
  ON public.family_connect_links
  FOR SELECT
  TO authenticated
  USING (auth.uid() = requester_id OR auth.uid() = recipient_id);

DROP POLICY IF EXISTS "family_links_insert_requester" ON public.family_connect_links;
CREATE POLICY "family_links_insert_requester"
  ON public.family_connect_links
  FOR INSERT
  TO authenticated
  WITH CHECK (
    auth.uid() = requester_id
    AND requester_id <> recipient_id
    AND status = 'pending'
  );

DROP POLICY IF EXISTS "family_links_update_participants" ON public.family_connect_links;
CREATE POLICY "family_links_update_participants"
  ON public.family_connect_links
  FOR UPDATE
  TO authenticated
  USING (auth.uid() = requester_id OR auth.uid() = recipient_id)
  WITH CHECK (
    (auth.uid() = recipient_id AND status IN ('accepted', 'rejected', 'unlinked'))
    OR (auth.uid() = requester_id AND status = 'unlinked')
  );

-- 3. Two-way Family Messages & Emergency Voice Alerts
CREATE TABLE IF NOT EXISTS public.family_messages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  link_id uuid NOT NULL REFERENCES public.family_connect_links(id) ON DELETE CASCADE,
  sender_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  recipient_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  message_type text NOT NULL
    CHECK (message_type IN ('text', 'voice', 'emergency_voice', 'emergency_sos')),
  transcript text NOT NULL DEFAULT '',
  language text NOT NULL DEFAULT 'en' CHECK (language IN ('en', 'ta', 'te')),
  audio_storage_path text,
  audio_duration_ms integer,
  latitude double precision,
  longitude double precision,
  location_url text,
  delivery_status text NOT NULL DEFAULT 'sent'
    CHECK (delivery_status IN ('sent', 'delivered', 'acknowledged', 'failed')),
  is_emergency boolean NOT NULL DEFAULT false,
  acknowledged_at timestamptz,
  acknowledged_by uuid REFERENCES auth.users(id),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_family_messages_recipient_created
  ON public.family_messages (recipient_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_family_messages_sender_created
  ON public.family_messages (sender_id, created_at DESC);

ALTER TABLE public.family_messages ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "family_messages_select_participants" ON public.family_messages;
CREATE POLICY "family_messages_select_participants"
  ON public.family_messages
  FOR SELECT
  TO authenticated
  USING (auth.uid() = sender_id OR auth.uid() = recipient_id);

DROP POLICY IF EXISTS "family_messages_insert_accepted_sender" ON public.family_messages;
CREATE POLICY "family_messages_insert_accepted_sender"
  ON public.family_messages
  FOR INSERT
  TO authenticated
  WITH CHECK (
    auth.uid() = sender_id
    AND sender_id <> recipient_id
    AND EXISTS (
      SELECT 1 FROM public.family_connect_links l
      WHERE l.id = family_messages.link_id
        AND l.status = 'accepted'
        AND (
          (l.requester_id = sender_id AND l.recipient_id = recipient_id)
          OR (l.recipient_id = sender_id AND l.requester_id = recipient_id)
        )
    )
  );

DROP POLICY IF EXISTS "family_messages_update_recipient_ack" ON public.family_messages;
CREATE POLICY "family_messages_update_recipient_ack"
  ON public.family_messages
  FOR UPDATE
  TO authenticated
  USING (auth.uid() = recipient_id)
  WITH CHECK (
    auth.uid() = recipient_id
    AND delivery_status IN ('delivered', 'acknowledged')
  );

-- 4. Device Push Notification Tokens & Privacy Preferences
CREATE TABLE IF NOT EXISTS public.device_push_tokens (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  platform text NOT NULL DEFAULT 'android',
  token text NOT NULL,
  lock_screen_preview boolean NOT NULL DEFAULT false,
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (user_id, token)
);

ALTER TABLE public.device_push_tokens ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "device_push_tokens_own" ON public.device_push_tokens;
CREATE POLICY "device_push_tokens_own"
  ON public.device_push_tokens
  FOR ALL
  TO authenticated
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

-- 5. Secure Private Storage Bucket for Voice Recordings
INSERT INTO storage.buckets (id, name, public)
VALUES ('family-voice-audio', 'family-voice-audio', false)
ON CONFLICT (id) DO NOTHING;

DROP POLICY IF EXISTS "family_audio_insert_own_folder" ON storage.objects;
CREATE POLICY "family_audio_insert_own_folder"
  ON storage.objects
  FOR INSERT
  TO authenticated
  WITH CHECK (
    bucket_id = 'family-voice-audio'
    AND auth.uid()::text = (storage.foldername(name))[1]
  );

DROP POLICY IF EXISTS "family_audio_select_sender_or_recipient" ON storage.objects;
CREATE POLICY "family_audio_select_sender_or_recipient"
  ON storage.objects
  FOR SELECT
  TO authenticated
  USING (
    bucket_id = 'family-voice-audio'
    AND (
      auth.uid()::text = (storage.foldername(name))[1]
      OR EXISTS (
        SELECT 1 FROM public.family_messages m
        WHERE m.audio_storage_path = storage.objects.name
          AND (m.sender_id = auth.uid() OR m.recipient_id = auth.uid())
      )
    )
  );

-- 6. Secure RPCs so account lookup never exposes email addresses
CREATE OR REPLACE FUNCTION public.register_mamori_profile(
  p_username text,
  p_display_name text,
  p_phone_number text DEFAULT NULL
)
RETURNS public.mamori_profiles
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_email text;
  v_username text := lower(trim(p_username));
  v_display text := trim(p_display_name);
  v_hash text;
  v_row public.mamori_profiles;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Authentication required';
  END IF;
  IF v_username !~ '^[a-z0-9_.-]{3,32}$' THEN
    RAISE EXCEPTION 'Username must be 3-32 characters (a-z, 0-9, _, ., -)';
  END IF;
  IF length(v_display) < 1 THEN
    RAISE EXCEPTION 'Display name is required';
  END IF;

  SELECT lower(trim(email)) INTO v_email FROM auth.users WHERE id = v_uid;
  IF v_email IS NULL OR length(v_email) = 0 THEN
    RAISE EXCEPTION 'Authenticated account has no email address';
  END IF;

  v_hash := encode(digest(v_email, 'sha256'), 'hex');

  INSERT INTO public.mamori_profiles (user_id, username, display_name, email_hash, phone_number, updated_at)
  VALUES (v_uid, v_username, v_display, v_hash, NULLIF(trim(COALESCE(p_phone_number, '')), ''), now())
  ON CONFLICT (user_id) DO UPDATE
    SET username = EXCLUDED.username,
        display_name = EXCLUDED.display_name,
        email_hash = EXCLUDED.email_hash,
        phone_number = COALESCE(EXCLUDED.phone_number, public.mamori_profiles.phone_number),
        updated_at = now()
  RETURNING * INTO v_row;

  RETURN v_row;
END;
$$;

CREATE OR REPLACE FUNCTION public.request_family_link(
  p_username text,
  p_email text
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_username text := lower(trim(p_username));
  v_email_hash text := encode(digest(lower(trim(p_email)), 'sha256'), 'hex');
  v_target public.mamori_profiles;
  v_existing public.family_connect_links;
  v_link public.family_connect_links;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Authentication required';
  END IF;

  SELECT * INTO v_target
  FROM public.mamori_profiles
  WHERE username = v_username AND email_hash = v_email_hash
  LIMIT 1;

  IF v_target.user_id IS NULL THEN
    RAISE EXCEPTION 'No registered MamoriRx AI account matched that username and email.';
  END IF;

  IF v_target.user_id = v_uid THEN
    RAISE EXCEPTION 'You cannot link your own account.';
  END IF;

  SELECT * INTO v_existing
  FROM public.family_connect_links
  WHERE pair_key = (
    LEAST(v_uid::text, v_target.user_id::text) || ':' ||
    GREATEST(v_uid::text, v_target.user_id::text)
  )
    AND status IN ('pending', 'accepted')
  LIMIT 1;

  IF v_existing.id IS NOT NULL THEN
    IF v_existing.status = 'accepted' THEN
      RAISE EXCEPTION 'This account is already linked with you.';
    ELSE
      RAISE EXCEPTION 'A link request is already pending between these accounts.';
    END IF;
  END IF;

  INSERT INTO public.family_connect_links (requester_id, recipient_id, status)
  VALUES (v_uid, v_target.user_id, 'pending')
  RETURNING * INTO v_link;

  RETURN jsonb_build_object(
    'link', row_to_json(v_link),
    'target', jsonb_build_object(
      'user_id', v_target.user_id,
      'username', v_target.username,
      'display_name', v_target.display_name
    )
  );
END;
$$;

REVOKE ALL ON FUNCTION public.register_mamori_profile(text, text, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.register_mamori_profile(text, text, text) TO authenticated;

REVOKE ALL ON FUNCTION public.request_family_link(text, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.request_family_link(text, text) TO authenticated;

-- 7. Realtime publication
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_publication_tables
    WHERE pubname = 'supabase_realtime' AND schemaname = 'public' AND tablename = 'family_connect_links'
  ) THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.family_connect_links;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_publication_tables
    WHERE pubname = 'supabase_realtime' AND schemaname = 'public' AND tablename = 'family_messages'
  ) THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.family_messages;
  END IF;
END $$;
