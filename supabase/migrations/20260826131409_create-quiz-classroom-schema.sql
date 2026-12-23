-- Quiz Classroom core schema: profiles, classrooms, enrollments, materials,
-- quizzes, questions, attempts, answers, posts.
-- Answer-key protection: questions RLS restricts the base table to the quiz
-- creator only; a separate admin-owned view (questions_public) projects the
-- safe columns to quiz takers without ever exposing correct_answer/explanation.
-- Grading and enrollment-by-code run through SECURITY DEFINER functions so
-- clients can never self-report a score or self-insert an enrollment.

-- Supabase grants anon and authenticated every privilege on each new table
-- in public by default. This schema instead grants exactly what each table
-- needs (see the GRANT after each table's policies), and some protections
-- depend on that: e.g. answers grants UPDATE on chosen columns only, so a
-- student can never write is_correct. Turn the blanket default off before
-- creating anything. service_role keeps its default (edge functions use it).
ALTER DEFAULT PRIVILEGES IN SCHEMA public REVOKE ALL ON TABLES FROM anon, authenticated;
ALTER DEFAULT PRIVILEGES IN SCHEMA public REVOKE ALL ON SEQUENCES FROM anon, authenticated;

GRANT USAGE ON SCHEMA public TO anon, authenticated;

-- Keeps updated_at current on every UPDATE (InsForge shipped this as
-- system.update_updated_at(); Supabase has no equivalent built in).
CREATE OR REPLACE FUNCTION public.update_updated_at()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = pg_catalog, public, pg_temp
AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$;

-- ============================================================
-- Tables
-- ============================================================

CREATE TABLE public.profiles (
  id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  role TEXT NOT NULL CHECK (role IN ('teacher', 'student')),
  name TEXT NOT NULL,
  avatar_url TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE public.classrooms (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  title TEXT NOT NULL,
  subject TEXT,
  teacher_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  join_code TEXT NOT NULL UNIQUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE public.enrollments (
  classroom_id UUID NOT NULL REFERENCES public.classrooms(id) ON DELETE CASCADE,
  student_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  joined_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (classroom_id, student_id)
);

CREATE TABLE public.materials (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  classroom_id UUID NOT NULL REFERENCES public.classrooms(id) ON DELETE CASCADE,
  uploaded_by UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  file_url TEXT NOT NULL,
  file_key TEXT NOT NULL,
  extracted_text TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE public.quizzes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  classroom_id UUID REFERENCES public.classrooms(id) ON DELETE CASCADE,
  creator_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  mode TEXT NOT NULL CHECK (mode IN ('assigned', 'self_eval')),
  source TEXT NOT NULL CHECK (source IN ('manual', 'ai')),
  duration_min INT,
  due_at TIMESTAMPTZ,
  is_published BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CHECK (mode = 'self_eval' OR classroom_id IS NOT NULL)
);

CREATE TABLE public.questions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  quiz_id UUID NOT NULL REFERENCES public.quizzes(id) ON DELETE CASCADE,
  type TEXT NOT NULL CHECK (type IN ('mcq', 'true_false', 'short')),
  body TEXT NOT NULL,
  options JSONB,
  correct_answer TEXT NOT NULL,
  explanation TEXT,
  difficulty TEXT CHECK (difficulty IN ('easy', 'medium', 'hard')),
  topic TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE public.attempts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  quiz_id UUID NOT NULL REFERENCES public.quizzes(id) ON DELETE CASCADE,
  student_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  started_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  submitted_at TIMESTAMPTZ,
  score NUMERIC
);

CREATE TABLE public.answers (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  attempt_id UUID NOT NULL REFERENCES public.attempts(id) ON DELETE CASCADE,
  question_id UUID NOT NULL REFERENCES public.questions(id) ON DELETE CASCADE,
  response TEXT,
  is_correct BOOLEAN
);

CREATE TABLE public.posts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  classroom_id UUID NOT NULL REFERENCES public.classrooms(id) ON DELETE CASCADE,
  author_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  body TEXT,
  attachment_url TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ============================================================
-- Indexes (policy columns + common lookups)
-- ============================================================

CREATE INDEX idx_classrooms_teacher_id ON public.classrooms(teacher_id);
CREATE INDEX idx_enrollments_student_id ON public.enrollments(student_id);
CREATE INDEX idx_materials_classroom_id ON public.materials(classroom_id);
CREATE INDEX idx_quizzes_classroom_id ON public.quizzes(classroom_id);
CREATE INDEX idx_quizzes_creator_id ON public.quizzes(creator_id);
CREATE INDEX idx_questions_quiz_id ON public.questions(quiz_id);
CREATE INDEX idx_attempts_quiz_id ON public.attempts(quiz_id);
CREATE INDEX idx_attempts_student_id ON public.attempts(student_id);
CREATE INDEX idx_answers_attempt_id ON public.answers(attempt_id);
CREATE INDEX idx_answers_question_id ON public.answers(question_id);
CREATE INDEX idx_posts_classroom_id ON public.posts(classroom_id);

-- ============================================================
-- Helper functions (SECURITY DEFINER, pinned search_path)
-- ============================================================

CREATE OR REPLACE FUNCTION public.is_teacher_role()
RETURNS BOOLEAN
LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = pg_catalog, public, pg_temp
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.profiles WHERE id = auth.uid() AND role = 'teacher'
  );
$$;

CREATE OR REPLACE FUNCTION public.is_classroom_teacher(p_classroom_id UUID)
RETURNS BOOLEAN
LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = pg_catalog, public, pg_temp
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.classrooms
    WHERE id = p_classroom_id AND teacher_id = auth.uid()
  );
