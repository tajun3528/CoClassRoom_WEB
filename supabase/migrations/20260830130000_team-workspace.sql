-- Team workspace: reference material, a team-scoped chat, and a single
-- report submission per team. Anyone who is *actually a member of that
-- team* gets student-level access (chat + submit) — including a CR, who is
-- still a regular student and gets no extra powers here just because they
-- can also manage teams at the classroom level.

-- Project material attached directly to the team (mirrors assignments'
-- file_key/file_name — reuses the same 'materials' bucket/path convention,
-- so no new storage policy is needed; classroom members can already read
-- that bucket, and reading a team's own row already requires classroom
-- membership).
ALTER TABLE public.teams ADD COLUMN file_key TEXT;
ALTER TABLE public.teams ADD COLUMN file_name TEXT;

-- Cross-table helper (queries team_members, not teams/team_messages/
-- team_submissions themselves) — safe to use from any of those tables'
-- policies without hitting the self-referential RLS+RETURNING bug.
CREATE OR REPLACE FUNCTION public.is_team_member(p_team_id UUID)
RETURNS BOOLEAN
LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = pg_catalog, public, pg_temp
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.team_members
    WHERE team_id = p_team_id AND student_id = auth.uid()
  );
$$;

-- Cross-table helper (queries teams, a different table) — "can manage this
-- team's classroom-side settings", i.e. its owning classroom's teacher or
-- co-teacher, or the classroom's CR. Used for grading/oversight checks
-- below, not for the plain chat/submit path (that's is_team_member).
CREATE OR REPLACE FUNCTION public.can_manage_team(p_team_id UUID)
RETURNS BOOLEAN
LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = pg_catalog, public, pg_temp
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.teams t
    WHERE t.id = p_team_id
      AND (public.is_classroom_teacher(t.classroom_id) OR public.is_class_representative(t.classroom_id))
  );
$$;

-- ============================================================
-- Team chat
-- ============================================================
CREATE TABLE public.team_messages (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  team_id UUID NOT NULL REFERENCES public.teams(id) ON DELETE CASCADE,
  classroom_id UUID NOT NULL REFERENCES public.classrooms(id) ON DELETE CASCADE,
  sender_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  body TEXT,
  file_key TEXT,
  file_name TEXT,
  content_type TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CHECK (body IS NOT NULL OR file_key IS NOT NULL)
);

CREATE INDEX idx_team_messages_team_id ON public.team_messages(team_id);

ALTER TABLE public.team_messages ENABLE ROW LEVEL SECURITY;

-- Team members chat privately; the classroom teacher/co-teacher can read
-- (not write) for oversight, matching the "teacher can see everything"
-- expectation set by the rest of the app.
CREATE POLICY "team members or teacher can read team chat" ON public.team_messages
  FOR SELECT TO authenticated
  USING (public.is_team_member(team_id) OR public.is_classroom_teacher(classroom_id));

CREATE POLICY "team members can send team chat" ON public.team_messages
  FOR INSERT TO authenticated
  WITH CHECK (sender_id = (SELECT auth.uid()) AND public.is_team_member(team_id));

GRANT SELECT, INSERT ON public.team_messages TO authenticated;

-- Team chat attachments reuse the existing chat-attachments bucket with a
-- third path shape: team/<team_id>/<sender_id>/<filename>.
CREATE POLICY storage_team_chat_attachments_select ON storage.objects
  FOR SELECT TO authenticated
  USING (
    bucket_id = 'chat-attachments'
    AND (storage.foldername(name))[1] = 'team'
    AND (
      public.is_team_member(((storage.foldername(name))[2])::uuid)
      OR public.is_classroom_teacher(
        (SELECT t.classroom_id FROM public.teams t WHERE t.id = ((storage.foldername(name))[2])::uuid)
      )
    )
  );

CREATE POLICY storage_team_chat_attachments_insert ON storage.objects
  FOR INSERT TO authenticated
  WITH CHECK (
    bucket_id = 'chat-attachments'
    AND (storage.foldername(name))[1] = 'team'
    AND owner_id = (SELECT auth.jwt() ->> 'sub')
    AND (storage.foldername(name))[3] = (SELECT auth.jwt() ->> 'sub')
    AND public.is_team_member(((storage.foldername(name))[2])::uuid)
  );

