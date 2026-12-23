-- The trigger runs as the inserting teacher (authenticated role), which has
-- no INSERT grant on classroom_teachers (only the add_co_teacher_by_email
-- RPC does, deliberately) — so the very first insert into classroom_teachers
-- for a brand-new classroom was rejected by RLS. Needs SECURITY DEFINER like
-- every other cross-table helper in this schema.
CREATE OR REPLACE FUNCTION public.add_owner_as_classroom_teacher()
RETURNS TRIGGER
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = pg_catalog, public, pg_temp
AS $$
BEGIN
  INSERT INTO public.classroom_teachers (classroom_id, teacher_id)
  VALUES (NEW.id, NEW.teacher_id)
  ON CONFLICT DO NOTHING;
  RETURN NEW;
END;
$$;
