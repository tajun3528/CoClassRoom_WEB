"use client";

import { useQuery } from "@tanstack/react-query";
import { ChevronRight } from "lucide-react";
import { useParams } from "next/navigation";
import { useState } from "react";
import { PageHeader } from "@/components/chrome";
import { GradeModal } from "@/components/classwork";
import { Card, ListItem, Page, QueryView } from "@/components/ui";
import { getSubmissionDownloadUrl, gradeSubmission, listSubmissionsForGrading } from "@/lib/api/team";
import { useAction, useInvalidate, useOpenFile } from "@/lib/hooks";
import { qk } from "@/lib/queries";
import type { GradableTeamSubmission } from "@/lib/types";

export default function TeamGradingPage() {
  const { id: classroomId } = useParams<{ id: string }>();
  const submissions = useQuery({
    queryKey: qk.gradableTeamSubmissions(classroomId),
    queryFn: () => listSubmissionsForGrading(classroomId),
  });
  const [grading, setGrading] = useState<GradableTeamSubmission | null>(null);
  const invalidate = useInvalidate();
  const openFile = useOpenFile();
  const { run } = useAction();

  async function save(submissionId: string, grade: number, feedback: string | null) {
    const saved = await run(async () => {
      await gradeSubmission(submissionId, grade, feedback);
      return true;
    });
    if (saved) void invalidate(qk.gradableTeamSubmissions(classroomId));
    return saved === true;
  }

  return (
    <>
      <PageHeader title="Team submissions" />
      <Page>
        <QueryView query={submissions}>
          {(list) =>
            list.length === 0 ? (
              <p className="py-28 text-center text-ink-muted">No teams have submitted a report yet.</p>
            ) : (
              <div className="space-y-3">
                {list.map((g) => (
                  <Card key={g.submission.id}>
                    <ListItem
                      onClick={() => setGrading(g)}
                      title={g.teamName}
                      subtitle={[
                        g.memberNames.join(", "),
                        g.submission.grade != null ? `Grade: ${g.submission.grade}` : "Ungraded",
                      ]
                        .filter(Boolean)
                        .join(" · ")}
                      trailing={<ChevronRight className="size-5 text-ink-muted" aria-hidden />}
                    />
                  </Card>
                ))}
              </div>
            )
          }
        </QueryView>
      </Page>
      {grading && (
        <GradeModal
          title={grading.teamName}
          textResponse={grading.submission.text_response}
          attachmentLabel={grading.submission.file_name ?? "Attachment"}
          onOpenAttachment={
            grading.submission.file_key
              ? () => void openFile(() => getSubmissionDownloadUrl(grading.submission.file_key!))
              : undefined
          }
          initialGrade={grading.submission.grade}
          initialFeedback={grading.submission.feedback}
          onSave={(grade, feedback) => save(grading.submission.id, grade, feedback)}
          onClose={() => setGrading(null)}
        />
      )}
    </>
  );
}
