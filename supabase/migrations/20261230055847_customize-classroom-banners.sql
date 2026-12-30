-- Teachers can pick their class banner's drawing and color, like Google
-- Classroom's "Customize". NULL means automatic: the app picks the drawing
-- from the title and subject, and the color from the classroom id.
ALTER TABLE public.classrooms
  ADD COLUMN banner_theme TEXT
    CHECK (banner_theme IN ('science', 'math', 'language', 'computer', 'social', 'arts', 'general')),
  ADD COLUMN banner_color TEXT
    CHECK (banner_color ~ '^#[0-9A-Fa-f]{6}$');

-- Only the owner may UPDATE classrooms directly, and that policy also covers
-- the title and join code. Co-teachers change the banner through this
-- function instead, which sets nothing else.
CREATE FUNCTION public.set_classroom_banner(p_classroom_id UUID, p_theme TEXT, p_color TEXT)
RETURNS public.classrooms
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public, pg_temp
AS $$
DECLARE
  updated public.classrooms;
BEGIN
  IF NOT public.is_classroom_teacher(p_classroom_id) THEN
    RAISE EXCEPTION 'Only this class''s teachers can customize it.' USING ERRCODE = '42501';
  END IF;

  UPDATE public.classrooms
  SET banner_theme = p_theme, banner_color = p_color
  WHERE id = p_classroom_id
  RETURNING * INTO updated;

  RETURN updated;
END;
$$;

REVOKE EXECUTE ON FUNCTION public.set_classroom_banner(UUID, TEXT, TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.set_classroom_banner(UUID, TEXT, TEXT) TO authenticated;
