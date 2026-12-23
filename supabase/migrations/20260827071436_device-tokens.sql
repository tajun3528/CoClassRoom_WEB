-- FCM device tokens for push notifications. Upserted on conflict(token) so
-- re-registering the same device (app reinstall, token refresh, or a
-- different account signing in on the same device) reassigns ownership
-- instead of erroring.
CREATE TABLE public.device_tokens (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  token TEXT NOT NULL UNIQUE,
  platform TEXT NOT NULL CHECK (platform IN ('android', 'ios', 'web')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_device_tokens_user_id ON public.device_tokens(user_id);

ALTER TABLE public.device_tokens ENABLE ROW LEVEL SECURITY;

CREATE POLICY "user can read own device tokens" ON public.device_tokens
  FOR SELECT TO authenticated
  USING (user_id = (SELECT auth.uid()));

CREATE POLICY "user can register own device token" ON public.device_tokens
  FOR INSERT TO authenticated
  WITH CHECK (user_id = (SELECT auth.uid()));

-- USING(true) so upserting a token that already belongs to a different
-- account (device changed owner) can reassign it; WITH CHECK still forces
-- the row to end up owned by the caller.
CREATE POLICY "user can reclaim a device token on conflict" ON public.device_tokens
  FOR UPDATE TO authenticated
  USING (true)
  WITH CHECK (user_id = (SELECT auth.uid()));

CREATE POLICY "user can remove own device token" ON public.device_tokens
  FOR DELETE TO authenticated
  USING (user_id = (SELECT auth.uid()));

GRANT SELECT, INSERT, UPDATE, DELETE ON public.device_tokens TO authenticated;
