-- Attachments for both chat surfaces. A message is now valid with a body,
-- a file, or both — never neither.
ALTER TABLE public.classroom_messages ALTER COLUMN body DROP NOT NULL;
ALTER TABLE public.classroom_messages ADD COLUMN file_key TEXT;
ALTER TABLE public.classroom_messages ADD COLUMN file_name TEXT;
ALTER TABLE public.classroom_messages ADD COLUMN content_type TEXT;
ALTER TABLE public.classroom_messages ADD CONSTRAINT classroom_messages_body_or_file
  CHECK (body IS NOT NULL OR file_key IS NOT NULL);

ALTER TABLE public.direct_messages ALTER COLUMN body DROP NOT NULL;
ALTER TABLE public.direct_messages ADD COLUMN file_key TEXT;
ALTER TABLE public.direct_messages ADD COLUMN file_name TEXT;
ALTER TABLE public.direct_messages ADD COLUMN content_type TEXT;
ALTER TABLE public.direct_messages ADD CONSTRAINT direct_messages_body_or_file
  CHECK (body IS NOT NULL OR file_key IS NOT NULL);

-- chat-attachments: private bucket, two path shapes:
--   classroom/<classroom_id>/<sender_id>/<filename>  (group chat)
--   dm/<sender_id>/<recipient_id>/<filename>          (1:1 chat)
-- Readable by classroom members (classroom case) or either participant
-- (dm case); writable only by the uploader into their own slot.
CREATE POLICY storage_chat_attachments_select ON storage.objects
  FOR SELECT TO authenticated
  USING (
    bucket_id = 'chat-attachments'
    AND (
      (
        (storage.foldername(name))[1] = 'classroom'
        AND public.is_classroom_member(((storage.foldername(name))[2])::uuid)
      )
      OR (
        (storage.foldername(name))[1] = 'dm'
        AND (
          (storage.foldername(name))[2] = (SELECT auth.jwt() ->> 'sub')
          OR (storage.foldername(name))[3] = (SELECT auth.jwt() ->> 'sub')
        )
      )
    )
  );

CREATE POLICY storage_chat_attachments_insert ON storage.objects
  FOR INSERT TO authenticated
  WITH CHECK (
    bucket_id = 'chat-attachments'
    AND owner_id = (SELECT auth.jwt() ->> 'sub')
    AND (
      (
        (storage.foldername(name))[1] = 'classroom'
        AND (storage.foldername(name))[3] = (SELECT auth.jwt() ->> 'sub')
        AND public.is_classroom_member(((storage.foldername(name))[2])::uuid)
      )
      OR (
        (storage.foldername(name))[1] = 'dm'
        AND (storage.foldername(name))[2] = (SELECT auth.jwt() ->> 'sub')
        AND public.share_classroom(((storage.foldername(name))[3])::uuid)
      )
    )
  );