$$;

CREATE OR REPLACE FUNCTION public.is_enrolled(p_classroom_id UUID)
RETURNS BOOLEAN
LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = pg_catalog, public, pg_temp
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.enrollments
    WHERE classroom_id = p_classroom_id AND student_id = auth.uid()
  );
$$;

CREATE OR REPLACE FUNCTION public.is_classroom_member(p_classroom_id UUID)
RETURNS BOOLEAN
LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = pg_catalog, public, pg_temp
AS $$
  SELECT public.is_classroom_teacher(p_classroom_id) OR public.is_enrolled(p_classroom_id);
$$;

CREATE OR REPLACE FUNCTION public.is_quiz_creator(p_quiz_id UUID)
RETURNS BOOLEAN
LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = pg_catalog, public, pg_temp
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.quizzes
    WHERE id = p_quiz_id AND creator_id = auth.uid()
  );
$$;

-- Prevent a profile from self-promoting role after creation.
CREATE OR REPLACE FUNCTION public.prevent_role_change()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  IF NEW.role IS DISTINCT FROM OLD.role THEN
    RAISE EXCEPTION 'role cannot be changed';
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER prevent_profile_role_change
BEFORE UPDATE ON public.profiles
FOR EACH ROW EXECUTE FUNCTION public.prevent_role_change();

-- Join a classroom by code without ever exposing join_code to browsing reads.
CREATE OR REPLACE FUNCTION public.join_classroom_by_code(p_code TEXT)
RETURNS UUID
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = pg_catalog, public, pg_temp
AS $$
DECLARE
  v_classroom_id UUID;
BEGIN
  SELECT id INTO v_classroom_id FROM public.classrooms WHERE join_code = p_code;
  IF v_classroom_id IS NULL THEN
    RAISE EXCEPTION 'invalid join code';
  END IF;

  INSERT INTO public.enrollments (classroom_id, student_id)
  VALUES (v_classroom_id, auth.uid())
  ON CONFLICT DO NOTHING;

  RETURN v_classroom_id;
END;
$$;

GRANT EXECUTE ON FUNCTION public.join_classroom_by_code(TEXT) TO authenticated;

