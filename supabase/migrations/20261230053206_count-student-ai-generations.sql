-- generate-quiz-questions enforces its daily question limit by counting the
-- caller's rows here, and logs each generation as the caller. Only teachers
-- could insert, so students' self-eval generations were never logged (the
-- function just prints the error) and students had no limit at all. Let any
-- signed-in user log their own generations. There is still no UPDATE or
-- DELETE policy, so nobody can shrink their count.
DROP POLICY "teacher can log own generation" ON public.ai_generations;
CREATE POLICY "user can log own generation" ON public.ai_generations
  FOR INSERT TO authenticated
  WITH CHECK (user_id = (SELECT auth.uid()));
