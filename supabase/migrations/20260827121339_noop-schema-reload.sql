-- No-op: forces a PostgREST schema cache reload after several rawsql-based
-- diagnostic probes against public.quizzes' RLS policies (rawsql doesn't
-- trigger the reload that a real migration does).
COMMENT ON TABLE public.quizzes IS 'Teacher-authored or self-eval quizzes.';