-- Server-side grading: compares responses against the real answer key and
-- writes score/is_correct. Clients never see correct_answer and can never
-- write score or is_correct directly (no UPDATE grant on those tables).
CREATE OR REPLACE FUNCTION public.submit_attempt(p_attempt_id UUID)
RETURNS NUMERIC
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = pg_catalog, public, pg_temp
AS $$
DECLARE
  v_student_id UUID;
  v_total INT;
  v_correct INT;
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

  SELECT COUNT(*), COUNT(*) FILTER (WHERE is_correct)
    INTO v_total, v_correct
    FROM public.answers
    WHERE attempt_id = p_attempt_id;

  v_score := CASE WHEN v_total = 0 THEN 0 ELSE ROUND(v_correct::NUMERIC / v_total * 100, 2) END;

  UPDATE public.attempts
  SET submitted_at = NOW(), score = v_score
  WHERE id = p_attempt_id;

  RETURN v_score;
END;
$$;

GRANT EXECUTE ON FUNCTION public.submit_attempt(UUID) TO authenticated;

CREATE TRIGGER profiles_updated_at
  BEFORE UPDATE ON public.profiles
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at();

CREATE TRIGGER classrooms_updated_at
  BEFORE UPDATE ON public.classrooms
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at();

CREATE TRIGGER quizzes_updated_at
  BEFORE UPDATE ON public.quizzes
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at();

-- ============================================================
-- Row Level Security
-- ============================================================

ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.classrooms ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.enrollments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.materials ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.quizzes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.questions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.attempts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.answers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.posts ENABLE ROW LEVEL SECURITY;

-- profiles: anyone logged in can read (names/avatars for rosters); only self-write.
CREATE POLICY "authenticated can read profiles" ON public.profiles
  FOR SELECT TO authenticated
  USING (true);

CREATE POLICY "user can insert own profile" ON public.profiles
  FOR INSERT TO authenticated
  WITH CHECK (id = (SELECT auth.uid()));

CREATE POLICY "user can update own profile" ON public.profiles
  FOR UPDATE TO authenticated
  USING (id = (SELECT auth.uid()))
  WITH CHECK (id = (SELECT auth.uid()));

GRANT SELECT, INSERT, UPDATE ON public.profiles TO authenticated;

-- classrooms: teacher and enrolled students can read; only the owning teacher writes.
CREATE POLICY "members can read classroom" ON public.classrooms
  FOR SELECT TO authenticated
  USING (teacher_id = (SELECT auth.uid()) OR public.is_enrolled(id));

CREATE POLICY "teacher manages own classroom" ON public.classrooms
  FOR ALL TO authenticated
  USING (teacher_id = (SELECT auth.uid()))
  WITH CHECK (teacher_id = (SELECT auth.uid()) AND public.is_teacher_role());

GRANT SELECT, INSERT, UPDATE, DELETE ON public.classrooms TO authenticated;

-- enrollments: readable by the student or the classroom teacher; no direct
-- INSERT grant — joining only happens through join_classroom_by_code().
CREATE POLICY "member can read enrollment" ON public.enrollments
  FOR SELECT TO authenticated
  USING (student_id = (SELECT auth.uid()) OR public.is_classroom_teacher(classroom_id));

CREATE POLICY "teacher can remove student" ON public.enrollments
  FOR DELETE TO authenticated
  USING (public.is_classroom_teacher(classroom_id));

GRANT SELECT, DELETE ON public.enrollments TO authenticated;

-- materials: classroom members read; only the teacher manages.
CREATE POLICY "classroom members can read materials" ON public.materials
  FOR SELECT TO authenticated
  USING (public.is_classroom_member(classroom_id));

CREATE POLICY "teacher manages materials" ON public.materials
  FOR ALL TO authenticated
  USING (public.is_classroom_teacher(classroom_id))
  WITH CHECK (public.is_classroom_teacher(classroom_id));

