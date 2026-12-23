import { supabase } from "@/lib/supabase/client";
import type { ClassroomMessage, ConversationSummary, DirectMessage, Profile, TeamMessage } from "@/lib/types";
import { compareIso } from "@/lib/utils";
import { profileNames, signedUrl, unwrap, uploadFile } from "./core";

export interface Attachment {
  fileKey: string;
  fileName: string;
  contentType: string | null;
}

const BUCKET = "chat-attachments";

function attachmentColumns(attachment: Attachment | null) {
  return {
    file_key: attachment?.fileKey ?? null,
    file_name: attachment?.fileName ?? null,
    content_type: attachment?.contentType ?? null,
  };
}

async function uploadAttachment(folder: string, file: File): Promise<Attachment> {
  const fileKey = await uploadFile(BUCKET, `${folder}/${Date.now()}_${file.name}`, file);
  return { fileKey, fileName: file.name, contentType: file.type || null };
}

export const getAttachmentUrl = (fileKey: string) => signedUrl(BUCKET, fileKey);

/**
 * The newest 200 messages, oldest first. Fetching newest-first and reversing
 * keeps a long-running chat from freezing on its oldest page.
 */
export async function listClassroomMessages(classroomId: string): Promise<ClassroomMessage[]> {
  const rows = unwrap(
    await supabase()
      .from("classroom_messages")
      .select("*")
      .eq("classroom_id", classroomId)
      .order("created_at", { ascending: false })
      .limit(200),
  ) as ClassroomMessage[];
  return rows.reverse();
}

export async function sendClassroomMessage(
  classroomId: string,
  senderId: string,
  body: string | null,
  file: File | null,
): Promise<void> {
  const attachment = file ? await uploadAttachment(`classroom/${classroomId}/${senderId}`, file) : null;
  unwrap(
    await supabase()
      .from("classroom_messages")
      .insert([{ classroom_id: classroomId, sender_id: senderId, body, ...attachmentColumns(attachment) }]),
  );
}

export async function listTeamMessages(teamId: string): Promise<TeamMessage[]> {
  const rows = unwrap(
    await supabase()
      .from("team_messages")
      .select("*")
      .eq("team_id", teamId)
      .order("created_at", { ascending: false })
      .limit(200),
  ) as TeamMessage[];
  return rows.reverse();
}

export async function sendTeamMessage(
  teamId: string,
  classroomId: string,
  senderId: string,
  body: string | null,
  file: File | null,
): Promise<void> {
  const attachment = file ? await uploadAttachment(`team/${teamId}/${senderId}`, file) : null;
  unwrap(
    await supabase()
      .from("team_messages")
      .insert([
        { team_id: teamId, classroom_id: classroomId, sender_id: senderId, body, ...attachmentColumns(attachment) },
      ]),
  );
}

/**
 * RLS limits direct_messages to rows the caller sent or received, so the
 * newest 500 of those, filtered to one counterpart, is the conversation.
 */
export async function listConversation(otherUserId: string): Promise<DirectMessage[]> {
  const rows = unwrap(
    await supabase().from("direct_messages").select("*").order("created_at", { ascending: false }).limit(500),
  ) as DirectMessage[];
  return rows.reverse().filter((m) => m.sender_id === otherUserId || m.recipient_id === otherUserId);
}

/** RLS's shared-classroom check is what stops a DM to someone outside the caller's classes. */
export async function sendDirectMessage(
  senderId: string,
  recipientId: string,
  body: string | null,
  file: File | null,
): Promise<void> {
  const attachment = file ? await uploadAttachment(`dm/${senderId}/${recipientId}`, file) : null;
  unwrap(
    await supabase()
      .from("direct_messages")
      .insert([{ sender_id: senderId, recipient_id: recipientId, body, ...attachmentColumns(attachment) }]),
  );
}

/** The inbox: one row per counterpart with their latest message, newest first. */
export async function listConversationSummaries(myUserId: string): Promise<ConversationSummary[]> {
  const messages = unwrap(
    await supabase().from("direct_messages").select("*").order("created_at", { ascending: false }).limit(500),
  ) as DirectMessage[];

  const lastByCounterpart = new Map<string, DirectMessage>();
  for (const m of messages) {
    const counterpart = m.sender_id === myUserId ? m.recipient_id : m.sender_id;
    if (!lastByCounterpart.has(counterpart)) lastByCounterpart.set(counterpart, m);
  }
  if (lastByCounterpart.size === 0) return [];

  const names = await profileNames(lastByCounterpart.keys());
  return [...lastByCounterpart.entries()]
    .map(([otherUserId, lastMessage]) => ({
      otherUserId,
      otherUserName: names.get(otherUserId) ?? "Unknown user",
      lastMessage,
    }))
    .sort((a, b) => compareIso(b.lastMessage.created_at, a.lastMessage.created_at));
}

/** Everyone who shares a classroom with the caller: teachers, co-teachers and classmates. */
export async function listMessageableUsers(classroomIds: string[]): Promise<Profile[]> {
  if (classroomIds.length === 0) return [];
  const teachers = unwrap(
    await supabase().from("classroom_teachers").select("teacher_id").in("classroom_id", classroomIds),
  ) as { teacher_id: string }[];
  const enrollments = unwrap(
    await supabase().from("enrollments").select("student_id").in("classroom_id", classroomIds),
  ) as { student_id: string }[];
  const ids = new Set([...teachers.map((t) => t.teacher_id), ...enrollments.map((e) => e.student_id)]);
  if (ids.size === 0) return [];
  return unwrap(await supabase().from("profiles").select("*").in("id", [...ids])) as Profile[];
}

export async function getProfileName(userId: string): Promise<string | null> {
  return (await profileNames([userId])).get(userId) ?? null;
}
