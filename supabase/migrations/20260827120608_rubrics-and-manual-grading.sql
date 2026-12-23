-- Rubrics: criteria a teacher (or co-teacher) attaches to a quiz as grading
-- guidance for its short-answer questions, which submit_attempt never
-- auto-grades (their is_correct stays NULL until a teacher reviews them).
CREATE TABLE public.rubrics (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  quiz_id UUID NOT NULL REFERENCES public.quizzes(id) ON DELETE CASCADE,
  criterion TEXT NOT NULL,
  max_points INT NOT NULL CHECK (max_points > 0),
  order_index INT NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_rubrics_quiz_id ON public.rubrics(quiz_id);

ALTER TABLE public.rubrics ENABLE ROW LEVEL SECURITY;

CREATE POLICY "classroom members can read rubrics" ON public.rubrics
  FOR SELECT TO authenticated
  USING (
    public.can_manage_quiz(quiz_id)
    OR EXISTS (
      SELECT 1 FROM public.quizzes q
      WHERE q.id = quiz_id AND q.classroom_id IS NOT NULL
        AND public.is_enrolled(q.classroom_id)
    )
  );

CREATE POLICY "teacher manages rubrics" ON public.rubrics
  FOR ALL TO authenticated
  USING (public.can_manage_quiz(quiz_id))
  WITH CHECK (public.can_manage_quiz(quiz_id));

GRANT SELECT, INSERT, UPDATE, DELETE ON public.rubrics TO authenticated;

-- Shared by submit_attempt and grade_answer so both compute the score the
-- same way. Short-answer questions with is_correct still NULL count toward
-- the denominator but not the numerator (ungraded reads as wrong) until a
-- teacher grades them — matches submit_attempt's original behavior.
CREATE OR REPLACE FUNCTION public.recalculate_attempt_score(p_attempt_id UUID)
RETURNS NUMERIC
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = pg_catalog, public, pg_temp
AS $$
DECLARE
  v_total INT;
  v_correct INT;
  v_score NUMERIC;
BEGIN
  SELECT COUNT(*), COUNT(*) FILTER (WHERE is_correct)
    INTO v_total, v_correct
    FROM public.answers
    WHERE attempt_id = p_attempt_id;

  v_score := CASE WHEN v_total = 0 THEN 0 ELSE ROUND(v_correct::NUMERIC / v_total * 100, 2) END;

  UPDATE public.attempts SET score = v_score WHERE id = p_attempt_id;

  RETURN v_score;
END;
$$;

-- Manually grade one short-answer response. Restricted to the quiz's
-- teacher/co-teachers, and only after the student has actually submitted
-- (grading an in-progress attempt makes no sense and would leak into a
-- still-being-taken quiz).
CREATE OR REPLACE FUNCTION public.grade_answer(p_answer_id UUID, p_is_correct BOOLEAN)
RETURNS NUMERIC
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = pg_catalog, public, pg_temp
AS $$
DECLARE
  v_attempt_id UUID;
  v_quiz_id UUID;
  v_submitted_at TIMESTAMPTZ;
BEGIN
  SELECT a.attempt_id, att.quiz_id, att.submitted_at
    INTO v_attempt_id, v_quiz_id, v_submitted_at
    FROM public.answers a
    JOIN public.attempts att ON att.id = a.attempt_id
    WHERE a.id = p_answer_id;

  IF v_attempt_id IS NULL THEN
    RAISE EXCEPTION 'Answer not found.';
  END IF;

  IF NOT public.can_manage_quiz(v_quiz_id) THEN
    RAISE EXCEPTION 'Only this quiz''s teacher can grade responses.';
  END IF;

  IF v_submitted_at IS NULL THEN
    RAISE EXCEPTION 'Cannot grade an attempt that has not been submitted yet.';
  END IF;

  UPDATE public.answers SET is_correct = p_is_correct WHERE id = p_answer_id;

  RETURN public.recalculate_attempt_score(v_attempt_id);
END;
$$;

GRANT EXECUTE ON FUNCTION public.grade_answer(UUID, BOOLEAN) TO authenticated;

-- Reuse recalculate_attempt_score instead of duplicating the scoring math.
CREATE OR REPLACE FUNCTION public.submit_attempt(p_attempt_id UUID)
RETURNS NUMERIC
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = pg_catalog, public, pg_temp
AS $$
DECLARE
  v_student_id UUID;
  v_score NUMERIC;
BEGIN
  SELECT student_id INTO v_student_id FROM public.attempts WHERE id = p_attempt_id;

  IF v_student_id IS NULL THEN
    RAISE EXCEPTION 'attempt not found';
  END IF;

  IF v_student_id != auth.uid() THEN
    RAISE EXCEPTION 'not your attempt';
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
