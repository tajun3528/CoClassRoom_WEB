-- submissions: private bucket, path-scoped as <assignment_id>/<student_id>/filename.
-- Readable by the owning student or the assignment's teacher/co-teachers;
-- writable only by the owning student, into their own folder.

CREATE POLICY storage_submissions_select ON storage.objects
  FOR SELECT TO authenticated
  USING (
    bucket_id = 'submissions'
    AND (
      (storage.foldername(name))[2] = (SELECT auth.jwt() ->> 'sub')
      OR public.can_manage_assignment(((storage.foldername(name))[1])::uuid)
    )
  );

CREATE POLICY storage_submissions_insert ON storage.objects
  FOR INSERT TO authenticated
  WITH CHECK (
    bucket_id = 'submissions'
    AND owner_id = (SELECT auth.jwt() ->> 'sub')
    AND (storage.foldername(name))[2] = (SELECT auth.jwt() ->> 'sub')
  );

CREATE POLICY storage_submissions_delete ON storage.objects
  FOR DELETE TO authenticated
  USING (
    bucket_id = 'submissions'
    AND (storage.foldername(name))[2] = (SELECT auth.jwt() ->> 'sub')
  );
