-- Classroom chat (group, scoped to one classroom) and direct messages
-- (1:1, between two people who share a classroom). Both are plain
-- REST-polled tables for now — no realtime/Socket.IO wiring yet.

CREATE TABLE public.classroom_messages (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  classroom_id UUID NOT NULL REFERENCES public.classrooms(id) ON DELETE CASCADE,
  sender_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  body TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_classroom_messages_classroom_id ON public.classroom_messages(classroom_id);

ALTER TABLE public.classroom_messages ENABLE ROW LEVEL SECURITY;

CREATE POLICY "classroom members can read classroom chat" ON public.classroom_messages
  FOR SELECT TO authenticated
  USING (public.is_classroom_member(classroom_id));

CREATE POLICY "classroom members can send classroom chat" ON public.classroom_messages
  FOR INSERT TO authenticated
  WITH CHECK (sender_id = (SELECT auth.uid()) AND public.is_classroom_member(classroom_id));

CREATE POLICY "sender or teacher can delete classroom chat message" ON public.classroom_messages
  FOR DELETE TO authenticated
  USING (sender_id = (SELECT auth.uid()) OR public.is_classroom_teacher(classroom_id));

GRANT SELECT, INSERT, DELETE ON public.classroom_messages TO authenticated;

-- Whether the caller shares a classroom with p_other_user_id in any
-- capacity (teacher/co-teacher of a class the other is enrolled in, two
-- co-teachers of the same class, or two classmates) — the gate for who a
-- direct message can be sent to, so DMs can't be used to cold-message an
-- arbitrary stranger even though profiles are broadly readable.
CREATE OR REPLACE FUNCTION public.share_classroom(p_other_user_id UUID)
RETURNS BOOLEAN
LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = pg_catalog, public, pg_temp
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.classroom_teachers ct
    JOIN public.enrollments e ON e.classroom_id = ct.classroom_id
    WHERE ct.teacher_id = p_other_user_id AND e.student_id = auth.uid()
  ) OR EXISTS (
    SELECT 1 FROM public.classroom_teachers ct
    JOIN public.enrollments e ON e.classroom_id = ct.classroom_id
    WHERE ct.teacher_id = auth.uid() AND e.student_id = p_other_user_id
  ) OR EXISTS (
    SELECT 1 FROM public.classroom_teachers ct1
    JOIN public.classroom_teachers ct2 ON ct1.classroom_id = ct2.classroom_id
    WHERE ct1.teacher_id = auth.uid() AND ct2.teacher_id = p_other_user_id
  ) OR EXISTS (
    SELECT 1 FROM public.enrollments e1
    JOIN public.enrollments e2 ON e1.classroom_id = e2.classroom_id
    WHERE e1.student_id = auth.uid() AND e2.student_id = p_other_user_id
  );
$$;

CREATE TABLE public.direct_messages (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  sender_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  recipient_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  body TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CHECK (sender_id != recipient_id)
);

CREATE INDEX idx_direct_messages_sender_id ON public.direct_messages(sender_id);
CREATE INDEX idx_direct_messages_recipient_id ON public.direct_messages(recipient_id);

ALTER TABLE public.direct_messages ENABLE ROW LEVEL SECURITY;

CREATE POLICY "participant can read direct messages" ON public.direct_messages
  FOR SELECT TO authenticated
  USING (sender_id = (SELECT auth.uid()) OR recipient_id = (SELECT auth.uid()));

CREATE POLICY "classmate can send direct message" ON public.direct_messages
  FOR INSERT TO authenticated
  WITH CHECK (
    sender_id = (SELECT auth.uid())
    AND public.share_classroom(recipient_id)
  );

GRANT SELECT, INSERT ON public.direct_messages TO authenticated;
