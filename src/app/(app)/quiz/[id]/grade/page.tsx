"use client";

import { useQuery } from "@tanstack/react-query";
import { ChevronRight } from "lucide-react";
import { useParams } from "next/navigation";
import { PageHeader } from "@/components/chrome";
import { Card, ListItem, Page, QueryView } from "@/components/ui";
import { listGradableAttempts } from "@/lib/api/quiz";
import { qk } from "@/lib/queries";

export default function QuizGradingPage() {
  const { id: quizId } = useParams<{ id: string }>();
  const attempts = useQuery({ queryKey: qk.gradableAttempts(quizId), queryFn: () => listGradableAttempts(quizId) });

  return (
    <>
      <PageHeader title="Grade responses" />
      <Page>
        <QueryView query={attempts}>
          {(list) =>
            list.length === 0 ? (
              <p className="py-28 text-center text-ink-muted">No submissions yet.</p>
            ) : (
              <div className="space-y-3">
                {list.map((g) => (
                  <Card key={g.attempt.id}>
                    <ListItem
                      href={`/quiz/${quizId}/grade/${g.attempt.id}`}
                      title={g.studentName}
                      subtitle={g.attempt.score != null ? `Score: ${g.attempt.score}%` : "Ungraded"}
                      trailing={<ChevronRight className="size-5 text-ink-muted" aria-hidden />}
                    />
                  </Card>
                ))}
              </div>
            )
          }
        </QueryView>
      </Page>
    </>
  );
}
