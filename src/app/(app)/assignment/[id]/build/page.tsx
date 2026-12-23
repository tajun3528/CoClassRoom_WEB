"use client";

import { ClipboardCheck, Trash2 } from "lucide-react";
import { useParams, useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { PageHeader } from "@/components/chrome";
import { DueDateRow, MaterialRow } from "@/components/classwork";
import { ConfirmModal } from "@/components/overlay";
import { Button, IconButton, Page, QueryView, TextField } from "@/components/ui";
import {
  attachMaterial,
  deleteAssignment,
  getMaterialDownloadUrl,
  publishAssignment,
  removeMaterial,
  updateAssignment,
  uploadAssignmentMaterial,
} from "@/lib/api/assignment";
import { notifyClassroom } from "@/lib/api/classroom";
import { useAction, useInvalidate, useOpenFile } from "@/lib/hooks";
import { qk, useAssignment } from "@/lib/queries";
import type { Assignment } from "@/lib/types";

const FORM_ID = "assignment-form";

export default function AssignmentBuilderPage() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const assignment = useAssignment(id);
  const invalidate = useInvalidate();
  const publish = useAction();
  const remove = useAction();
  const [confirmDelete, setConfirmDelete] = useState(false);

  async function deleteNow() {
    const classroomId = assignment.data?.classroom_id;
    const deleted = await remove.run(async () => {
      await deleteAssignment(id);
      return true;
    });
    if (!deleted) return;
    if (classroomId) {
      void invalidate(qk.assignments(classroomId));
      router.replace(`/classroom/${classroomId}?tab=classwork`);
    } else {
      router.replace("/");
    }
  }

  return (
    <>
      <PageHeader
        title="Assignment"
        actions={
          <>
            <IconButton label="View submissions" onClick={() => router.push(`/assignment/${id}/submissions`)}>
              <ClipboardCheck className="size-5" />
            </IconButton>
            <IconButton label="Delete assignment" onClick={() => setConfirmDelete(true)}>
              <Trash2 className="size-5" />
            </IconButton>
            {assignment.data &&
              (assignment.data.is_published ? (
                <span className="px-4 text-sm text-ink-muted">Published</span>
              ) : (
                // Submits the form, so the browser validates it and the latest edits are saved first.
                <Button variant="text" type="submit" form={FORM_ID} name="intent" value="publish" loading={publish.pending}>
                  Publish
                </Button>
              ))}
          </>
        }
      />
      <Page className="max-w-3xl">
        <QueryView query={assignment}>
          {(a) => <AssignmentEditor key={a.id} assignment={a} publish={publish} />}
        </QueryView>
      </Page>
      {confirmDelete && (
        <ConfirmModal
          title="Delete assignment?"
          message="This removes the assignment and every student submission for it."
          confirmLabel="Delete"
          danger
          onConfirm={() => void deleteNow()}
          onClose={() => setConfirmDelete(false)}
        />
      )}
    </>
  );
}

function AssignmentEditor({
  assignment,
  publish,
}: {
  assignment: Assignment;
  publish: ReturnType<typeof useAction>;
}) {
  const invalidate = useInvalidate();
  const openFile = useOpenFile();
  const save = useAction();
  const material = useAction();
  const [title, setTitle] = useState(assignment.title);
  const [instructions, setInstructions] = useState(assignment.instructions ?? "");
  const [points, setPoints] = useState(String(assignment.points));
  const [dueAt, setDueAt] = useState(assignment.due_at);

  const reload = () => invalidate(qk.assignment(assignment.id), qk.assignments(assignment.classroom_id));

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const submitter = (e.nativeEvent as SubmitEvent).submitter as HTMLButtonElement | null;
    const values = {
      title: title.trim(),
      instructions: instructions.trim() || null,
      points: Number.parseInt(points, 10),
      due_at: dueAt,
    };

    if (submitter?.value === "publish") {
      const published = await publish.run(async () => {
        await updateAssignment(assignment.id, values);
        await publishAssignment(assignment.id);
        return true;
      }, "Assignment published");
      if (!published) return;
      void notifyClassroom(assignment.classroom_id, "New assignment posted", values.title);
    } else {
      const saved = await save.run(async () => {
        await updateAssignment(assignment.id, values);
        return true;
      }, "Saved");
      if (!saved) return;
    }
    void reload();
  }

  async function attach(file: File) {
    await material.run(async () => {
      const fileKey = await uploadAssignmentMaterial(assignment.classroom_id, file);
      await attachMaterial(assignment.id, fileKey, file.name);
    });
    void reload();
  }

  async function detach() {
    await material.run(() => removeMaterial(assignment.id));
    void reload();
  }

  return (
    <form id={FORM_ID} onSubmit={submit} className="space-y-4">
      <TextField label="Title" required value={title} onChange={(e) => setTitle(e.target.value)} />
      <TextField
        label="Instructions"
        multiline
        rows={6}
        value={instructions}
        onChange={(e) => setInstructions(e.target.value as string)}
      />
      <TextField
        label="Points"
        type="number"
        required
        min={1}
        step={1}
        value={points}
        onChange={(e) => setPoints(e.target.value)}
      />
      <DueDateRow value={dueAt} onChange={setDueAt} />
      <MaterialRow
        fileName={assignment.file_key ? (assignment.file_name ?? "Material") : null}
        onOpen={() => void openFile(() => getMaterialDownloadUrl(assignment.file_key!))}
        onAttach={(file) => void attach(file)}
        onRemove={() => void detach()}
        attaching={material.pending}
      />
      <Button type="submit" loading={save.pending} className="w-full">
        Save
      </Button>
    </form>
  );
}
