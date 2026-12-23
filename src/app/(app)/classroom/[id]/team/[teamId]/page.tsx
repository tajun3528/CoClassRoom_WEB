"use client";

import { ClipboardCheck, Trash2, UserPlus, X } from "lucide-react";
import { useParams, useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { PageHeader } from "@/components/chrome";
import { errorMessage } from "@/lib/api/core";
import { DueDateRow, MaterialRow } from "@/components/classwork";
import { ConfirmModal, Modal, useToast } from "@/components/overlay";
import { Avatar, Button, IconButton, ListItem, Page, QueryView, SectionTitle, TextField } from "@/components/ui";
import {
  addMember,
  attachMaterial,
  deleteTeam,
  getMaterialDownloadUrl,
  removeMaterial,
  removeMember,
  renameTeam,
  setTeamTask,
  uploadTeamMaterial,
} from "@/lib/api/team";
import { useAction, useInvalidate, useOpenFile } from "@/lib/hooks";
import { qk, useStudents, useTeams } from "@/lib/queries";
import type { EnrolledStudent, Profile, TeamWithMembers } from "@/lib/types";
import { classColorFor } from "@/lib/utils";

export default function TeamBuilderPage() {
  const { id: classroomId, teamId } = useParams<{ id: string; teamId: string }>();
  const router = useRouter();
  const teams = useTeams(classroomId);
  const students = useStudents(classroomId);
  const invalidate = useInvalidate();
  const toast = useToast();
  const [confirmDelete, setConfirmDelete] = useState(false);

  async function removeTeam() {
    try {
      await deleteTeam(teamId);
      void invalidate(qk.teams(classroomId));
      router.replace(`/classroom/${classroomId}?tab=teams`);
    } catch (e) {
      toast(errorMessage(e));
    }
  }

  return (
    <>
      <PageHeader
        title="Team"
        actions={
          <>
            <IconButton
              label="View submissions"
              onClick={() => router.push(`/classroom/${classroomId}/team-submissions`)}
            >
              <ClipboardCheck className="size-5" />
            </IconButton>
            <IconButton label="Delete team" onClick={() => setConfirmDelete(true)}>
              <Trash2 className="size-5" />
            </IconButton>
          </>
        }
      />
      <Page>
        <QueryView query={teams}>
          {(list) => {
            const entry = list.find((t) => t.team.id === teamId);
            if (!entry) return <p className="py-24 text-center text-ink-muted">Team not found.</p>;
            return (
              <TeamEditor
                key={teamId}
                classroomId={classroomId}
                entry={entry}
                teams={list}
                students={students.data ?? []}
              />
            );
          }}
        </QueryView>
      </Page>
      {confirmDelete && (
        <ConfirmModal
          title="Delete team?"
          message="This removes the team and its member assignments. This cannot be undone."
          confirmLabel="Delete"
          danger
          onConfirm={() => void removeTeam()}
          onClose={() => setConfirmDelete(false)}
        />
      )}
    </>
  );
}

function TeamEditor({
  classroomId,
  entry,
  teams,
  students,
}: {
  classroomId: string;
  entry: TeamWithMembers;
  teams: TeamWithMembers[];
  students: EnrolledStudent[];
}) {
  const { team, members } = entry;
  const invalidate = useInvalidate();
  const toast = useToast();
  const openFile = useOpenFile();
  const save = useAction();
  const material = useAction();
  const memberAction = useAction();
  const [name, setName] = useState(team.name);
  const [taskTitle, setTaskTitle] = useState(team.task_title ?? "");
  const [taskDescription, setTaskDescription] = useState(team.task_description ?? "");
  const [dueAt, setDueAt] = useState(team.due_at);
  const [picking, setPicking] = useState(false);

  const reload = () => invalidate(qk.teams(classroomId));

  // Students can only be on one team per class.
  const takenIds = new Set(teams.flatMap((t) => t.members.map((m) => m.id)));
  const candidates = students.map((s) => s.profile).filter((p) => !takenIds.has(p.id));

  async function submit(e: FormEvent) {
    e.preventDefault();
    const saved = await save.run(async () => {
      await renameTeam(team.id, name.trim());
      await setTeamTask(team.id, {
        task_title: taskTitle.trim() || null,
        task_description: taskDescription.trim() || null,
        due_at: dueAt,
      });
      return true;
    }, "Saved");
    if (saved) void reload();
  }

  async function attach(file: File) {
    await material.run(async () => {
      const fileKey = await uploadTeamMaterial(classroomId, file);
      await attachMaterial(team.id, fileKey, file.name);
    });
    void reload();
  }

  async function detach() {
    await material.run(() => removeMaterial(team.id));
    void reload();
  }

  async function add(student: Profile) {
    setPicking(false);
    await memberAction.run(() => addMember(team.id, classroomId, student.id));
    void reload();
  }

  async function remove(studentId: string) {
    await memberAction.run(() => removeMember(team.id, studentId));
    void reload();
  }

  return (
    <div className="space-y-8">
      <form onSubmit={submit} className="space-y-4">
        <TextField label="Team name" required value={name} onChange={(e) => setName(e.target.value)} />
        <TextField label="Task / project title" value={taskTitle} onChange={(e) => setTaskTitle(e.target.value)} />
        <TextField
          label="Task description"
          multiline
          rows={4}
          value={taskDescription}
          onChange={(e) => setTaskDescription(e.target.value as string)}
        />
        <DueDateRow value={dueAt} onChange={setDueAt} emptyLabel="No deadline" buttonLabel="Set deadline" />
        <MaterialRow
          fileName={team.file_key ? (team.file_name ?? "Material") : null}
          onOpen={() => void openFile(() => getMaterialDownloadUrl(team.file_key!))}
          onAttach={(file) => void attach(file)}
          onRemove={() => void detach()}
          attaching={material.pending}
        />
        <Button type="submit" loading={save.pending} className="w-full">
          Save
        </Button>
      </form>

      <section>
        <SectionTitle
          action={
            <Button
              variant="text"
              icon={<UserPlus className="size-4" />}
              onClick={() =>
                candidates.length === 0 ? toast("Every enrolled student is already on a team.") : setPicking(true)
              }
            >
              Add
            </Button>
          }
        >
          Members
        </SectionTitle>
        {members.length === 0 ? (
          <p className="p-4 text-ink-muted">No members yet.</p>
        ) : (
          <ul>
            {members.map((m) => (
              <li key={m.id}>
                <ListItem
                  className="px-0"
                  leading={<Avatar name={m.name} src={m.avatar_url} color={classColorFor(m.id)} />}
                  title={m.name}
                  trailing={
                    <IconButton label={`Remove ${m.name}`} onClick={() => void remove(m.id)}>
                      <X className="size-5" />
                    </IconButton>
                  }
                />
              </li>
            ))}
          </ul>
        )}
      </section>

      {picking && (
        <Modal title="Add member" onClose={() => setPicking(false)}>
          <ul className="-mx-4">
            {candidates.map((s) => (
              <li key={s.id}>
                <ListItem
                  leading={<Avatar name={s.name} src={s.avatar_url} color={classColorFor(s.id)} />}
                  title={s.name}
                  onClick={() => void add(s)}
                />
              </li>
            ))}
          </ul>
        </Modal>
      )}
    </div>
  );
}
