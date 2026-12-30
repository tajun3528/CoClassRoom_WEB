"use client";

import { useQuery } from "@tanstack/react-query";
import { CalendarDays, Paperclip } from "lucide-react";
import { useParams } from "next/navigation";
import { useState } from "react";
import { useSession } from "@/components/auth";
import { PageHeader } from "@/components/chrome";
import { SubmittedCard, WorkForm } from "@/components/classwork";
import { useToast } from "@/components/overlay";
import { CenteredSpinner, Chip, ErrorText, Page, QueryView } from "@/components/ui";
import {
  getMaterialDownloadUrl,
  getMySubmission,
  getSubmissionDownloadUrl,
  submitAssignment,
  updateSubmission,
  uploadSubmissionFile,
} from "@/lib/api/assignment";
import { errorMessage } from "@/lib/api/core";
import { useInvalidate, useOpenFile } from "@/lib/hooks";
import { qk, useAssignment } from "@/lib/queries";
import type { Assignment } from "@/lib/types";
import { filenameOf, fmtDateTime, plural } from "@/lib/utils";

export default function AssignmentSubmitPage() {
  const { id } = useParams<{ id: string }>();
  const assignment = useAssignment(id);
  const openFile = useOpenFile();

  return (
    <>
      <PageHeader title="Assignment" />
      <Page className="max-w-3xl">
        <QueryView query={assignment}>
          {(a) => (
            <>
              <h1 className="text-2xl">{a.title}</h1>
              <div className="mt-3 flex flex-wrap gap-2">
                <Chip>{plural(a.points, "point")}</Chip>
                {a.due_at && (
                  <Chip icon={<CalendarDays className="size-4 text-ink-muted" aria-hidden />}>
                    Due {fmtDateTime(a.due_at)}
                  </Chip>
                )}
              </div>
              {a.instructions && <p className="mt-4 whitespace-pre-wrap">{a.instructions}</p>}
              {a.file_key && (
                <div className="mt-3">
                  <Chip
                    icon={<Paperclip className="size-4 text-ink-muted" aria-hidden />}
                    onClick={() => void openFile(() => getMaterialDownloadUrl(a.file_key!))}
                  >
                    {a.file_name ?? "Material"}
                  </Chip>
                </div>
              )}
              <hr className="my-8 border-line" />
              <MyWork assignment={a} />
            </>
          )}
        </QueryView>
      </Page>
    </>
  );
}

function MyWork({ assignment }: { assignment: Assignment }) {
  const { profile } = useSession();
  const toast = useToast();
  const openFile = useOpenFile();
  const invalidate = useInvalidate();
  const [editing, setEditing] = useState(false);
  const key = qk.mySubmission(assignment.id, profile.id);
  const submission = useQuery({ queryKey: key, queryFn: () => getMySubmission(assignment.id, profile.id) });

  if (submission.error) return <ErrorText error={submission.error} />;
  if (submission.data === undefined) return <CenteredSpinner />;
  const existing = submission.data;

  async function turnIn(text: string | null, file: File | null): Promise<boolean> {
    if (!text && !file && !existing?.file_key) {
      toast("Add a response or attach a file first.");
      return false;
    }
    try {
      const fileKey = file
        ? await uploadSubmissionFile(assignment.id, profile.id, file)
        : (existing?.file_key ?? null);
      const fileName = file ? file.name : (existing?.file_name ?? null);
      if (existing) {
        await updateSubmission(existing.id, { textResponse: text, fileKey, fileName });
      } else {
        await submitAssignment({
          assignmentId: assignment.id,
          studentId: profile.id,
          textResponse: text,
          fileKey,
          fileName,
        });
      }
      await invalidate(key);
      setEditing(false);
      toast("Turned in");
      return true;
    } catch (e) {
      toast(errorMessage(e));
      return false;
    }
  }

  if (!existing || editing) {
    return (
      <WorkForm
        heading="Your work"
        placeholder="Write your response..."
        initialText={existing?.text_response ?? ""}
        existingFileName={existing?.file_key ? (existing.file_name ?? filenameOf(existing.file_key)) : null}
        isResubmit={existing != null}
        onSubmit={turnIn}
        onCancel={existing ? () => setEditing(false) : undefined}
      />
    );
  }

  return (
    <SubmittedCard
      grade={existing.grade}
      points={assignment.points}
      textResponse={existing.text_response}
      attachmentLabel={existing.file_name ?? "Attachment"}
      onOpenAttachment={
        existing.file_key ? () => void openFile(() => getSubmissionDownloadUrl(existing.file_key!)) : undefined
      }
      feedback={existing.feedback}
      onEdit={existing.grade == null ? () => setEditing(true) : undefined}
    />
  );
}
