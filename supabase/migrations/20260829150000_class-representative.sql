-- Fixes a real visibility bug: the original enrollments SELECT policy only
-- let a student read their OWN row (student_id = auth.uid()) or let the
-- teacher read everything — so a student's People tab could never see
-- classmates, only themselves. Broadened to any classroom member.
DROP POLICY IF EXISTS "member can read enrollment" ON public.enrollments;
CREATE POLICY "classroom members can read enrollment" ON public.enrollments
  FOR SELECT TO authenticated
  USING (public.is_classroom_member(classroom_id));

-- Class Representative (CR): a role a teacher can assign to one of their
-- already-enrolled students, distinct from a co-teacher (a separate
-- teacher-role account with full classroom_teachers management rights). A
-- later migration (cr-can-post-and-upload) grants CR posting/upload rights
-- scoped to just this classroom.
ALTER TABLE public.enrollments ADD COLUMN is_cr BOOLEAN NOT NULL DEFAULT FALSE;

CREATE POLICY "teacher can set cr status" ON public.enrollments
  FOR UPDATE TO authenticated
  USING (public.is_classroom_teacher(classroom_id))
  WITH CHECK (public.is_classroom_teacher(classroom_id));

-- Column-level grant: even a teacher can only flip is_cr through this
-- policy, never repoint student_id/classroom_id.
GRANT UPDATE (is_cr) ON public.enrollments TO authenticated;
