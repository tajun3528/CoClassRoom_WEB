"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import { BookOpen, KeyRound, LogOut, Menu as MenuIcon, Plus, School, Sparkles, User, UserPlus } from "lucide-react";
import { useState } from "react";
import { useAuth, useSession } from "@/components/auth";
import { AppDrawer, PageHeader } from "@/components/chrome";
import { ClassBanner } from "@/components/class-banner";
import { JoinCodeQrModal } from "@/components/join-code-qr";
import { FormModal, useToast } from "@/components/overlay";
import { Avatar, EmptyState, Fab, FabArea, IconButton, QueryView, TextField } from "@/components/ui";
import { createClassroom, joinClassroomByCode, teacherProfiles } from "@/lib/api/classroom";
import { useAction, useInvalidate } from "@/lib/hooks";
import { qk, useClassrooms } from "@/lib/queries";
import type { Classroom, Profile } from "@/lib/types";

export default function HomePage() {
  const { profile, isTeacher } = useSession();
  const { signOut } = useAuth();
  const router = useRouter();
  const classrooms = useClassrooms();
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [dialog, setDialog] = useState<"create" | "join" | null>(null);
  const [created, setCreated] = useState<Classroom | null>(null);
  // Cards name the class's teacher, as in Google Classroom, unless it's you.
  const teacherIds = [...new Set((classrooms.data ?? []).map((c) => c.teacher_id))]
    .filter((id) => id !== profile.id)
    .sort();
  const teachers = useQuery({
    queryKey: qk.teacherProfiles(teacherIds),
    queryFn: () => teacherProfiles(teacherIds),
    enabled: teacherIds.length > 0,
  });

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
                  <ClassroomCard
                    key={c.id}
                    classroom={c}
                    teacher={teachers.data?.find((t) => t.id === c.teacher_id)}
                    showJoinCode={isTeacher}
                  />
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

function ClassroomCard({
  classroom,
  teacher,
  showJoinCode,
}: {
  classroom: Classroom;
  teacher?: Pick<Profile, "name" | "avatar_url">;
  showJoinCode: boolean;
}) {
  return (
    <Link
      href={`/classroom/${classroom.id}`}
      className="group flex flex-col overflow-hidden rounded-xl border border-line bg-white transition hover:shadow-md focus-visible:outline-2 focus-visible:outline-brand"
    >
      <ClassBanner classroom={classroom} variant="card" className="flex min-h-[120px] flex-1 flex-col">
        <div className="flex flex-1 flex-col py-3.5 pr-28 pl-4">
          <p className="line-clamp-2 text-xl leading-snug font-medium text-white group-hover:underline">
            {classroom.title}
          </p>
          {classroom.subject && <p className="truncate text-sm text-white/90">{classroom.subject}</p>}
          {teacher && (
            <p className="mt-auto flex items-center gap-1.5 pt-2 text-[13px] text-white/90">
              <Avatar name={teacher.name} src={teacher.avatar_url} color="#ffffff" size={20} />
              <span className="truncate">{teacher.name}</span>
            </p>
          )}
        </div>
      </ClassBanner>
      <div className="flex items-center gap-2 border-t border-line px-4 py-3 text-[13px] text-ink-muted">
        {showJoinCode ? (
          <>
            <KeyRound className="size-4 text-[#9e9e9e]" aria-hidden />
            {`Code: ${classroom.join_code ?? "—"}`}
          </>
        ) : (
          <>
            <BookOpen className="size-4 text-[#9e9e9e]" aria-hidden />
            Open classroom
          </>
        )}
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
