"use client";

import { useRouter } from "next/navigation";
import { useSession } from "@/components/auth";
import { PageHeader } from "@/components/chrome";
import { QuestionGenerator } from "@/components/question-generator";
import { createSelfEvalQuiz } from "@/lib/api/quiz";
import { useInvalidate } from "@/lib/hooks";
import { qk } from "@/lib/queries";
import { plural } from "@/lib/utils";

/**
 * A new self-eval quiz: generate questions on a topic, then go straight into
 * the attempt. The quiz is only created, named after the topic, once the
 * student starts it.
 */
export default function NewSelfEvalQuizPage() {
  const { profile } = useSession();
  const router = useRouter();
  const invalidate = useInvalidate();

  return (
    <>
      <PageHeader title="New self-quiz" />
      <QuestionGenerator
        addLabel={(count) => `Start quiz (${plural(count, "question")})`}
        onAdd={async (drafts, topic) => {
          const quiz = await createSelfEvalQuiz(profile.id, topic, drafts);
          void invalidate(qk.selfEvalQuizzes(profile.id));
          router.replace(`/quiz/${quiz.id}/attempt`);
        }}
      />
    </>
  );
}
