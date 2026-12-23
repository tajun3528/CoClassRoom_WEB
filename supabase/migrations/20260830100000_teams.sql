-- Project teams: a teacher (or CR) can split a classroom's students into
-- multiple named teams, each with its own task/project description.
CREATE TABLE public.teams (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  classroom_id UUID NOT NULL REFERENCES public.classrooms(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  task_title TEXT,
  task_description TEXT,
  created_by UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_teams_classroom_id ON public.teams(classroom_id);

CREATE TRIGGER teams_updated_at
  BEFORE UPDATE ON public.teams
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at();

-- classroom_id is denormalized from teams onto team_members so a single
-- UNIQUE constraint can enforce "one team per student per classroom"
-- without a subquery, and so RLS here doesn't need to join back to teams.
CREATE TABLE public.team_members (
  team_id UUID NOT NULL REFERENCES public.teams(id) ON DELETE CASCADE,
  classroom_id UUID NOT NULL REFERENCES public.classrooms(id) ON DELETE CASCADE,
  student_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  added_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (team_id, student_id),
  UNIQUE (classroom_id, student_id)
);

CREATE INDEX idx_team_members_classroom_id ON public.team_members(classroom_id);
CREATE INDEX idx_team_members_student_id ON public.team_members(student_id);

ALTER TABLE public.teams ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.team_members ENABLE ROW LEVEL SECURITY;

-- Everyone in the classroom can see the teams and rosters (so a student
-- knows their team and task); only teacher/co-teacher or a CR can manage
-- them. Both predicates below are cross-table (classroom_teachers /
-- enrollments), so this doesn't hit the self-referential RLS+RETURNING bug
-- documented in the quizzes migrations.
CREATE POLICY "classroom members can read teams" ON public.teams
  FOR SELECT TO authenticated
  USING (public.is_classroom_member(classroom_id));

CREATE POLICY "teacher or cr manages teams" ON public.teams
  FOR ALL TO authenticated
  USING (public.is_classroom_teacher(classroom_id) OR public.is_class_representative(classroom_id))
  WITH CHECK (public.is_classroom_teacher(classroom_id) OR public.is_class_representative(classroom_id));

GRANT SELECT, INSERT, UPDATE, DELETE ON public.teams TO authenticated;

CREATE POLICY "classroom members can read team members" ON public.team_members
  FOR SELECT TO authenticated
  USING (public.is_classroom_member(classroom_id));

CREATE POLICY "teacher or cr manages team members" ON public.team_members
  FOR ALL TO authenticated
  USING (public.is_classroom_teacher(classroom_id) OR public.is_class_representative(classroom_id))
  WITH CHECK (public.is_classroom_teacher(classroom_id) OR public.is_class_representative(classroom_id));

GRANT SELECT, INSERT, DELETE ON public.team_members TO authenticated;
