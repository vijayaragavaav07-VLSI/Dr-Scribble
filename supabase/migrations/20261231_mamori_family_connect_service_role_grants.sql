-- Incremental fix: ensure `service_role` (used by Edge Functions) and `authenticated`
-- (used by RLS-protected client queries and RPCs) both have required table privileges.
-- Preserves all existing data and keeps strict RLS enabled.

GRANT USAGE ON SCHEMA public TO authenticated, service_role;

GRANT SELECT, INSERT, UPDATE, DELETE ON public.mamori_profiles TO service_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.family_connect_links TO service_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.family_messages TO service_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.device_push_tokens TO service_role;

GRANT SELECT, INSERT, UPDATE ON public.mamori_profiles TO authenticated;
GRANT SELECT, INSERT, UPDATE ON public.family_connect_links TO authenticated;
GRANT SELECT, INSERT, UPDATE ON public.family_messages TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.device_push_tokens TO authenticated;

ALTER TABLE public.mamori_profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.family_connect_links ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.family_messages ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.device_push_tokens ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON FUNCTION public.register_mamori_profile(text, text, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.register_mamori_profile(text, text, text) TO authenticated, service_role;

REVOKE ALL ON FUNCTION public.request_family_link(text, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.request_family_link(text, text) TO authenticated, service_role;
