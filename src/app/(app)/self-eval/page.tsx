"use client";

import { useQuery } from "@tanstack/react-query";
import { ChevronRight, Plus } from "lucide-react";
import { useRouter } from "next/navigation";
import { useSession } from "@/components/auth";
import { PageHeader } from "@/components/chrome";
import { Card, Fab, FabArea, ListItem, Page, QueryView } from "@/components/ui";
import { createSelfEvalQuiz, getTopicStats, listSelfEvalQuizzes } from "@/lib/api/quiz";
import { useAction } from "@/lib/hooks";
import { qk } from "@/lib/queries";
import type { TopicStat } from "@/lib/types";

export default function SelfEvalPage() {
  const { profile } = useSession();
  const router = useRouter();
  const stats = useQuery({ queryKey: qk.topicStats, queryFn: getTopicStats });
  const quizzes = useQuery({
    queryKey: qk.selfEvalQuizzes(profile.id),
    queryFn: () => listSelfEvalQuizzes(profile.id),
  });
  const { pending, run } = useAction();

  async function newSelfQuiz() {
    const quiz = await run(() => createSelfEvalQuiz(profile.id, "Self-Evaluation"));
    if (quiz) router.push(`/quiz/${quiz.id}/generate?selfEval=true`);
  }

  return (
    <>
      <PageHeader title="Self-Evaluation" />
      <Page className="max-w-3xl space-y-8">
        <section>
          <h2 className="mb-3 text-lg font-medium">My progress</h2>
          <QueryView query={stats}>
            {(list) =>
              list.length === 0 ? (
                <p className="text-ink-muted">Take a self-eval quiz to see your weak topics here.</p>
              ) : (
                <ul className="space-y-3">
                  {list.slice(0, 6).map((stat) => (
                    <TopicBar key={stat.topic} stat={stat} />
                  ))}
                </ul>
              )
            }
          </QueryView>
        </section>

        <section>
          <h2 className="mb-3 text-lg font-medium">My self-eval quizzes</h2>
          <QueryView query={quizzes}>
            {(list) =>
              list.length === 0 ? (
                <p className="text-ink-muted">No self-eval quizzes yet — use New self-quiz to create one.</p>
              ) : (
                <div className="space-y-3">
                  {list.map((quiz) => (
                    <Card key={quiz.id}>
                      <ListItem
                        href={`/quiz/${quiz.id}/attempt`}
                        title={quiz.title}
                        trailing={<ChevronRight className="size-5 text-ink-muted" aria-hidden />}
                      />
                    </Card>
                  ))}
                </div>
              )
            }
          </QueryView>
        </section>
      </Page>
      <FabArea>
        <Fab icon={<Plus className="size-5" />} disabled={pending} onClick={() => void newSelfQuiz()}>
          New self-quiz
        </Fab>
      </FabArea>
    </>
  );
}

function TopicBar({ stat }: { stat: TopicStat }) {
  const accuracy = stat.total > 0 ? stat.correct / stat.total : 0;
  const percent = Math.round(accuracy * 100);
  const color = accuracy < 0.5 ? "bg-danger" : accuracy < 0.8 ? "bg-[#f57c00]" : "bg-brand";
  return (
    <li>
      <div className="flex justify-between gap-4 text-sm">
        <span className="truncate">{stat.topic}</span>
        <span className="shrink-0 text-ink-muted tabular-nums">
          {percent}% ({stat.correct}/{stat.total})
        </span>
      </div>
      <div
        role="progressbar"
        aria-label={stat.topic}
        aria-valuenow={percent}
        aria-valuemin={0}
        aria-valuemax={100}
        className="mt-1 h-2 overflow-hidden rounded bg-black/10"
      >
        <div className={`h-full rounded ${color}`} style={{ width: `${percent}%` }} />
      </div>
    </li>
  );
}
