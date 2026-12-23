-- Tracks AI quiz-generation calls so the generate-quiz-questions function can
-- enforce a per-teacher daily rate limit against real usage, not an in-memory
-- counter (which wouldn't survive across function invocations anyway).
CREATE TABLE public.ai_generations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  quiz_id UUID REFERENCES public.quizzes(id) ON DELETE SET NULL,
  question_count INT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_ai_generations_user_created ON public.ai_generations(user_id, created_at);

ALTER TABLE public.ai_generations ENABLE ROW LEVEL SECURITY;

CREATE POLICY "user can read own generation log" ON public.ai_generations
  FOR SELECT TO authenticated
  USING (user_id = (SELECT auth.uid()));

CREATE POLICY "teacher can log own generation" ON public.ai_generations
  FOR INSERT TO authenticated
  WITH CHECK (user_id = (SELECT auth.uid()) AND public.is_teacher_role());

GRANT SELECT, INSERT ON public.ai_generations TO authenticated;
