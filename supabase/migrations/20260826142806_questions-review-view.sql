-- Post-submission review projection: reveals correct_answer/explanation to
-- the quiz creator, or to a student who has an actually-submitted attempt
-- for that quiz. Mirrors questions_public's admin-owned bypass-RLS pattern,
-- just with a wider column set and a stricter row condition.
CREATE VIEW public.questions_review
WITH (security_invoker = false)
AS
SELECT q.id, q.quiz_id, q.type, q.body, q.options, q.correct_answer, q.explanation,
       q.difficulty, q.topic
FROM public.questions q
JOIN public.quizzes qz ON qz.id = q.quiz_id
WHERE
  qz.creator_id = auth.uid()
  OR EXISTS (
    SELECT 1 FROM public.attempts a
    WHERE a.quiz_id = q.quiz_id
      AND a.student_id = auth.uid()
      AND a.submitted_at IS NOT NULL
  );

GRANT SELECT ON public.questions_review TO authenticated;
