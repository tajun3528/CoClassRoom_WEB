"use client";

import { useQuery } from "@tanstack/react-query";
import { ClipboardList, FileQuestion, Plus, Upload } from "lucide-react";
import { useParams, useRouter, useSearchParams } from "next/navigation";
import { useRef, useState } from "react";
import { useSession } from "@/components/auth";
import { BackButton } from "@/components/chrome";
import { ConfirmModal, FormModal, Menu, Modal, Tabs, useToast, type MenuItem } from "@/components/overlay";
import { Fab, FabArea, ListItem, TextField } from "@/components/ui";
import { createAssignment } from "@/lib/api/assignment";
import { errorMessage } from "@/lib/api/core";
import {
  amIClassRepresentative,
  deleteClassroom,
  extractMaterialText,
  leaveClassroom,
  uploadMaterial,
} from "@/lib/api/classroom";
import { createQuiz } from "@/lib/api/quiz";
import { createTeam } from "@/lib/api/team";
import { useAction, useInvalidate } from "@/lib/hooks";
import { qk, useClassroom } from "@/lib/queries";
import { classColorFor, classroomColor } from "@/lib/utils";
import { ClassroomChatTab } from "./chat-tab";
import { ClassworkTab } from "./classwork-tab";
import { MaterialsTab } from "./materials-tab";
import { PeopleTab } from "./people-tab";
import { StreamTab } from "./stream-tab";
import { TeamsTab } from "./teams-tab";

const tabs = [
  { value: "stream", label: "Stream" },
  { value: "classwork", label: "Classwork" },
  { value: "materials", label: "Materials" },
  { value: "people", label: "People" },
  { value: "chat", label: "Chat" },
  { value: "teams", label: "Teams" },
] as const;

type Tab = (typeof tabs)[number]["value"];

type Dialog = "pickClasswork" | "newQuiz" | "newAssignment" | "newTeam" | "delete" | "leave" | null;

export function ClassroomScreen() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const tabParam = useSearchParams().get("tab");
  const tab: Tab = tabs.some((t) => t.value === tabParam) ? (tabParam as Tab) : "stream";
  const { profile, isTeacher } = useSession();
  const classroom = useClassroom(id);
  const isCr = useQuery({
    queryKey: qk.isCr(id, profile.id),
    queryFn: () => amIClassRepresentative(id, profile.id),
    enabled: !isTeacher,
  });
  const canPost = isTeacher || isCr.data === true;
  const color = classroom.data ? classroomColor(classroom.data) : classColorFor(id);
  const [dialog, setDialog] = useState<Dialog>(null);
  const invalidate = useInvalidate();
  const toast = useToast();
  const upload = useAction();
  const fileInput = useRef<HTMLInputElement>(null);

  const isOwner = isTeacher && classroom.data?.teacher_id === profile.id;
  const menuItems: MenuItem[] = [];
  if (isOwner) menuItems.push({ label: "Delete classroom", danger: true, onSelect: () => setDialog("delete") });
  if (!isTeacher) menuItems.push({ label: "Leave classroom", onSelect: () => setDialog("leave") });

  function selectTab(next: Tab) {
    router.replace(next === "stream" ? `/classroom/${id}` : `/classroom/${id}?tab=${next}`, { scroll: false });
  }

  async function onMaterialPicked(file: File) {
    const material = await upload.run(() => uploadMaterial(id, profile.id, file), "Material uploaded");
    if (!material) return;
    void invalidate(qk.materials(id));
    // PDFs get their text extracted for AI question generation; best-effort.
    if (file.name.toLowerCase().endsWith(".pdf")) void extractMaterialText(material.id).catch(() => {});
  }

  async function removeClassroom() {
    try {
      await deleteClassroom(id);
      void invalidate(qk.classrooms);
      router.replace("/");
    } catch (e) {
      toast(errorMessage(e));
    }
  }

  async function leave() {
    try {
      await leaveClassroom(id, profile.id);
      void invalidate(qk.classrooms);
      router.replace("/");
    } catch (e) {
      toast(errorMessage(e));
    }
  }

  return (
    <div className="flex h-dvh flex-col">
      {/* The illustrated banner is at the top of the Stream tab, as in Google Classroom. */}
      <header className="shrink-0 bg-white">
        <div className="flex h-16 items-center gap-2 px-2 sm:px-4">
          <BackButton />
          <div className="min-w-0 flex-1 pl-1">
            <h1 className="truncate text-xl leading-tight font-medium text-ink">{classroom.data?.title ?? ""}</h1>
            {classroom.data?.subject && <p className="truncate text-xs text-ink-muted">{classroom.data.subject}</p>}
          </div>
          {classroom.data && <Menu items={menuItems} label="Classroom options" />}
        </div>
        <Tabs tabs={[...tabs]} value={tab} onChange={selectTab} label="Classroom sections" color={color} />
      </header>

      <div className={tab === "chat" ? "flex min-h-0 flex-1 flex-col" : "min-h-0 flex-1 overflow-y-auto"}>
        {tab === "stream" && <StreamTab classroomId={id} canPost={canPost} />}
        {tab === "classwork" && <ClassworkTab classroomId={id} />}
        {tab === "materials" && <MaterialsTab classroomId={id} canUpload={canPost} />}
        {tab === "people" && <PeopleTab classroomId={id} />}
        {tab === "chat" && <ClassroomChatTab classroomId={id} />}
        {tab === "teams" && <TeamsTab classroomId={id} canManage={canPost} />}
      </div>

      {tab === "classwork" && isTeacher && (
        <FabArea>
          <Fab icon={<Plus className="size-5" />} onClick={() => setDialog("pickClasswork")}>
            Create
          </Fab>
        </FabArea>
      )}
      {tab === "materials" && canPost && (
        <FabArea>
          <Fab icon={<Upload className="size-5" />} disabled={upload.pending} onClick={() => fileInput.current?.click()}>
            {upload.pending ? "Uploading…" : "Upload material"}
          </Fab>
          <input
            ref={fileInput}
            type="file"
            hidden
            onChange={(e) => {
              const file = e.target.files?.[0];
              e.target.value = "";
              if (file) void onMaterialPicked(file);
            }}
          />
        </FabArea>
      )}
      {tab === "teams" && canPost && (
        <FabArea>
          <Fab icon={<Plus className="size-5" />} onClick={() => setDialog("newTeam")}>
            Create team
          </Fab>
        </FabArea>
      )}

      {dialog === "pickClasswork" && (
        <Modal title="Create" onClose={() => setDialog(null)}>
          <div className="-mx-4">
            <ListItem
              leading={<FileQuestion className="size-5 text-ink-muted" aria-hidden />}
              title="Quiz"
              onClick={() => setDialog("newQuiz")}
            />
            <ListItem
              leading={<ClipboardList className="size-5 text-ink-muted" aria-hidden />}
              title="Assignment"
              onClick={() => setDialog("newAssignment")}
            />
          </div>
        </Modal>
      )}
      {dialog === "newQuiz" && (
        <NewQuizModal classroomId={id} creatorId={profile.id} onClose={() => setDialog(null)} />
      )}
      {dialog === "newAssignment" && (
        <NewAssignmentModal classroomId={id} creatorId={profile.id} onClose={() => setDialog(null)} />
      )}
      {dialog === "newTeam" && <NewTeamModal classroomId={id} creatorId={profile.id} onClose={() => setDialog(null)} />}
      {dialog === "delete" && (
        <ConfirmModal
          title="Delete classroom?"
          message="This permanently deletes the classroom along with all its posts, materials, quizzes and assignments. This cannot be undone."
          confirmLabel="Delete"
          danger
          onConfirm={() => void removeClassroom()}
          onClose={() => setDialog(null)}
        />
      )}
      {dialog === "leave" && (
        <ConfirmModal
          title="Leave classroom?"
          message="You'll need the class code to rejoin later."
          confirmLabel="Leave"
          onConfirm={() => void leave()}
          onClose={() => setDialog(null)}
        />
      )}
    </div>
  );
}

