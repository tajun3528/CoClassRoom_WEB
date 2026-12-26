"use client";

import { useQuery } from "@tanstack/react-query";
import { CalendarDays, Timer } from "lucide-react";
import { useParams, useRouter } from "next/navigation";
import { useEffect, useEffectEvent, useRef, useState } from "react";
import { useSession } from "@/components/auth";
import { PageHeader } from "@/components/chrome";
import { Button, Card, CenteredSpinner, ErrorText, TextField } from "@/components/ui";
import {
  getInProgressAttempt,
  getQuiz,
  listAttemptsForQuiz,
  listQuestionsPublic,
  saveAnswers,
  startAttempt,
  submitAttempt,
} from "@/lib/api/quiz";
import { useAction, useInvalidate } from "@/lib/hooks";
import { qk } from "@/lib/queries";
import type { Attempt, Question, Quiz } from "@/lib/types";
import { cn, compareIso, fmtDateTime } from "@/lib/utils";

interface Session {
  quiz: Quiz;
  attempt: Attempt;
  questions: Question[];
  /** The student already turned this quiz in: show that result instead. */
  alreadyDone: boolean;
}

/** Resumes the attempt in progress, or finds the submitted one, or starts a new one. */
async function resolveSession(quizId: string, studentId: string): Promise<Session> {
  const quiz = await getQuiz(quizId);
  const inProgress = await getInProgressAttempt(quizId, studentId);
  if (inProgress) {
    return { quiz, attempt: inProgress, questions: await listQuestionsPublic(quizId), alreadyDone: false };
  }
  const submitted = (await listAttemptsForQuiz(quizId))
    .filter((a) => a.student_id === studentId && a.submitted_at)
    .sort((a, b) => compareIso(b.submitted_at!, a.submitted_at!));
  if (submitted.length > 0) return { quiz, attempt: submitted[0], questions: [], alreadyDone: true };
  const attempt = await startAttempt(quizId, studentId);
  return { quiz, attempt, questions: await listQuestionsPublic(quizId), alreadyDone: false };
}

export default function QuizAttemptPage() {
  const { id: quizId } = useParams<{ id: string }>();
  const { profile } = useSession();
  const router = useRouter();
  const session = useQuery({
    queryKey: qk.quizSession(quizId),
    queryFn: () => resolveSession(quizId, profile.id),
    // Starting an attempt is a write: never repeat it behind the student's back.
    retry: false,
    staleTime: Infinity,
    gcTime: 0,
    refetchOnWindowFocus: false,
  });
  const done = session.data?.alreadyDone ? session.data.attempt.id : null;

  useEffect(() => {
    if (done) router.replace(`/quiz/${quizId}/result/${done}`);
  }, [done, quizId, router]);

  return (
    <div className="flex h-dvh flex-col">
      <PageHeader title="Quiz" />
      {session.error ? (
        <ErrorText error={session.error} />
      ) : !session.data || session.data.alreadyDone ? (
        <CenteredSpinner />
      ) : (
        <AttemptForm session={session.data} />
      )}
    </div>
  );
}

