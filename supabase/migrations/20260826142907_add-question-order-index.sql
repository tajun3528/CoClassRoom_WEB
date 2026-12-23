ALTER TABLE public.questions ADD COLUMN order_index INT NOT NULL DEFAULT 0;

CREATE OR REPLACE VIEW public.questions_public
WITH (security_invoker = false)
AS
SELECT q.id, q.quiz_id, q.type, q.body, q.options, q.difficulty, q.topic, q.order_index
FROM public.questions q
JOIN public.quizzes qz ON qz.id = q.quiz_id
WHERE
  qz.creator_id = auth.uid()
  OR (
    qz.mode = 'assigned'
    AND qz.is_published
    AND EXISTS (
      SELECT 1 FROM public.enrollments e
      WHERE e.classroom_id = qz.classroom_id AND e.student_id = auth.uid()
    )
  );

CREATE OR REPLACE VIEW public.questions_review
WITH (security_invoker = false)
AS
SELECT q.id, q.quiz_id, q.type, q.body, q.options, q.correct_answer, q.explanation,
       q.difficulty, q.topic, q.order_index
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
