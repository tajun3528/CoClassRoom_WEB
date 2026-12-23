"use client";

import { useQuery } from "@tanstack/react-query";
import { CalendarDays, Paperclip, User } from "lucide-react";
import { useParams } from "next/navigation";
import { useMemo, useState } from "react";
import { useSession } from "@/components/auth";
import { ChatPanel } from "@/components/chat";
import { PageHeader } from "@/components/chrome";
import { SubmittedCard, WorkForm } from "@/components/classwork";
import { Tabs, useToast } from "@/components/overlay";
import { Avatar, CenteredSpinner, Chip, ErrorText, ListItem, QueryView } from "@/components/ui";
import { listTeamMessages, sendTeamMessage } from "@/lib/api/chat";
import { errorMessage } from "@/lib/api/core";
import {
  getMaterialDownloadUrl,
  getSubmission,
  getSubmissionDownloadUrl,
  submitReport,
  updateSubmission,
  uploadSubmissionFile,
} from "@/lib/api/team";
import { useInvalidate, useOpenFile } from "@/lib/hooks";
import { CHAT_POLL_MS, qk, useTeams } from "@/lib/queries";
import type { Profile, TeamWithMembers } from "@/lib/types";
import { fmtDateTime } from "@/lib/utils";

type Tab = "task" | "chat" | "report";

export default function TeamWorkspacePage() {
  const { id: classroomId, teamId } = useParams<{ id: string; teamId: string }>();
  const teams = useTeams(classroomId);
  const [tab, setTab] = useState<Tab>("task");
  const entry = teams.data?.find((t) => t.team.id === teamId);

  return (
    <div className="flex h-dvh flex-col">
      <PageHeader title={teams.data ? (entry?.team.name ?? "Team") : ""}>
        <Tabs
          label="Team sections"
          value={tab}
          onChange={setTab}
          tabs={[
            { value: "task", label: "Task" },
            { value: "chat", label: "Chat" },
            { value: "report", label: "Report" },
          ]}
        />
      </PageHeader>
      <QueryView query={teams}>
        {() =>
          !entry ? (
            <p className="py-24 text-center text-ink-muted">Team not found.</p>
          ) : tab === "chat" ? (
            <TeamChat entry={entry} />
          ) : (
            <div className="min-h-0 flex-1 overflow-y-auto">
              <div className="mx-auto max-w-3xl p-4 pb-16">
                {tab === "task" ? <TaskTab entry={entry} /> : <ReportTab entry={entry} />}
              </div>
            </div>
          )
        }
      </QueryView>
    </div>
  );
}

function TaskTab({ entry: { team, members } }: { entry: TeamWithMembers }) {
  const openFile = useOpenFile();
  return (
    <div className="space-y-3">
      <h2 className="text-2xl">{team.task_title ?? "No task set yet"}</h2>
      {team.due_at && (
        <Chip icon={<CalendarDays className="size-4 text-ink-muted" aria-hidden />}>Due {fmtDateTime(team.due_at)}</Chip>
      )}
      {team.task_description && <p className="whitespace-pre-wrap">{team.task_description}</p>}
      {team.file_key && (
        <div>
          <Chip
            icon={<Paperclip className="size-4 text-ink-muted" aria-hidden />}
            onClick={() => void openFile(() => getMaterialDownloadUrl(team.file_key!))}
          >
            {team.file_name ?? "Material"}
          </Chip>
        </div>
      )}
      <hr className="my-8 border-line" />
      <h3 className="text-lg font-medium">Members</h3>
      <ul>
        {members.map((m: Profile) => (
          <li key={m.id}>
            <ListItem
              className="px-0"
              leading={
                <Avatar src={m.avatar_url}>
                  <User className="size-5" />
                </Avatar>
              }
              title={m.name}
            />
          </li>
        ))}
      </ul>
    </div>
  );
}

function TeamChat({ entry: { team, members } }: { entry: TeamWithMembers }) {
  const { profile } = useSession();
  const invalidate = useInvalidate();
  const messages = useQuery({
    queryKey: qk.teamMessages(team.id),
    queryFn: () => listTeamMessages(team.id),
    refetchInterval: CHAT_POLL_MS,
  });
  const namesById = useMemo(() => new Map(members.map((m) => [m.id, m.name])), [members]);

  async function send(body: string | null, file: File | null) {
    await sendTeamMessage(team.id, team.classroom_id, profile.id, body, file);
    void invalidate(qk.teamMessages(team.id));
  }

  return (
    <ChatPanel messages={messages.data} error={messages.error} myId={profile.id} namesById={namesById} onSend={send} />
  );
}

function ReportTab({ entry: { team } }: { entry: TeamWithMembers }) {
  const { profile } = useSession();
  const toast = useToast();
  const openFile = useOpenFile();
  const invalidate = useInvalidate();
  const [editing, setEditing] = useState(false);
  const submission = useQuery({ queryKey: qk.teamSubmission(team.id), queryFn: () => getSubmission(team.id) });

  if (submission.error) return <ErrorText error={submission.error} />;
  if (submission.data === undefined) return <CenteredSpinner />;
  const existing = submission.data;

  async function turnIn(text: string | null, file: File | null): Promise<boolean> {
    if (!text && !file && !existing?.file_key) {
      toast("Add a response or attach a file first.");
      return false;
    }
    try {
      let fileKey = existing?.file_key ?? null;
      let fileName = existing?.file_name ?? null;
      if (file) {
        fileKey = await uploadSubmissionFile(team.id, file);
        fileName = file.name;
      }
      if (existing) {
        await updateSubmission(existing.id, { textResponse: text, fileKey, fileName });
      } else {
        await submitReport({
          teamId: team.id,
          classroomId: team.classroom_id,
          submittedBy: profile.id,
          textResponse: text,
          fileKey,
          fileName,
        });
      }
      await invalidate(qk.teamSubmission(team.id));
      setEditing(false);
      return true;
    } catch (e) {
      toast(errorMessage(e));
      return false;
    }
  }

  if (!existing || editing) {
    return (
      <WorkForm
        heading="Team report"
        placeholder="Write your team's report..."
        initialText={existing?.text_response ?? ""}
        existingFileName={existing?.file_name ?? null}
        isResubmit={existing != null}
        onSubmit={turnIn}
        onCancel={existing ? () => setEditing(false) : undefined}
      />
    );
  }

  return (
    <SubmittedCard
      grade={existing.grade}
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
