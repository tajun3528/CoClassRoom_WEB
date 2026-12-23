-- Notification history, logged alongside every push send (see
-- ClassroomRepository.notifyClassroom) so the in-app Notifications screen
-- has something to list — FCM itself is fire-and-forget with no history.
CREATE TABLE public.notifications (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  classroom_id UUID NOT NULL REFERENCES public.classrooms(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  body TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_notifications_classroom_id ON public.notifications(classroom_id);

ALTER TABLE public.notifications ENABLE ROW LEVEL SECURITY;

CREATE POLICY "classroom members can read notifications" ON public.notifications
  FOR SELECT TO authenticated
  USING (public.is_classroom_member(classroom_id));

CREATE POLICY "teacher can post notifications" ON public.notifications
  FOR INSERT TO authenticated
  WITH CHECK (public.is_classroom_teacher(classroom_id));

GRANT SELECT, INSERT ON public.notifications TO authenticated;
