-- Score attempts out of every question in the quiz, not only the answered ones.
--
-- recalculate_attempt_score divided by the number of rows in public.answers,
-- and clients save a row only for questions the student answered. Skipping a
-- question therefore removed it from the total: answering only the one question
-- you were sure of scored 100%. Unanswered questions now count as wrong, like
-- short answers a teacher hasn't graded yet.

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
  SELECT COUNT(*)
    INTO v_total
    FROM public.questions q
    JOIN public.attempts a ON a.quiz_id = q.quiz_id
    WHERE a.id = p_attempt_id;

  SELECT COUNT(*) FILTER (WHERE is_correct)
    INTO v_correct
    FROM public.answers
    WHERE attempt_id = p_attempt_id;

  v_score := CASE WHEN v_total = 0 THEN 0 ELSE ROUND(v_correct::NUMERIC / v_total * 100, 2) END;

  UPDATE public.attempts SET score = v_score WHERE id = p_attempt_id;

  RETURN v_score;
END;
$$;

-- Only submit_attempt and grade_answer call this, and they run as the function
-- owner. Through the Data API anyone, signed in or not, could call it with any
-- attempt id to rewrite that attempt's score and read it back.
REVOKE EXECUTE ON FUNCTION public.recalculate_attempt_score(UUID) FROM PUBLIC, anon, authenticated;

-- Correct the scores already stored under the old formula.
DO $$
BEGIN
  PERFORM public.recalculate_attempt_score(id) FROM public.attempts WHERE submitted_at IS NOT NULL;
END;
$$;
