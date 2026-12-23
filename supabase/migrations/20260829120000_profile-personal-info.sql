-- Optional personal-info fields for the profile screen. No RLS change
-- needed — the existing "user can update own profile" policy already
-- covers any column on this row.
ALTER TABLE public.profiles ADD COLUMN phone TEXT;
ALTER TABLE public.profiles ADD COLUMN bio TEXT;