function AttemptForm({ session: { quiz, attempt, questions } }: { session: Session }) {
  const router = useRouter();
  const { pending, run } = useAction();
  const invalidate = useInvalidate();
  const [responses, setResponses] = useState<Record<string, string>>({});
  const submittingRef = useRef(false);

  async function submit() {
    if (submittingRef.current) return;
    submittingRef.current = true;
    const submitted = await run(async () => {
      await saveAnswers(attempt.id, responses);
      await submitAttempt(attempt.id);
      return true;
    });
    if (submitted) {
      // The review view only reveals answers after submitting, so a copy
      // cached before this moment has them hidden.
      await invalidate(qk.reviewQuestions(quiz.id));
      router.replace(`/quiz/${quiz.id}/result/${attempt.id}`);
    } else submittingRef.current = false;
  }

  const remaining = useCountdown(quiz, attempt, submit);

  return (
    <>
      {quiz.due_at && (
        <p className="flex items-center justify-center gap-1.5 bg-black/5 p-2 text-center text-sm text-ink-muted">
          <CalendarDays className="size-4" aria-hidden />
          Due {fmtDateTime(quiz.due_at)}
        </p>
      )}
      {remaining != null && (
        <p
          role="timer"
          className={cn(
            "flex items-center justify-center gap-2 p-3 text-center text-lg font-medium tabular-nums",
            remaining < 60_000 ? "bg-danger-soft text-danger" : "bg-brand-soft text-brand-dark",
          )}
        >
          <Timer className="size-5" aria-hidden />
          Time remaining: {formatRemaining(remaining)}
        </p>
      )}
      <div className="min-h-0 flex-1 overflow-y-auto">
        <div className="mx-auto max-w-3xl space-y-5 p-4">
          {questions.length === 0 && <p className="py-24 text-center text-ink-muted">This quiz has no questions.</p>}
          {questions.map((q, index) => (
            <QuestionInput
              key={q.id}
              index={index}
              question={q}
              value={responses[q.id]}
              onChange={(value) => setResponses((r) => ({ ...r, [q.id]: value }))}
            />
          ))}
        </div>
      </div>
      <div className="border-t border-line bg-white">
        <div className="mx-auto max-w-3xl p-4">
          <Button className="w-full" loading={pending} onClick={() => void submit()}>
            Submit quiz
          </Button>
        </div>
      </div>
    </>
  );
}

/** Milliseconds left on a timed quiz, ticking each second; submits at zero. Null when untimed. */
function useCountdown(quiz: Quiz, attempt: Attempt, onExpire: () => void): number | null {
  const deadline = quiz.duration_min != null ? Date.parse(attempt.started_at) + quiz.duration_min * 60_000 : null;
  const [now, setNow] = useState(() => Date.now());
  // An effect event always sees the latest render, so it submits the latest answers.
  const expire = useEffectEvent(onExpire);

  useEffect(() => {
    if (deadline == null) return;
    const tick = () => {
      const current = Date.now();
      setNow(current);
      if (current >= deadline) expire();
    };
    tick();
    const timer = setInterval(tick, 1000);
    return () => clearInterval(timer);
  }, [deadline]);

  return deadline == null ? null : Math.max(0, deadline - now);
}

function formatRemaining(ms: number): string {
  const total = Math.floor(ms / 1000);
  const hours = Math.floor(total / 3600);
  const mm = String(Math.floor((total % 3600) / 60)).padStart(2, "0");
  const ss = String(total % 60).padStart(2, "0");
  return hours > 0 ? `${hours}:${mm}:${ss}` : `${mm}:${ss}`;
}

function QuestionInput({
  index,
  question,
  value,
  onChange,
}: {
  index: number;
  question: Question;
  value: string | undefined;
  onChange: (value: string) => void;
}) {
  const choices =
    question.type === "mcq"
      ? (question.options ?? []).map((o) => ({ value: o, label: o }))
      : question.type === "true_false"
        ? [
            { value: "true", label: "True" },
            { value: "false", label: "False" },
          ]
        : null;

  return (
    <Card className="p-4">
      <fieldset>
        <legend className="mb-3 text-lg font-medium whitespace-pre-wrap">
          {index + 1}. {question.body}
        </legend>
        {choices ? (
          <div className="space-y-1">
            {choices.map((choice, i) => (
              <label key={i} className="flex cursor-pointer items-center gap-3 rounded-lg px-2 py-2 hover:bg-black/5">
                <input
                  type="radio"
                  name={`question-${question.id}`}
                  value={choice.value}
                  checked={value === choice.value}
                  onChange={() => onChange(choice.value)}
                  className="size-5 shrink-0 accent-brand"
                />
                <span>{choice.label}</span>
              </label>
            ))}
          </div>
        ) : (
          <TextField label="Your answer" value={value ?? ""} onChange={(e) => onChange(e.target.value)} />
        )}
      </fieldset>
    </Card>
  );
}
