-- Co-teacher support: classrooms.teacher_id remains the primary owner
-- (classroom-level rename/delete stays owner-only), while classroom_teachers
-- is the broader access list used for day-to-day teaching (materials,
-- quizzes, feed moderation). The owner is always a member of this table too,
-- so is_classroom_teacher() can check one place.
CREATE TABLE public.classroom_teachers (
  classroom_id UUID NOT NULL REFERENCES public.classrooms(id) ON DELETE CASCADE,
  teacher_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  added_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (classroom_id, teacher_id)
);

CREATE INDEX idx_classroom_teachers_teacher_id ON public.classroom_teachers(teacher_id);

-- Backfill existing classrooms' owning teacher.
INSERT INTO public.classroom_teachers (classroom_id, teacher_id)
SELECT id, teacher_id FROM public.classrooms
ON CONFLICT DO NOTHING;

-- Keep new classrooms' owner in classroom_teachers automatically.
CREATE OR REPLACE FUNCTION public.add_owner_as_classroom_teacher()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  INSERT INTO public.classroom_teachers (classroom_id, teacher_id)
  VALUES (NEW.id, NEW.teacher_id)
  ON CONFLICT DO NOTHING;
  RETURN NEW;
END;
$$;

CREATE TRIGGER classrooms_add_owner_as_teacher
AFTER INSERT ON public.classrooms
FOR EACH ROW EXECUTE FUNCTION public.add_owner_as_classroom_teacher();

-- Now checks classroom_teachers instead of the single owner column, so every
-- co-teacher passes the same checks the owner always has.
CREATE OR REPLACE FUNCTION public.is_classroom_teacher(p_classroom_id UUID)
RETURNS BOOLEAN
LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = pg_catalog, public, pg_temp
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.classroom_teachers
    WHERE classroom_id = p_classroom_id AND teacher_id = auth.uid()
  );
$$;

-- Extends "who can manage this quiz" beyond the literal creator to every
-- co-teacher of the quiz's classroom (self-eval quizzes have no classroom,
-- so they stay creator-only — a student's own practice quiz isn't shared).
CREATE OR REPLACE FUNCTION public.can_manage_quiz(p_quiz_id UUID)
RETURNS BOOLEAN
LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = pg_catalog, public, pg_temp
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.quizzes q
    WHERE q.id = p_quiz_id
      AND (
        q.creator_id = auth.uid()
        OR (q.classroom_id IS NOT NULL AND public.is_classroom_teacher(q.classroom_id))
      )
  );
$$;

-- Replace the quiz/question "creator full access" policies with the
-- co-teacher-aware version. Same shape as before, different predicate.
DROP POLICY IF EXISTS "creator full access to quiz" ON public.quizzes;
CREATE POLICY "creator or co-teacher full access to quiz" ON public.quizzes
  FOR ALL TO authenticated
  USING (public.can_manage_quiz(id))
  WITH CHECK (
    creator_id = (SELECT auth.uid())
    OR (classroom_id IS NOT NULL AND public.is_classroom_teacher(classroom_id))
  );

DROP POLICY IF EXISTS "creator full access to questions" ON public.questions;
CREATE POLICY "creator or co-teacher full access to questions" ON public.questions
  FOR ALL TO authenticated
  USING (public.can_manage_quiz(quiz_id))
  WITH CHECK (public.can_manage_quiz(quiz_id));

-- questions_public / questions_review: extend the "creator previewing"
-- branch to co-teachers too, same reasoning as above.
CREATE OR REPLACE VIEW public.questions_public
WITH (security_invoker = false)
AS
SELECT q.id, q.quiz_id, q.type, q.body, q.options, q.difficulty, q.topic, q.order_index
FROM public.questions q
JOIN public.quizzes qz ON qz.id = q.quiz_id
WHERE
  qz.creator_id = auth.uid()
  OR (qz.classroom_id IS NOT NULL AND public.is_classroom_teacher(qz.classroom_id))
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
  OR (qz.classroom_id IS NOT NULL AND public.is_classroom_teacher(qz.classroom_id))
  OR EXISTS (
    SELECT 1 FROM public.attempts a
    WHERE a.quiz_id = q.quiz_id
      AND a.student_id = auth.uid()
      AND a.submitted_at IS NOT NULL
  );

-- The classroom SELECT policy checked the literal owner column, which would
-- block a co-teacher from even seeing the classroom row.
DROP POLICY IF EXISTS "members can read classroom" ON public.classrooms;
CREATE POLICY "members can read classroom" ON public.classrooms
  FOR SELECT TO authenticated
  USING (public.is_classroom_teacher(id) OR public.is_enrolled(id));

-- Invite an existing teacher account as a co-teacher by email. SECURITY
-- DEFINER so it can look up auth.users by email (not otherwise exposed),
-- but every check inside is explicit — this is not a general "look up any
-- user" primitive.
CREATE OR REPLACE FUNCTION public.add_co_teacher_by_email(p_classroom_id UUID, p_email TEXT)
RETURNS UUID
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = pg_catalog, public, pg_temp
AS $$
DECLARE
  v_target_id UUID;
  v_target_role TEXT;
BEGIN
  IF NOT public.is_classroom_teacher(p_classroom_id) THEN
    RAISE EXCEPTION 'Only an existing teacher of this classroom can add a co-teacher.';
  END IF;

  SELECT id INTO v_target_id FROM auth.users WHERE lower(email) = lower(p_email);
  IF v_target_id IS NULL THEN
    RAISE EXCEPTION 'No account found for that email.';
  END IF;

  SELECT role INTO v_target_role FROM public.profiles WHERE id = v_target_id;
  IF v_target_role IS DISTINCT FROM 'teacher' THEN
    RAISE EXCEPTION 'That account is not registered as a teacher.';
  END IF;

  INSERT INTO public.classroom_teachers (classroom_id, teacher_id)
  VALUES (p_classroom_id, v_target_id)
  ON CONFLICT DO NOTHING;

  RETURN v_target_id;
END;
$$;

GRANT EXECUTE ON FUNCTION public.add_co_teacher_by_email(UUID, TEXT) TO authenticated;

ALTER TABLE public.classroom_teachers ENABLE ROW LEVEL SECURITY;

CREATE POLICY "classroom members can read teacher list" ON public.classroom_teachers
  FOR SELECT TO authenticated
  USING (public.is_classroom_member(classroom_id));

-- Any existing teacher can remove a co-teacher, but never the primary owner
-- (that requires transferring or deleting the classroom itself).
CREATE POLICY "teacher can remove a co-teacher" ON public.classroom_teachers
  FOR DELETE TO authenticated
  USING (
    public.is_classroom_teacher(classroom_id)
    AND teacher_id != (SELECT c.teacher_id FROM public.classrooms c WHERE c.id = classroom_id)
  );

GRANT SELECT, DELETE ON public.classroom_teachers TO authenticated;
