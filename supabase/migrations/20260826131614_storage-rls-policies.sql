-- Storage buckets, and RLS for the two the app started with.
-- avatars: public bucket, path-scoped writes (<user_id>/filename).
-- materials: private bucket, path-scoped by classroom (<classroom_id>/filename),
-- readable by classroom members, writable by the classroom's teacher only.
-- Later migrations add policies for the other three buckets.
--
-- Supabase's storage.objects already has RLS on and owns its grants, so
-- unlike on InsForge there is nothing to enable or grant here. Its columns
-- are bucket_id/name/owner_id (InsForge: bucket/key/uploaded_by).

-- Every bucket is created here so uploads work as soon as this migration
-- has run. Size limit: the project-wide one (50 MB, supabase/config.jsonc).
INSERT INTO storage.buckets (id, name, public) VALUES
  ('avatars', 'avatars', true),
  ('materials', 'materials', false),
  ('submissions', 'submissions', false),
  ('chat-attachments', 'chat-attachments', false),
  ('team-submissions', 'team-submissions', false)
ON CONFLICT (id) DO NOTHING;

-- avatars: world-readable (public bucket already bypasses RLS on direct
-- downloads); writes are scoped to the caller's own folder.
CREATE POLICY storage_avatars_select ON storage.objects
  FOR SELECT TO authenticated, anon
  USING (bucket_id = 'avatars');

CREATE POLICY storage_avatars_insert ON storage.objects
  FOR INSERT TO authenticated
  WITH CHECK (
    bucket_id = 'avatars'
    AND (storage.foldername(name))[1] = (SELECT auth.jwt() ->> 'sub')
  );

CREATE POLICY storage_avatars_update ON storage.objects
  FOR UPDATE TO authenticated
  USING      (bucket_id = 'avatars' AND (storage.foldername(name))[1] = (SELECT auth.jwt() ->> 'sub'))
  WITH CHECK (bucket_id = 'avatars' AND (storage.foldername(name))[1] = (SELECT auth.jwt() ->> 'sub'));

CREATE POLICY storage_avatars_delete ON storage.objects
  FOR DELETE TO authenticated
  USING (bucket_id = 'avatars' AND (storage.foldername(name))[1] = (SELECT auth.jwt() ->> 'sub'));

-- materials: readable by teacher or enrolled students of the classroom whose
-- id is the first path segment; only the classroom's teacher can write.
CREATE POLICY storage_materials_select ON storage.objects
  FOR SELECT TO authenticated
  USING (
    bucket_id = 'materials'
    AND public.is_classroom_member(((storage.foldername(name))[1])::uuid)
  );

CREATE POLICY storage_materials_insert ON storage.objects
  FOR INSERT TO authenticated
  WITH CHECK (
    bucket_id = 'materials'
    AND owner_id = (SELECT auth.jwt() ->> 'sub')
    AND public.is_classroom_teacher(((storage.foldername(name))[1])::uuid)
  );

CREATE POLICY storage_materials_delete ON storage.objects
  FOR DELETE TO authenticated
  USING (
    bucket_id = 'materials'
    AND public.is_classroom_teacher(((storage.foldername(name))[1])::uuid)
  );
