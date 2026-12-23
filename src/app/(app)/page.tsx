"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { LogOut, Menu as MenuIcon, Plus, School, Sparkles, User, UserPlus, BookOpen } from "lucide-react";
import { useState } from "react";
import { useAuth, useSession } from "@/components/auth";
import { AppDrawer, PageHeader } from "@/components/chrome";
import { JoinCodeQrModal } from "@/components/join-code-qr";
import { FormModal, useToast } from "@/components/overlay";
import { Avatar, EmptyState, Fab, FabArea, IconButton, QueryView, TextField } from "@/components/ui";
import { createClassroom, joinClassroomByCode } from "@/lib/api/classroom";
import { useAction, useInvalidate } from "@/lib/hooks";
import { qk, useClassrooms } from "@/lib/queries";
import type { Classroom } from "@/lib/types";
import { bannerGradient, classColorFor } from "@/lib/utils";

export default function HomePage() {
  const { profile, isTeacher } = useSession();
  const { signOut } = useAuth();
  const router = useRouter();
  const classrooms = useClassrooms();
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [dialog, setDialog] = useState<"create" | "join" | null>(null);
  const [created, setCreated] = useState<Classroom | null>(null);

  return (
    <>
      <PageHeader
        title={
          <span className="flex items-center gap-2.5">
            <School className="size-6 text-brand" aria-hidden />
            CoClassRoom
          </span>
        }
        leading={
          <IconButton label="Open menu" onClick={() => setDrawerOpen(true)}>
            <MenuIcon className="size-5" />
          </IconButton>
        }
        actions={
          <>
            {!isTeacher && (
              <IconButton label="Self-Evaluation" onClick={() => router.push("/self-eval")}>
                <Sparkles className="size-5" />
              </IconButton>
            )}
            <IconButton label="Profile" onClick={() => router.push("/profile")}>
              <User className="size-5" />
            </IconButton>
            <IconButton label="Sign out" onClick={() => void signOut()}>
              <LogOut className="size-5" />
            </IconButton>
          </>
        }
      />

      <main className="mx-auto w-full max-w-6xl p-4 pb-28">
        <QueryView query={classrooms}>
          {(list) =>
            list.length === 0 ? (
              <EmptyState icon={<School className="size-16" />}>
                {isTeacher
                  ? "No classrooms yet. Create one to get started."
                  : "No classrooms yet. Join one with a class code."}
              </EmptyState>
            ) : (
              <div className="grid grid-cols-[repeat(auto-fill,minmax(260px,1fr))] gap-4">
                {list.map((c) => (
                  <ClassroomCard key={c.id} classroom={c} showJoinCode={isTeacher} />
                ))}
              </div>
            )
          }
        </QueryView>
      </main>

      <FabArea>
        <Fab
          icon={isTeacher ? <Plus className="size-5" /> : <UserPlus className="size-5" />}
          onClick={() => setDialog(isTeacher ? "create" : "join")}
        >
          {isTeacher ? "Create classroom" : "Join classroom"}
        </Fab>
      </FabArea>

      {drawerOpen && <AppDrawer onClose={() => setDrawerOpen(false)} />}
      {dialog === "create" && (
        <CreateClassroomModal teacherId={profile.id} onClose={() => setDialog(null)} onCreated={setCreated} />
      )}
      {dialog === "join" && <JoinClassroomModal onClose={() => setDialog(null)} />}
      {created?.join_code && (
        <JoinCodeQrModal title="Classroom created" joinCode={created.join_code} onClose={() => setCreated(null)} />
      )}
    </>
  );
}

function ClassroomCard({ classroom, showJoinCode }: { classroom: Classroom; showJoinCode: boolean }) {
  const color = classColorFor(classroom.id);
  return (
    <Link
      href={`/classroom/${classroom.id}`}
      className="flex aspect-[1.15] flex-col overflow-hidden rounded-xl bg-white transition hover:shadow-md focus-visible:outline-2 focus-visible:outline-brand"
    >
      <div className="flex h-[92px] shrink-0 gap-2 px-4 pt-3.5 pr-3" style={{ background: bannerGradient(color) }}>
        <div className="min-w-0 flex-1">
          <p className="line-clamp-2 text-lg leading-snug font-semibold text-white">{classroom.title}</p>
          {classroom.subject && <p className="truncate text-[13px] text-white/70">{classroom.subject}</p>}
        </div>
        <Avatar name={classroom.title} color="#ffffff" size={44} />
      </div>
      <div className="flex flex-1 items-end rounded-b-xl border border-t-0 border-line p-4">
        <span className="flex items-center gap-2 text-[13px] text-ink-muted">
          <BookOpen className="size-5 text-[#9e9e9e]" aria-hidden />
          {showJoinCode ? `Code: ${classroom.join_code ?? "—"}` : "Open classroom"}
        </span>
      </div>
    </Link>
  );
}

function CreateClassroomModal({
  teacherId,
  onClose,
  onCreated,
}: {
  teacherId: string;
  onClose: () => void;
  onCreated: (classroom: Classroom) => void;
}) {
  const [title, setTitle] = useState("");
  const [subject, setSubject] = useState("");
  const invalidate = useInvalidate();
  const { pending, run } = useAction();

  async function submit() {
    const classroom = await run(() =>
      createClassroom({ title: title.trim(), subject: subject.trim() || null, teacherId }),
    );
    if (!classroom) return;
    void invalidate(qk.classrooms);
    onClose();
    onCreated(classroom);
  }

  return (
    <FormModal title="Create classroom" onClose={onClose} onSubmit={submit} submitLabel="Create" submitting={pending}>
      <TextField label="Title" required autoFocus value={title} onChange={(e) => setTitle(e.target.value)} />
      <TextField label="Subject (optional)" value={subject} onChange={(e) => setSubject(e.target.value)} />
    </FormModal>
  );
}

function JoinClassroomModal({ onClose }: { onClose: () => void }) {
  const [code, setCode] = useState("");
  const invalidate = useInvalidate();
  const toast = useToast();
  const { pending, run } = useAction();

  async function submit() {
    const joined = await run(() => joinClassroomByCode(code.trim().toUpperCase()));
    if (joined === undefined) return;
    void invalidate(qk.classrooms);
    onClose();
    toast("Joined classroom");
  }

  return (
    <FormModal title="Join classroom" onClose={onClose} onSubmit={submit} submitLabel="Join" submitting={pending}>
      <TextField
        label="Class code"
        required
        autoFocus
        autoCapitalize="characters"
        className="[&_input]:font-mono [&_input]:uppercase [&_input]:tracking-widest"
        value={code}
        onChange={(e) => setCode(e.target.value)}
      />
    </FormModal>
  );
}
