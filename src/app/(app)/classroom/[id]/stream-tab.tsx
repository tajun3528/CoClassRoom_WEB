"use client";

import { useQuery } from "@tanstack/react-query";
import { KeyRound, Palette, QrCode, Send, User } from "lucide-react";
import { useState, type FormEvent } from "react";
import { useSession } from "@/components/auth";
import { ClassBanner } from "@/components/class-banner";
import { JoinCodeQrModal } from "@/components/join-code-qr";
import { Avatar, Card, IconButton, QueryView, Spinner } from "@/components/ui";
import { createPost, listPosts, notifyClassroom } from "@/lib/api/classroom";
import { useAction, useInvalidate } from "@/lib/hooks";
import { qk, useClassroom } from "@/lib/queries";
import { classColorFor, classroomColor, fmtDateTime } from "@/lib/utils";
import { CustomizeBannerModal } from "./customize-banner";

export function StreamTab({ classroomId, canPost }: { classroomId: string; canPost: boolean }) {
  const { profile, isTeacher } = useSession();
  const classroom = useClassroom(classroomId);
  const posts = useQuery({ queryKey: qk.posts(classroomId), queryFn: () => listPosts(classroomId) });
  const color = classroom.data ? classroomColor(classroom.data) : classColorFor(classroomId);
  const [showQr, setShowQr] = useState(false);
  const [customizing, setCustomizing] = useState(false);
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
      <div className="mx-auto max-w-3xl px-3 pb-28">
        {classroom.data && (
          <ClassBanner
            classroom={classroom.data}
            variant="hero"
            className="mt-3 mb-3 flex min-h-44 flex-col rounded-xl shadow-sm sm:mt-5 sm:min-h-56"
          >
            <div className="flex flex-1 flex-col items-start justify-between gap-4 p-4 sm:p-6">
              {/* Top left, where no drawing is: the drawings fill the right side. */}
              <div className="flex flex-wrap items-center gap-2">
                {isOwner && joinCode && (
                  <div className="flex items-center gap-1.5 rounded-full bg-black/20 py-1 pr-1 pl-3 text-sm text-white backdrop-blur-sm">
                    <KeyRound className="size-4" aria-hidden />
                    <span className="max-sm:sr-only">Class code:</span>
                    <span className="font-semibold tracking-wide">{joinCode}</span>
                    <IconButton label="Show QR code" tone="light" className="size-7" onClick={() => setShowQr(true)}>
                      <QrCode className="size-4" />
                    </IconButton>
                  </div>
                )}
                {/* Only the class's teachers can open a classroom as a teacher. */}
                {isTeacher && (
                  <button
                    type="button"
                    onClick={() => setCustomizing(true)}
                    className="flex h-9 items-center gap-1.5 rounded-full bg-black/20 px-2.5 text-sm font-medium text-white backdrop-blur-sm transition hover:bg-black/30 focus-visible:outline-2 focus-visible:outline-white sm:px-3.5"
                  >
                    <Palette className="size-4" aria-hidden />
                    <span className="max-sm:sr-only">Customize</span>
                  </button>
                )}
              </div>
              {/* Narrower from 768px up, where the smaller drawings sit above the main one. */}
              <div className="max-w-[58%] md:max-w-[50%]">
                <p className="line-clamp-2 text-[26px] leading-tight font-semibold text-white [text-shadow:0_1px_3px_rgb(0_0_0/0.25)] sm:text-4xl">
                  {classroom.data.title}
                </p>
                {classroom.data.subject && (
                  <p className="mt-1 truncate text-base text-white/90 [text-shadow:0_1px_2px_rgb(0_0_0/0.25)] sm:text-lg">
                    {classroom.data.subject}
                  </p>
                )}
              </div>
            </div>
          </ClassBanner>
        )}

        {canPost && (
          <form onSubmit={submit} className="flex items-center gap-3 pb-3">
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

      {customizing && classroom.data && (
        <CustomizeBannerModal classroom={classroom.data} onClose={() => setCustomizing(false)} />
      )}
      {showQr && joinCode && classroom.data && (
        <JoinCodeQrModal title={classroom.data.title} joinCode={joinCode} onClose={() => setShowQr(false)} />
      )}
    </div>
  );
}
