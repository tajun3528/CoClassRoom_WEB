-- Edge functions use the service_role key for the reads RLS deliberately
-- blocks for normal users: send-push-notification loads every enrollment
-- and device token in a classroom. Supabase usually grants service_role
-- everything on new public tables by default; grant it explicitly so the
-- functions don't depend on that project setting. service_role bypasses
-- RLS and only ever exists server-side (never ship its key in the app).
GRANT USAGE ON SCHEMA public TO service_role;
GRANT ALL ON ALL TABLES IN SCHEMA public TO service_role;
GRANT ALL ON ALL SEQUENCES IN SCHEMA public TO service_role;
GRANT EXECUTE ON ALL FUNCTIONS IN SCHEMA public TO service_role;
