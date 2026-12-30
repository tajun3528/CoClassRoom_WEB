"use client";

import { useParams, useRouter } from "next/navigation";
import { PageHeader } from "@/components/chrome";
import { QuestionGenerator } from "@/components/question-generator";
import { addQuestions } from "@/lib/api/quiz";
import { useInvalidate } from "@/lib/hooks";
import { qk, useBuilderQuestions } from "@/lib/queries";
import { plural } from "@/lib/utils";

/** Adds AI-generated questions to a teacher's quiz. Self-eval quizzes start at /self-eval/new. */
export default function AiGeneratePage() {
  const { id: quizId } = useParams<{ id: string }>();
  const router = useRouter();
  const invalidate = useInvalidate();
  const existing = useBuilderQuestions(quizId);

  return (
    <>
      <PageHeader title="Generate with AI" />
      <QuestionGenerator
        quizId={quizId}
        addLabel={(count) => `Add ${plural(count, "question")}`}
        onAdd={async (drafts) => {
          await addQuestions(quizId, drafts, existing.data?.length ?? 0);
          void invalidate(qk.builderQuestions(quizId), qk.reviewQuestions(quizId), qk.quiz(quizId));
          if (window.history.length > 1) router.back();
          else router.replace(`/quiz/${quizId}/build`);
        }}
      />
    </>
  );
}
