"use client";

import { Check, X } from "lucide-react";
import { useParams } from "next/navigation";
import { useState } from "react";
import { PageHeader } from "@/components/chrome";
import { Button, Card, Page, QueryView } from "@/components/ui";
import { gradeAnswer } from "@/lib/api/quiz";
import { useAction, useInvalidate } from "@/lib/hooks";
import { qk, useAttempt, useAttemptAnswers, useReviewQuestions } from "@/lib/queries";
import type { Question, QuizAnswer } from "@/lib/types";

export default function AttemptGradingPage() {
  const { id: quizId, attemptId } = useParams<{ id: string; attemptId: string }>();
  const attempt = useAttempt(attemptId);
  const questions = useReviewQuestions(quizId);
  const answers = useAttemptAnswers(attemptId);

  const title = attempt.data
    ? attempt.data.score != null
      ? `Score: ${attempt.data.score}%`
      : "Grade attempt"
    : attempt.error
      ? "Grade attempt"
      : "";

  return (
    <>
      <PageHeader title={title} />
      <Page className="max-w-3xl">
        <QueryView query={questions}>
          {(qs) => (
            <QueryView query={answers}>
              {(as) => <ShortAnswers quizId={quizId} attemptId={attemptId} questions={qs} answers={as} />}
            </QueryView>
          )}
        </QueryView>
      </Page>
    </>
  );
}

function ShortAnswers({
  quizId,
  attemptId,
  questions,
  answers,
}: {
  quizId: string;
  attemptId: string;
  questions: Question[];
  answers: QuizAnswer[];
}) {
  const invalidate = useInvalidate();
  const { run } = useAction();
  const [grading, setGrading] = useState<string | null>(null);
  const byQuestion = new Map(answers.map((a) => [a.question_id, a]));
  const shortQuestions = questions.filter((q) => q.type === "short");

  async function grade(answerId: string, isCorrect: boolean) {
    setGrading(answerId);
    await run(() => gradeAnswer(answerId, isCorrect));
    await invalidate(qk.attemptAnswers(attemptId), qk.attempt(attemptId), qk.gradableAttempts(quizId));
    setGrading(null);
  }

  if (shortQuestions.length === 0) {
    return (
      <p className="px-6 py-24 text-center text-ink-muted">
        This quiz has no short-answer questions to grade — it was auto-graded.
      </p>
    );
  }

  return (
    <ol className="space-y-3">
      {shortQuestions.map((q) => {
        const answer = byQuestion.get(q.id);
        const busy = grading === answer?.id;
        return (
          <li key={q.id}>
            <Card className="p-4">
              <p className="font-medium whitespace-pre-wrap">{q.body}</p>
              <p className="mt-2 whitespace-pre-wrap">Response: {answer?.response || "(no answer)"}</p>
              {q.correct_answer && (
                <p className="mt-1 text-sm text-ink-muted">Reference answer: {q.correct_answer}</p>
              )}
              {answer && (
                <div className="mt-4 flex gap-3">
                  <Button
                    icon={<Check className="size-4" />}
                    disabled={answer.is_correct === true || busy}
                    onClick={() => void grade(answer.id, true)}
                  >
                    Correct
                  </Button>
                  <Button
                    variant="outlined"
                    icon={<X className="size-4" />}
                    disabled={answer.is_correct === false || busy}
                    onClick={() => void grade(answer.id, false)}
                  >
                    Incorrect
                  </Button>
                </div>
              )}
            </Card>
          </li>
        );
      })}
    </ol>
  );
}
