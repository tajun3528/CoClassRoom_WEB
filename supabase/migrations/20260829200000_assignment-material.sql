-- Optional reference material attached directly to an assignment (distinct
-- from the classroom-wide Materials tab). Stored in the same 'materials'
-- bucket/path convention (<classroom_id>/<file>), so no new bucket or
-- storage policy is needed. No RLS change needed on the assignments table
-- either — its existing policies already cover the whole row, and there's
-- no answer-key-style column here that needs hiding.
ALTER TABLE public.assignments ADD COLUMN file_key TEXT;
ALTER TABLE public.assignments ADD COLUMN file_name TEXT;
