"use client";

import { useQuery } from "@tanstack/react-query";
import { KeyRound, QrCode, Send, User } from "lucide-react";
import { useState, type FormEvent } from "react";
import { useSession } from "@/components/auth";
import { JoinCodeQrModal } from "@/components/join-code-qr";
import { Avatar, Card, IconButton, QueryView, Spinner } from "@/components/ui";
import { createPost, listPosts, notifyClassroom } from "@/lib/api/classroom";
import { useAction, useInvalidate } from "@/lib/hooks";
import { qk, useClassroom } from "@/lib/queries";
import { classColorFor, fmtDateTime, withAlpha } from "@/lib/utils";

export function StreamTab({ classroomId, canPost }: { classroomId: string; canPost: boolean }) {
  const { profile } = useSession();
  const classroom = useClassroom(classroomId);
  const posts = useQuery({ queryKey: qk.posts(classroomId), queryFn: () => listPosts(classroomId) });
  const color = classColorFor(classroomId);
  const [showQr, setShowQr] = useState(false);
  const [draft, setDraft] = useState("");
  const invalidate = useInvalidate();
  const { pending, run } = useAction();

  const isOwner = profile.role === "teacher" && classroom.data?.teacher_id === profile.id;
  const joinCode = classroom.data?.join_code;

  async function submit(e: FormEvent) {
    e.preventDefault();
    const body = draft.trim();
    if (!body) return;
    const post = await run(() => createPost(classroomId, profile.id, body));
    if (!post) return;
    setDraft("");
    void invalidate(qk.posts(classroomId));
    const title = classroom.data?.title;
    void notifyClassroom(
      classroomId,
      title ? `New post in ${title}` : "New classroom post",
      body.length > 100 ? `${body.slice(0, 100)}…` : body,
    );
  }

  return (
    <div>
      {isOwner && joinCode && (
        <div
          className="flex items-center justify-center gap-2 p-2 font-semibold"
          style={{ backgroundColor: withAlpha(color, 0.08), color }}
        >
          <KeyRound className="size-4" aria-hidden />
          Class code: {joinCode}
          <IconButton label="Show QR code" className="size-8" style={{ color }} onClick={() => setShowQr(true)}>
            <QrCode className="size-4" />
          </IconButton>
        </div>
      )}

      <div className="mx-auto max-w-3xl px-3 pb-28">
        {canPost && (
          <form onSubmit={submit} className="flex items-center gap-3 py-3">
            <Avatar name={profile.name} color={color} solid />
            <textarea
              aria-label="Share something with your class"
              placeholder="Share something with your class..."
              rows={1}
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              className="max-h-32 min-h-11 flex-1 resize-none rounded-lg border border-line bg-white px-4 py-2.5 text-[15px] outline-none field-sizing-content focus:border-brand focus:ring-1 focus:ring-brand"
            />
            <IconButton type="submit" label="Post" tone="filled" disabled={pending}>
              {pending ? <Spinner className="size-4" /> : <Send className="size-4" />}
            </IconButton>
          </form>
        )}

        <QueryView query={posts}>
          {(list) =>
            list.length === 0 ? (
              <p className="py-24 text-center text-ink-muted">No posts yet.</p>
            ) : (
              <div className="space-y-2.5 pt-1">
                {list.map((post) => (
                  <Card key={post.id} className="flex gap-3 p-3.5">
                    <Avatar color={color} size={32}>
                      <User className="size-4" />
                    </Avatar>
                    <div className="min-w-0 flex-1">
                      <time dateTime={post.created_at} className="text-xs text-ink-muted">
                        {fmtDateTime(post.created_at)}
                      </time>
                      <p className="mt-1 break-words whitespace-pre-wrap">{post.body}</p>
                    </div>
                  </Card>
                ))}
              </div>
            )
          }
        </QueryView>
      </div>

      {showQr && joinCode && classroom.data && (
        <JoinCodeQrModal title={classroom.data.title} joinCode={joinCode} onClose={() => setShowQr(false)} />
      )}
    </div>
  );
}
