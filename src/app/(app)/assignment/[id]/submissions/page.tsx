"use client";

import { useQuery } from "@tanstack/react-query";
import { ChevronRight } from "lucide-react";
import { useParams } from "next/navigation";
import { useState } from "react";
import { PageHeader } from "@/components/chrome";
import { GradeModal } from "@/components/classwork";
import { Card, ListItem, Page, QueryView } from "@/components/ui";
import { getSubmissionDownloadUrl, gradeSubmission, listSubmissionsForGrading } from "@/lib/api/assignment";
import { useAction, useInvalidate, useOpenFile } from "@/lib/hooks";
import { qk } from "@/lib/queries";
import type { GradableSubmission } from "@/lib/types";

export default function AssignmentGradingPage() {
  const { id: assignmentId } = useParams<{ id: string }>();
  const submissions = useQuery({
    queryKey: qk.gradableSubmissions(assignmentId),
    queryFn: () => listSubmissionsForGrading(assignmentId),
  });
  const [grading, setGrading] = useState<GradableSubmission | null>(null);
  const invalidate = useInvalidate();
  const openFile = useOpenFile();
  const { run } = useAction();

  async function save(submissionId: string, grade: number, feedback: string | null) {
    const saved = await run(async () => {
      await gradeSubmission(submissionId, grade, feedback);
      return true;
    });
    if (saved) void invalidate(qk.gradableSubmissions(assignmentId));
    return saved === true;
  }

  return (
    <>
      <PageHeader title="Submissions" />
      <Page>
        <QueryView query={submissions}>
          {(list) =>
            list.length === 0 ? (
              <p className="py-28 text-center text-ink-muted">No submissions yet.</p>
            ) : (
              <div className="space-y-3">
                {list.map((g) => (
                  <Card key={g.submission.id}>
                    <ListItem
                      onClick={() => setGrading(g)}
                      title={g.studentName}
                      subtitle={g.submission.grade != null ? `Grade: ${g.submission.grade}` : "Ungraded"}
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
          title={grading.studentName}
          textResponse={grading.submission.text_response}
          attachmentLabel={grading.submission.file_name ?? "Open attachment"}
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
