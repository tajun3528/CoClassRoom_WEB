-- Empirically confirmed: a SECURITY DEFINER function that queries the SAME
-- table its RLS policy protects (can_manage_quiz(id) called from quizzes'
-- own policy) fails to see a row from within that row's own
-- INSERT...RETURNING statement in this environment — the bare INSERT
-- succeeds, but the RETURNING-clause SELECT-policy re-check fails, even
-- though a plain SELECT immediately afterward correctly returns the row.
-- Cross-table SECURITY DEFINER calls (e.g. can_manage_quiz used from
-- questions'/rubrics' policies, querying quizzes — a different table) do
-- not have this problem. Fix: inline the predicate directly instead of
-- calling a function that queries quizzes from quizzes' own policy.
DROP POLICY IF EXISTS "creator or co-teacher full access to quiz" ON public.quizzes;
DROP POLICY IF EXISTS "probe3" ON public.quizzes;
CREATE POLICY "creator or co-teacher full access to quiz" ON public.quizzes
  FOR ALL TO authenticated
  USING (
    creator_id = (SELECT auth.uid())
    OR (classroom_id IS NOT NULL AND public.is_classroom_teacher(classroom_id))
  )
  WITH CHECK (
    creator_id = (SELECT auth.uid())
    OR (classroom_id IS NOT NULL AND public.is_classroom_teacher(classroom_id))
  );
