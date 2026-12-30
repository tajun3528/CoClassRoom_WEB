-- A browser keeps one FCM token for everyone who signs in on it, so a second
-- account turning on push must take over the row the first account left.
-- A plain upsert can't: ON CONFLICT DO UPDATE also checks the existing row
-- against the SELECT policy, which only shows the caller's own tokens, so
-- PostgREST answers 403 (42501). Register through this function instead.
CREATE OR REPLACE FUNCTION public.register_device_token(p_token TEXT, p_platform TEXT)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public, pg_temp
AS $$
DECLARE
  v_user_id UUID := (SELECT auth.uid());
BEGIN
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Sign in to register a device.' USING ERRCODE = '42501';
  END IF;
  INSERT INTO public.device_tokens (user_id, token, platform)
  VALUES (v_user_id, p_token, p_platform)
  ON CONFLICT (token) DO UPDATE
    SET user_id = EXCLUDED.user_id, platform = EXCLUDED.platform;
END;
$$;

REVOKE EXECUTE ON FUNCTION public.register_device_token(TEXT, TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.register_device_token(TEXT, TEXT) TO authenticated;

-- The USING (true) update policy was meant to allow that takeover, but it
-- never could (see above) and it let any signed-in user update any token.
-- Updates are now limited to the caller's own rows.
DROP POLICY "user can reclaim a device token on conflict" ON public.device_tokens;
CREATE POLICY "user can update own device token" ON public.device_tokens
  FOR UPDATE TO authenticated
  USING (user_id = (SELECT auth.uid()))
  WITH CHECK (user_id = (SELECT auth.uid()));