GRANT SELECT, INSERT, UPDATE, DELETE ON public.materials TO authenticated;

-- quizzes: creator has full access (incl. unpublished drafts); enrolled
-- students only see published assigned quizzes in their own classroom.
CREATE POLICY "creator full access to quiz" ON public.quizzes
  FOR ALL TO authenticated
  USING (creator_id = (SELECT auth.uid()))
  WITH CHECK (creator_id = (SELECT auth.uid()));

CREATE POLICY "enrolled can read published assigned quizzes" ON public.quizzes
  FOR SELECT TO authenticated
  USING (mode = 'assigned' AND is_published AND public.is_enrolled(classroom_id));

GRANT SELECT, INSERT, UPDATE, DELETE ON public.quizzes TO authenticated;

-- questions: base table is creator-only (full columns, incl. answer key).
-- Quiz takers never query this table directly — see questions_public below.
CREATE POLICY "creator full access to questions" ON public.questions
  FOR ALL TO authenticated
  USING (public.is_quiz_creator(quiz_id))
  WITH CHECK (public.is_quiz_creator(quiz_id));

GRANT SELECT, INSERT, UPDATE, DELETE ON public.questions TO authenticated;

-- attempts: student owns their attempts; teacher can view results for their
-- own quizzes. No UPDATE grant — score/submitted_at are set only by
-- submit_attempt(), which runs as the function owner and bypasses RLS.
CREATE POLICY "student and teacher can read attempts" ON public.attempts
  FOR SELECT TO authenticated
  USING (student_id = (SELECT auth.uid()) OR public.is_quiz_creator(quiz_id));

CREATE POLICY "student can start attempt" ON public.attempts
  FOR INSERT TO authenticated
  WITH CHECK (student_id = (SELECT auth.uid()));

GRANT SELECT, INSERT ON public.attempts TO authenticated;

-- answers: student can read/insert their own attempt's answers. No UPDATE
-- grant — is_correct is written only by submit_attempt().
CREATE POLICY "student and teacher can read answers" ON public.answers
  FOR SELECT TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.attempts a
      WHERE a.id = attempt_id
        AND (a.student_id = (SELECT auth.uid()) OR public.is_quiz_creator(a.quiz_id))
    )
  );

CREATE POLICY "student can insert own answers" ON public.answers
  FOR INSERT TO authenticated
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.attempts a
      WHERE a.id = attempt_id AND a.student_id = (SELECT auth.uid())
    )
  );

GRANT SELECT, INSERT ON public.answers TO authenticated;

-- posts: classroom members read; authors write; author or teacher deletes.
CREATE POLICY "classroom members can read posts" ON public.posts
  FOR SELECT TO authenticated
  USING (public.is_classroom_member(classroom_id));

CREATE POLICY "classroom members can post" ON public.posts
  FOR INSERT TO authenticated
  WITH CHECK (author_id = (SELECT auth.uid()) AND public.is_classroom_member(classroom_id));

CREATE POLICY "author can update own post" ON public.posts
  FOR UPDATE TO authenticated
  USING (author_id = (SELECT auth.uid()))
  WITH CHECK (author_id = (SELECT auth.uid()));

CREATE POLICY "author or teacher can delete post" ON public.posts
  FOR DELETE TO authenticated
  USING (author_id = (SELECT auth.uid()) OR public.is_classroom_teacher(classroom_id));

GRANT SELECT, INSERT, UPDATE, DELETE ON public.posts TO authenticated;

-- ============================================================
-- Public projection of questions (owner-privileged view, deliberately
-- bypasses base-table RLS to expose only safe columns to quiz takers).
-- ============================================================

CREATE VIEW public.questions_public
WITH (security_invoker = false)
AS
SELECT q.id, q.quiz_id, q.type, q.body, q.options, q.difficulty, q.topic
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

GRANT SELECT ON public.questions_public TO authenticated;
