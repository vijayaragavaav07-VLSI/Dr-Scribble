-- Incremental fix for Mamori Family Connect permissions
-- Root cause: PostgreSQL requires table-level GRANTs for the `authenticated` role
-- before RLS policies are evaluated. Raw SQL table creation in Supabase does not
-- grant table privileges to `authenticated` automatically.
-- This migration preserves all existing data and keeps strict RLS enabled.

GRANT USAGE ON SCHEMA public TO authenticated;

GRANT SELECT, INSERT, UPDATE ON public.mamori_profiles TO authenticated;
GRANT SELECT, INSERT, UPDATE ON public.family_connect_links TO authenticated;
GRANT SELECT, INSERT, UPDATE ON public.family_messages TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.device_push_tokens TO authenticated;

-- Re-affirm RLS is enabled on all Family Connect tables
ALTER TABLE public.mamori_profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.family_connect_links ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.family_messages ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.device_push_tokens ENABLE ROW LEVEL SECURITY;

-- Improve register_mamori_profile error handling for duplicate usernames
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
EXCEPTION
  WHEN unique_violation THEN
    RAISE EXCEPTION 'This username is already taken. Please choose another.';
END;
$$;

REVOKE ALL ON FUNCTION public.register_mamori_profile(text, text, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.register_mamori_profile(text, text, text) TO authenticated;

REVOKE ALL ON FUNCTION public.request_family_link(text, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.request_family_link(text, text) TO authenticated;
