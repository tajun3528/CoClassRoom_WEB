-- Per-topic accuracy for the calling student, weakest topic first — powers
-- the self-evaluation "My Progress" view. SECURITY DEFINER so it can read
-- across attempts/questions/answers, but the auth.uid() filter is baked in
-- (not caller-supplied), so it can only ever return the caller's own stats.
CREATE OR REPLACE FUNCTION public.get_student_topic_stats()
RETURNS TABLE(topic TEXT, total INT, correct INT)
LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = pg_catalog, public, pg_temp
AS $$
  SELECT
    COALESCE(q.topic, 'General') AS topic,
    COUNT(*)::INT AS total,
    COUNT(*) FILTER (WHERE a.is_correct)::INT AS correct
  FROM public.answers a
  JOIN public.attempts att ON att.id = a.attempt_id
  JOIN public.questions q ON q.id = a.question_id
  WHERE att.student_id = auth.uid() AND a.is_correct IS NOT NULL
  GROUP BY COALESCE(q.topic, 'General')
  ORDER BY (COUNT(*) FILTER (WHERE a.is_correct))::NUMERIC / COUNT(*) ASC;
$$;

GRANT EXECUTE ON FUNCTION public.get_student_topic_stats() TO authenticated;
