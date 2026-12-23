"use client";

import { useQuery } from "@tanstack/react-query";
import { useMemo } from "react";
import { useSession } from "@/components/auth";
import { ChatPanel } from "@/components/chat";
import { listClassroomMessages, sendClassroomMessage } from "@/lib/api/chat";
import { useInvalidate } from "@/lib/hooks";
import { CHAT_POLL_MS, qk, useCoTeachers, useStudents } from "@/lib/queries";

export function ClassroomChatTab({ classroomId }: { classroomId: string }) {
  const { profile } = useSession();
  const messages = useQuery({
    queryKey: qk.classroomMessages(classroomId),
    queryFn: () => listClassroomMessages(classroomId),
    refetchInterval: CHAT_POLL_MS,
  });
  const teachers = useCoTeachers(classroomId);
  const students = useStudents(classroomId);
  const invalidate = useInvalidate();

  const namesById = useMemo(
    () =>
      new Map([
        ...(teachers.data ?? []).map((p) => [p.id, p.name] as const),
        ...(students.data ?? []).map((s) => [s.profile.id, s.profile.name] as const),
      ]),
    [teachers.data, students.data],
  );

  async function send(body: string | null, file: File | null) {
    await sendClassroomMessage(classroomId, profile.id, body, file);
    void invalidate(qk.classroomMessages(classroomId));
  }

  return (
    <ChatPanel
      messages={messages.data}
      error={messages.error}
      myId={profile.id}
      namesById={namesById}
      onSend={send}
    />
  );
}
