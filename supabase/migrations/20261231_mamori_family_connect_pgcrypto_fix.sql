-- Incremental fix for Mamori Family Connect pgcrypto digest() resolution
-- Root cause: In Supabase PostgreSQL, `pgcrypto` is installed in the `extensions` schema.
-- Both `public.register_mamori_profile` (search_path = public, auth) and
-- `public.request_family_link` (search_path = public) called unqualified
-- `digest(..., 'sha256')`, causing:
--   ERROR: function digest(text, unknown) does not exist
--
-- Before running manually, you can verify the pgcrypto schema with:
--   SELECT e.extname, n.nspname AS schema_name
--   FROM pg_extension e
--   JOIN pg_namespace n ON n.oid = e.extnamespace
--   WHERE e.extname = 'pgcrypto';
--
-- This migration is minimal, idempotent, backward-compatible, and preserves
-- all existing tables, data, RLS policies, signatures, and SHA-256 hex format.

CREATE EXTENSION IF NOT EXISTS pgcrypto WITH SCHEMA extensions;

CREATE OR REPLACE FUNCTION public.register_mamori_profile(
  p_username text,
  p_display_name text,
  p_phone_number text DEFAULT NULL
)
RETURNS public.mamori_profiles
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth, extensions
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_email text;
  v_username text := lower(trim(COALESCE(p_username, '')));
  v_display text := trim(COALESCE(p_display_name, ''));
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

  v_hash := encode(extensions.digest(v_email::text, 'sha256'::text), 'hex');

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
EXCEPTION
  WHEN unique_violation THEN
    RAISE EXCEPTION 'This username is already taken. Please choose another.';
END;
$$;

CREATE OR REPLACE FUNCTION public.request_family_link(
  p_username text,
  p_email text
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_username text := lower(trim(COALESCE(p_username, '')));
  v_email text := lower(trim(COALESCE(p_email, '')));
  v_email_hash text;
  v_target public.mamori_profiles;
  v_existing public.family_connect_links;
  v_link public.family_connect_links;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Authentication required';
  END IF;

  IF length(v_username) = 0 OR length(v_email) = 0 OR position('@' IN v_email) = 0 THEN
    RAISE EXCEPTION 'Please enter both a valid username and registered email address.';
  END IF;

  v_email_hash := encode(extensions.digest(v_email::text, 'sha256'::text), 'hex');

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
EXCEPTION
  WHEN unique_violation THEN
    RAISE EXCEPTION 'A link request is already pending between these accounts.';
END;
$$;

REVOKE ALL ON FUNCTION public.register_mamori_profile(text, text, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.register_mamori_profile(text, text, text) TO authenticated, service_role;

REVOKE ALL ON FUNCTION public.request_family_link(text, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.request_family_link(text, text) TO authenticated, service_role;
