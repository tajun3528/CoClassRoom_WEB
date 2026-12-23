-- Assignments: Classwork items separate from quizzes — a teacher posts
-- instructions + due date, students submit free-text and/or an attached
-- file, and the teacher grades with a numeric score + feedback.
-- Same self-referential-RLS lesson as quizzes: the assignments table's own
-- policy inlines creator_id/is_classroom_teacher directly rather than
-- calling a function that queries assignments from assignments' own policy.
-- can_manage_assignment() is safe to use from OTHER tables' policies
-- (assignment_submissions, storage) since that's a cross-table call.

CREATE TABLE public.assignments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  classroom_id UUID NOT NULL REFERENCES public.classrooms(id) ON DELETE CASCADE,
  creator_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  instructions TEXT,
  points INT NOT NULL DEFAULT 100 CHECK (points > 0),
  due_at TIMESTAMPTZ,
  is_published BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_assignments_classroom_id ON public.assignments(classroom_id);
CREATE INDEX idx_assignments_creator_id ON public.assignments(creator_id);

CREATE TABLE public.assignment_submissions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  assignment_id UUID NOT NULL REFERENCES public.assignments(id) ON DELETE CASCADE,
  student_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  text_response TEXT,
  file_url TEXT,
  file_key TEXT,
  submitted_at TIMESTAMPTZ,
  grade NUMERIC,
  feedback TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (assignment_id, student_id)
);

CREATE INDEX idx_assignment_submissions_assignment_id ON public.assignment_submissions(assignment_id);
CREATE INDEX idx_assignment_submissions_student_id ON public.assignment_submissions(student_id);

CREATE TRIGGER assignments_updated_at
  BEFORE UPDATE ON public.assignments
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at();

CREATE TRIGGER assignment_submissions_updated_at
  BEFORE UPDATE ON public.assignment_submissions
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at();

-- Cross-table helper (assignment_submissions/storage policies query
-- assignments, a different table — safe). Never call this from assignments'
-- own policy.
CREATE OR REPLACE FUNCTION public.can_manage_assignment(p_assignment_id UUID)
RETURNS BOOLEAN
LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = pg_catalog, public, pg_temp
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.assignments a
    WHERE a.id = p_assignment_id
      AND (a.creator_id = auth.uid() OR public.is_classroom_teacher(a.classroom_id))
  );
$$;

-- Manually grade one submission. Restricted to the assignment's
-- teacher/co-teachers, and only after the student has actually submitted.
CREATE OR REPLACE FUNCTION public.grade_submission(
  p_submission_id UUID,
  p_grade NUMERIC,
  p_feedback TEXT
)
RETURNS VOID
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = pg_catalog, public, pg_temp
AS $$
DECLARE
  v_assignment_id UUID;
  v_submitted_at TIMESTAMPTZ;
BEGIN
  SELECT assignment_id, submitted_at INTO v_assignment_id, v_submitted_at
    FROM public.assignment_submissions
    WHERE id = p_submission_id;

  IF v_assignment_id IS NULL THEN
    RAISE EXCEPTION 'Submission not found.';
  END IF;

  IF NOT public.can_manage_assignment(v_assignment_id) THEN
    RAISE EXCEPTION 'Only this assignment''s teacher can grade submissions.';
  END IF;

  IF v_submitted_at IS NULL THEN
    RAISE EXCEPTION 'Cannot grade a submission that has not been turned in yet.';
  END IF;

  UPDATE public.assignment_submissions
  SET grade = p_grade, feedback = p_feedback
  WHERE id = p_submission_id;
END;
$$;

GRANT EXECUTE ON FUNCTION public.grade_submission(UUID, NUMERIC, TEXT) TO authenticated;

-- ============================================================
-- Row Level Security
-- ============================================================

ALTER TABLE public.assignments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.assignment_submissions ENABLE ROW LEVEL SECURITY;

-- assignments: creator/co-teacher has full access (incl. unpublished
-- drafts); enrolled students only see published assignments in their
-- classroom. Predicate inlined per the self-referential RLS lesson above.
CREATE POLICY "creator or co-teacher full access to assignment" ON public.assignments
  FOR ALL TO authenticated
  USING (
    creator_id = (SELECT auth.uid())
    OR public.is_classroom_teacher(classroom_id)
  )
  WITH CHECK (
    creator_id = (SELECT auth.uid())
    OR public.is_classroom_teacher(classroom_id)
  );

CREATE POLICY "enrolled can read published assignments" ON public.assignments
  FOR SELECT TO authenticated
  USING (is_published AND public.is_enrolled(classroom_id));

GRANT SELECT, INSERT, UPDATE, DELETE ON public.assignments TO authenticated;

-- assignment_submissions: student reads/writes only their own row; teacher
-- reads all submissions for assignments they manage. A student can never
-- set/change grade or feedback directly (WITH CHECK forces both NULL on any
-- client-authored insert/update) — grading only happens through
-- grade_submission(), which runs as the function owner.
CREATE POLICY "student and teacher can read submissions" ON public.assignment_submissions
  FOR SELECT TO authenticated
  USING (
    student_id = (SELECT auth.uid())
    OR public.can_manage_assignment(assignment_id)
  );

CREATE POLICY "student can submit own work" ON public.assignment_submissions
  FOR INSERT TO authenticated
  WITH CHECK (
    student_id = (SELECT auth.uid())
    AND grade IS NULL
    AND feedback IS NULL
  );

CREATE POLICY "student can update own ungraded submission" ON public.assignment_submissions
  FOR UPDATE TO authenticated
  USING (student_id = (SELECT auth.uid()) AND grade IS NULL)
  WITH CHECK (student_id = (SELECT auth.uid()) AND grade IS NULL AND feedback IS NULL);

GRANT SELECT, INSERT, UPDATE ON public.assignment_submissions TO authenticated;