function NewQuizModal({ classroomId, creatorId, onClose }: { classroomId: string; creatorId: string; onClose: () => void }) {
  const router = useRouter();
  const invalidate = useInvalidate();
  const { pending, run } = useAction();
  const [title, setTitle] = useState("");
  const [duration, setDuration] = useState("15");

  async function submit() {
    const quiz = await run(() =>
      createQuiz({ classroomId, creatorId, title: title.trim(), durationMin: Number.parseInt(duration, 10) }),
    );
    if (!quiz) return;
    void invalidate(qk.quizzes(classroomId));
    router.push(`/quiz/${quiz.id}/build`);
  }

  return (
    <FormModal title="New quiz" onClose={onClose} onSubmit={submit} submitLabel="Create" submitting={pending}>
      <TextField label="Title" required autoFocus value={title} onChange={(e) => setTitle(e.target.value)} />
      <TextField
        label="Duration (minutes)"
        type="number"
        required
        min={1}
        step={1}
        value={duration}
        onChange={(e) => setDuration(e.target.value)}
      />
    </FormModal>
  );
}

function NewAssignmentModal({
  classroomId,
  creatorId,
  onClose,
}: {
  classroomId: string;
  creatorId: string;
  onClose: () => void;
}) {
  const router = useRouter();
  const invalidate = useInvalidate();
  const { pending, run } = useAction();
  const [title, setTitle] = useState("");
  const [points, setPoints] = useState("100");

  async function submit() {
    const assignment = await run(() =>
      createAssignment({ classroomId, creatorId, title: title.trim(), points: Number.parseInt(points, 10) }),
    );
    if (!assignment) return;
    void invalidate(qk.assignments(classroomId));
    router.push(`/assignment/${assignment.id}/build`);
  }

  return (
    <FormModal title="New assignment" onClose={onClose} onSubmit={submit} submitLabel="Create" submitting={pending}>
      <TextField label="Title" required autoFocus value={title} onChange={(e) => setTitle(e.target.value)} />
      <TextField
        label="Points"
        type="number"
        required
        min={1}
        step={1}
        value={points}
        onChange={(e) => setPoints(e.target.value)}
      />
    </FormModal>
  );
}

function NewTeamModal({ classroomId, creatorId, onClose }: { classroomId: string; creatorId: string; onClose: () => void }) {
  const router = useRouter();
  const invalidate = useInvalidate();
  const { pending, run } = useAction();
  const [name, setName] = useState("");

  async function submit() {
    const team = await run(() => createTeam(classroomId, name.trim(), creatorId));
    if (!team) return;
    void invalidate(qk.teams(classroomId));
    router.push(`/classroom/${classroomId}/team/${team.id}`);
  }

  return (
    <FormModal title="New team" onClose={onClose} onSubmit={submit} submitLabel="Create" submitting={pending}>
      <TextField label="Team name" required autoFocus value={name} onChange={(e) => setName(e.target.value)} />
    </FormModal>
  );
}
