-- Restricts the Stream and Materials tabs to teacher/co-teacher or a
-- designated Class Representative (CR) — a regular enrolled student can no
-- longer post to the classroom feed or upload materials.
CREATE OR REPLACE FUNCTION public.is_class_representative(p_classroom_id UUID)
RETURNS BOOLEAN
LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = pg_catalog, public, pg_temp
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.enrollments
    WHERE classroom_id = p_classroom_id AND student_id = auth.uid() AND is_cr = true
  );
$$;

DROP POLICY IF EXISTS "classroom members can post" ON public.posts;
CREATE POLICY "teacher or cr can post" ON public.posts
  FOR INSERT TO authenticated
  WITH CHECK (
    author_id = (SELECT auth.uid())
    AND (public.is_classroom_teacher(classroom_id) OR public.is_class_representative(classroom_id))
  );

-- Additive alongside the existing "teacher manages materials" ALL policy —
-- a CR can now also insert (but not update/delete) a materials row.
CREATE POLICY "cr can upload materials" ON public.materials
  FOR INSERT TO authenticated
  WITH CHECK (
    uploaded_by = (SELECT auth.uid())
    AND public.is_class_representative(classroom_id)
  );

-- Same relaxation on the storage side, so a CR's upload actually reaches
-- the materials bucket, not just the row insert.
DROP POLICY IF EXISTS storage_materials_insert ON storage.objects;
CREATE POLICY storage_materials_insert ON storage.objects
  FOR INSERT TO authenticated
  WITH CHECK (
    bucket_id = 'materials'
    AND owner_id = (SELECT auth.jwt() ->> 'sub')
    AND (
      public.is_classroom_teacher(((storage.foldername(name))[1])::uuid)
      OR public.is_class_representative(((storage.foldername(name))[1])::uuid)
    )
  );
