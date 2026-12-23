-- 1) Close the post-submission scoring hole: a student could keep inserting
-- `answers` rows and re-invoking submit_attempt() after their attempt was
-- already scored, recomputing a higher score from a self-chosen larger set
-- of rows. Block writes once submitted_at is set, both in RLS and in the
-- function itself (defense in depth).
DROP POLICY IF EXISTS "student can insert own answers" ON public.answers;
CREATE POLICY "student can insert own answers" ON public.answers
  FOR INSERT TO authenticated
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.attempts a
      WHERE a.id = attempt_id
        AND a.student_id = (SELECT auth.uid())
        AND a.submitted_at IS NULL
    )
  );

CREATE OR REPLACE FUNCTION public.submit_attempt(p_attempt_id UUID)
RETURNS NUMERIC
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = pg_catalog, public, pg_temp
AS $$
DECLARE
  v_student_id UUID;
  v_submitted_at TIMESTAMPTZ;
  v_score NUMERIC;
BEGIN
  SELECT student_id, submitted_at INTO v_student_id, v_submitted_at
    FROM public.attempts WHERE id = p_attempt_id;

  IF v_student_id IS NULL THEN
    RAISE EXCEPTION 'attempt not found';
  END IF;

  IF v_student_id != auth.uid() THEN
    RAISE EXCEPTION 'not your attempt';
  END IF;

  IF v_submitted_at IS NOT NULL THEN
    RAISE EXCEPTION 'attempt already submitted';
  END IF;

  UPDATE public.answers a
  SET is_correct = (lower(trim(a.response)) = lower(trim(q.correct_answer)))
  FROM public.questions q
  WHERE a.question_id = q.id
    AND a.attempt_id = p_attempt_id
    AND q.type IN ('mcq', 'true_false');

  v_score := public.recalculate_attempt_score(p_attempt_id);

  UPDATE public.attempts SET submitted_at = NOW() WHERE id = p_attempt_id;

  RETURN v_score;
END;
$$;

-- 2) Dedupe any answers already duplicated by a retried saveAnswers() call
-- (keep the lowest id per attempt/question pair), then enforce uniqueness so
-- a client retry after a failed submit can never insert a second row for the
-- same question.
DELETE FROM public.answers a
USING public.answers b
WHERE a.attempt_id = b.attempt_id
  AND a.question_id = b.question_id
  AND a.id > b.id;

ALTER TABLE public.answers
  ADD CONSTRAINT answers_attempt_question_unique UNIQUE (attempt_id, question_id);

-- 3) Dedupe any concurrent in-progress attempts already created by the
-- get-or-create race in QuizRepository (keep the most recently started one
-- per quiz/student, drop the rest — cascades to their now-orphaned answers),
-- then enforce at most one in-progress attempt per quiz/student.
DELETE FROM public.attempts a
USING public.attempts b
WHERE a.quiz_id = b.quiz_id
  AND a.student_id = b.student_id
  AND a.submitted_at IS NULL
  AND b.submitted_at IS NULL
  AND a.started_at < b.started_at;

CREATE UNIQUE INDEX attempts_one_in_progress_per_quiz_student
  ON public.attempts (quiz_id, student_id)
  WHERE submitted_at IS NULL;

-- 4) ClassroomRepository.leaveClassroom deletes the caller's own enrollment
-- row, but only a teacher-initiated DELETE policy existed — a student's own
-- delete silently affected zero rows under RLS. Add the missing self-delete
-- policy.
CREATE POLICY "student can leave own enrollment" ON public.enrollments
  FOR DELETE TO authenticated
  USING (student_id = (SELECT auth.uid()));

-- 5) team_members has no link back to enrollments, so a student removed
-- from (or leaving) a classroom keeps indefinite access to their former
-- team's chat/workspace. Clean it up whenever an enrollment is removed,
-- regardless of who removed it (teacher kick or self-leave).
CREATE OR REPLACE FUNCTION public.remove_team_membership_on_leave()
RETURNS TRIGGER
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = pg_catalog, public, pg_temp
AS $$
BEGIN
  DELETE FROM public.team_members
  WHERE classroom_id = OLD.classroom_id AND student_id = OLD.student_id;
  RETURN OLD;
END;
$$;

CREATE TRIGGER enrollments_remove_team_membership
AFTER DELETE ON public.enrollments
FOR EACH ROW EXECUTE FUNCTION public.remove_team_membership_on_leave();
