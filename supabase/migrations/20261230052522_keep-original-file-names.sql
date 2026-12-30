-- Storage keys only keep letters, digits and ._()- , so a material or an
-- assignment submission named "Pendulum notes.pdf" came back as
-- "Pendulum_notes.pdf" (and non-Latin names as underscores only). Store the
-- name as uploaded, like assignments, teams, team submissions and chat
-- attachments already do. Older rows stay NULL; the app falls back to the
-- name in the key for them.
ALTER TABLE public.materials ADD COLUMN file_name TEXT;
ALTER TABLE public.assignment_submissions ADD COLUMN file_name TEXT;