-- ============================================================
-- Team report submission — one row per team, resubmittable until graded,
-- same "student can never write their own grade" shape as assignments.
-- ============================================================
CREATE TABLE public.team_submissions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  team_id UUID NOT NULL UNIQUE REFERENCES public.teams(id) ON DELETE CASCADE,
  classroom_id UUID NOT NULL REFERENCES public.classrooms(id) ON DELETE CASCADE,
  submitted_by UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  text_response TEXT,
  file_key TEXT,
  file_name TEXT,
  submitted_at TIMESTAMPTZ,
  grade NUMERIC,
  feedback TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CHECK (text_response IS NOT NULL OR file_key IS NOT NULL)
);

CREATE TRIGGER team_submissions_updated_at
  BEFORE UPDATE ON public.team_submissions
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at();

ALTER TABLE public.team_submissions ENABLE ROW LEVEL SECURITY;

CREATE POLICY "team or manager can read team submission" ON public.team_submissions
  FOR SELECT TO authenticated
  USING (public.is_team_member(team_id) OR public.can_manage_team(team_id));

CREATE POLICY "team member can submit report" ON public.team_submissions
  FOR INSERT TO authenticated
  WITH CHECK (
    submitted_by = (SELECT auth.uid())
    AND public.is_team_member(team_id)
    AND grade IS NULL
    AND feedback IS NULL
  );

CREATE POLICY "team member can resubmit before grading" ON public.team_submissions
  FOR UPDATE TO authenticated
  USING (public.is_team_member(team_id) AND grade IS NULL)
  WITH CHECK (public.is_team_member(team_id) AND grade IS NULL AND feedback IS NULL);

GRANT SELECT, INSERT, UPDATE ON public.team_submissions TO authenticated;

-- Grading is teacher-only (not CR) — consistent with grade_submission for
-- assignments: CR can help organize/manage, but never grades.
CREATE OR REPLACE FUNCTION public.grade_team_submission(
  p_submission_id UUID,
  p_grade NUMERIC,
  p_feedback TEXT
)
RETURNS VOID
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = pg_catalog, public, pg_temp
AS $$
DECLARE
  v_classroom_id UUID;
  v_submitted_at TIMESTAMPTZ;
BEGIN
  SELECT classroom_id, submitted_at INTO v_classroom_id, v_submitted_at
    FROM public.team_submissions
    WHERE id = p_submission_id;

  IF v_classroom_id IS NULL THEN
    RAISE EXCEPTION 'Submission not found.';
  END IF;

  IF NOT public.is_classroom_teacher(v_classroom_id) THEN
    RAISE EXCEPTION 'Only this classroom''s teacher can grade a team submission.';
  END IF;

  IF v_submitted_at IS NULL THEN
    RAISE EXCEPTION 'Cannot grade a submission that has not been turned in yet.';
  END IF;

  UPDATE public.team_submissions SET grade = p_grade, feedback = p_feedback WHERE id = p_submission_id;
END;
$$;

GRANT EXECUTE ON FUNCTION public.grade_team_submission(UUID, NUMERIC, TEXT) TO authenticated;

-- team-submissions: private bucket, path <team_id>/<filename>. Readable by
-- team members or the classroom's teacher/CR; writable only by a team
-- member (into their own team's slot).
CREATE POLICY storage_team_submissions_select ON storage.objects
  FOR SELECT TO authenticated
  USING (
    bucket_id = 'team-submissions'
    AND (
      public.is_team_member(((storage.foldername(name))[1])::uuid)
      OR public.can_manage_team(((storage.foldername(name))[1])::uuid)
    )
  );

CREATE POLICY storage_team_submissions_insert ON storage.objects
  FOR INSERT TO authenticated
  WITH CHECK (
    bucket_id = 'team-submissions'
    AND owner_id = (SELECT auth.jwt() ->> 'sub')
    AND public.is_team_member(((storage.foldername(name))[1])::uuid)
  );
