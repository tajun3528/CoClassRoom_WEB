"use client";

import { CircleCheck, CircleHelp, CircleX } from "lucide-react";
import { useParams } from "next/navigation";
import { PageHeader } from "@/components/chrome";
import { Card, QueryView } from "@/components/ui";
import { useAttempt, useAttemptAnswers, useReviewQuestions } from "@/lib/queries";
import type { Question, QuizAnswer } from "@/lib/types";

export default function QuizResultPage() {
  const { id: quizId, attemptId } = useParams<{ id: string; attemptId: string }>();
  const attempt = useAttempt(attemptId);
  const questions = useReviewQuestions(quizId);
  const answers = useAttemptAnswers(attemptId);

  return (
    <>
      <PageHeader title="Result" />
      <QueryView query={attempt}>
        {(a) => (
          <>
            <section className="bg-brand-soft p-6 text-center text-brand-dark">
              <h2 className="text-base font-medium">Score</h2>
              <p className="text-5xl font-semibold tabular-nums">{a.score != null ? `${a.score}%` : "—"}</p>
            </section>
            <main className="mx-auto max-w-3xl p-4 pb-16">
              <QueryView query={questions}>
                {(qs) => (
                  <QueryView query={answers}>
                    {(as) => <Review questions={qs} answers={as} />}
                  </QueryView>
                )}
              </QueryView>
            </main>
          </>
        )}
      </QueryView>
    </>
  );
}

function Review({ questions, answers }: { questions: Question[]; answers: QuizAnswer[] }) {
  const byQuestion = new Map(answers.map((a) => [a.question_id, a]));
  return (
    <ol className="space-y-3">
      {questions.map((q, index) => {
        const answer = byQuestion.get(q.id);
        const isCorrect = answer?.is_correct ?? null;
        return (
          <li key={q.id}>
            <Card className="p-4">
              <div className="flex items-start gap-2">
                {isCorrect == null ? (
                  <CircleHelp className="mt-0.5 size-5 shrink-0 text-ink-muted" aria-label="Not graded yet" />
                ) : isCorrect ? (
                  <CircleCheck className="mt-0.5 size-5 shrink-0 text-brand" aria-label="Correct" />
                ) : (
                  <CircleX className="mt-0.5 size-5 shrink-0 text-danger" aria-label="Incorrect" />
                )}
                <p className="font-medium whitespace-pre-wrap">
                  {index + 1}. {q.body}
                </p>
              </div>
              <div className="mt-2 space-y-0.5 pl-7 text-sm">
                <p>Your answer: {answer?.response ? display(q, answer.response) : "(no answer)"}</p>
                <p>Correct answer: {q.correct_answer ? display(q, q.correct_answer) : "—"}</p>
                {q.explanation && <p className="pt-1 text-ink-muted whitespace-pre-wrap">{q.explanation}</p>}
              </div>
            </Card>
          </li>
        );
      })}
    </ol>
  );
}

function display(question: Question, value: string): string {
  if (question.type !== "true_false") return value;
  return value === "true" ? "True" : value === "false" ? "False" : value;
}
