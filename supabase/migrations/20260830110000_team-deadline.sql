-- Deadline for a team's project/task. No RLS change needed — the existing
-- "teacher or cr manages teams" ALL policy already covers this column.
ALTER TABLE public.teams ADD COLUMN due_at TIMESTAMPTZ;
