-- QuizRepository.saveAnswers() now upserts (see previous migration's
-- attempt/answer dedup), which PostgREST implements as INSERT ... ON
-- CONFLICT (attempt_id, question_id) DO UPDATE. That needs an actual UPDATE
-- grant + RLS policy, which `answers` never had (only SELECT/INSERT — by
-- design, so only submit_attempt()/grade_answer() could ever set
-- is_correct). Grant UPDATE on the columns the upsert writes, never on
-- is_correct, so a student's retried upsert can overwrite their own
-- not-yet-submitted response but still can never touch is_correct directly.
-- PostgREST's upsert sets every column in the payload (attempt_id,
-- question_id, response), so all three need the grant; the policy below
-- still pins the row to the caller's own unsubmitted attempt.
CREATE POLICY "student can update own unsubmitted answer response" ON public.answers
  FOR UPDATE TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.attempts a
      WHERE a.id = attempt_id
        AND a.student_id = (SELECT auth.uid())
        AND a.submitted_at IS NULL
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.attempts a
      WHERE a.id = attempt_id
        AND a.student_id = (SELECT auth.uid())
        AND a.submitted_at IS NULL
    )
  );

GRANT UPDATE (attempt_id, question_id, response) ON public.answers TO authenticated;
