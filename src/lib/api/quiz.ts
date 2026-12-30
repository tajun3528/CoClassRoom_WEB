import { supabase } from "@/lib/supabase/client";
import type {
  Attempt,
  GradableAttempt,
  Question,
  QuestionDraft,
  QuestionType,
  Quiz,
  QuizAnswer,
  Rubric,
  TopicStat,
} from "@/lib/types";
import { invokeFunction, profileNames, rpc, single, unwrap } from "./core";

export async function listQuizzes(classroomId: string): Promise<Quiz[]> {
  return unwrap(
    await supabase()
      .from("quizzes")
      .select("*")
      .eq("classroom_id", classroomId)
      .order("created_at", { ascending: false }),
  ) as Quiz[];
}

export async function getQuiz(id: string): Promise<Quiz> {
  return single(await supabase().from("quizzes").select("*").eq("id", id).limit(1), "Quiz not found.");
}

export async function createQuiz(input: {
  classroomId: string;
  creatorId: string;
  title: string;
  durationMin: number | null;
}): Promise<Quiz> {
  return single(
    await supabase()
      .from("quizzes")
      .insert([
        {
          classroom_id: input.classroomId,
          creator_id: input.creatorId,
          title: input.title,
          mode: "assigned",
          source: "manual",
          duration_min: input.durationMin,
          due_at: null,
        },
      ])
      .select(),
    "Could not create the quiz.",
  );
}

export async function setQuizDueDate(id: string, dueAt: string | null): Promise<void> {
  unwrap(await supabase().from("quizzes").update({ due_at: dueAt }).eq("id", id));
}

/**
 * A practice quiz that belongs to the student alone, not to any classroom.
 * It's only created once its questions exist, and it never stays behind
 * without them: abandoned or failed generations used to leave empty quizzes
 * in the student's list.
 */
export async function createSelfEvalQuiz(creatorId: string, title: string, drafts: QuestionDraft[]): Promise<Quiz> {
  const quiz = single<Quiz>(
    await supabase()
      .from("quizzes")
      .insert([{ creator_id: creatorId, title, mode: "self_eval", source: "manual" }])
      .select(),
    "Could not create the quiz.",
  );
  try {
    await addQuestions(quiz.id, drafts, 0);
  } catch (e) {
    await supabase().from("quizzes").delete().eq("id", quiz.id);
    throw e;
  }
  return quiz;
}

export async function listSelfEvalQuizzes(creatorId: string): Promise<Quiz[]> {
  return unwrap(
    await supabase()
      .from("quizzes")
      .select("*")
      .eq("creator_id", creatorId)
      .eq("mode", "self_eval")
      .order("created_at", { ascending: false }),
  ) as Quiz[];
}

export async function getTopicStats(): Promise<TopicStat[]> {
  return rpc<TopicStat[]>("get_student_topic_stats");
}

export async function publishQuiz(id: string): Promise<void> {
  unwrap(await supabase().from("quizzes").update({ is_published: true }).eq("id", id));
}

/** The teacher's view of a quiz's questions, answers included. */
export async function listQuestionsForBuilder(quizId: string): Promise<Question[]> {
  return unwrap(
    await supabase().from("questions").select("*").eq("quiz_id", quizId).order("order_index", { ascending: true }),
  ) as Question[];
}

function questionValues(draft: QuestionDraft) {
  return {
    type: draft.type,
    body: draft.body,
    options: draft.options,
    correct_answer: draft.correct_answer,
    explanation: draft.explanation,
    difficulty: draft.difficulty,
    topic: draft.topic,
  };
}

/** Adds questions in one insert, so either all of them are saved or none. */
export async function addQuestions(quizId: string, drafts: QuestionDraft[], firstOrderIndex: number): Promise<void> {
  unwrap(
    await supabase()
      .from("questions")
      .insert(drafts.map((draft, i) => ({ quiz_id: quizId, ...questionValues(draft), order_index: firstOrderIndex + i }))),
  );
}

export async function addQuestion(quizId: string, draft: QuestionDraft, orderIndex: number): Promise<Question> {
  return single(
    await supabase()
      .from("questions")
      .insert([{ quiz_id: quizId, ...questionValues(draft), order_index: orderIndex }])
      .select(),
    "Could not add the question.",
  );
}

export async function updateQuestion(id: string, draft: QuestionDraft): Promise<Question> {
  return single(
    await supabase().from("questions").update(questionValues(draft)).eq("id", id).select(),
    "Question not found.",
  );
}

export async function deleteQuestion(id: string): Promise<void> {
  unwrap(await supabase().from("questions").delete().eq("id", id));
}

/** Asks the AI function for draft questions. Nothing is saved until the user accepts them. */
export async function generateQuestions(input: {
  /** Only recorded with the usage log; a new self-eval quiz has none yet. */
  quizId?: string;
  topic: string;
  count: number;
  difficulty: string;
  types: QuestionType[];
}): Promise<QuestionDraft[]> {
  const response = await invokeFunction<{ questions?: Partial<QuestionDraft>[] }>("generate-quiz-questions", input);
  return (response.questions ?? []).map((q) => ({
    type: q.type ?? "mcq",
    body: q.body ?? "",
    options: q.options ?? null,
    correct_answer: q.correct_answer ?? "",
    explanation: q.explanation ?? null,
    difficulty: q.difficulty ?? null,
    topic: q.topic ?? null,
  }));
}

/** Questions without answers: what a student sees while taking the quiz. */
export async function listQuestionsPublic(quizId: string): Promise<Question[]> {
  return unwrap(
    await supabase()
      .from("questions_public")
      .select("*")
      .eq("quiz_id", quizId)
      .order("order_index", { ascending: true }),
  ) as Question[];
}

/** Questions with answers, which the view only reveals once the caller has submitted. */
export async function listQuestionsReview(quizId: string): Promise<Question[]> {
  return unwrap(
    await supabase()
      .from("questions_review")
      .select("*")
      .eq("quiz_id", quizId)
      .order("order_index", { ascending: true }),
  ) as Question[];
}

export async function getInProgressAttempt(quizId: string, studentId: string): Promise<Attempt | null> {
  const rows = unwrap(
    await supabase()
      .from("attempts")
      .select("*")
      .eq("quiz_id", quizId)
      .eq("student_id", studentId)
      .is("submitted_at", null)
      .order("started_at", { ascending: false })
      .limit(1),
  ) as Attempt[];
  return rows[0] ?? null;
}

export async function startAttempt(quizId: string, studentId: string): Promise<Attempt> {
  return single(
    await supabase().from("attempts").insert([{ quiz_id: quizId, student_id: studentId }]).select(),
    "Could not start the quiz.",
  );
}

export async function getAttempt(id: string): Promise<Attempt> {
  return single(await supabase().from("attempts").select("*").eq("id", id).limit(1), "Attempt not found.");
}

export async function listAttemptsForQuiz(quizId: string): Promise<Attempt[]> {
  return unwrap(
    await supabase().from("attempts").select("*").eq("quiz_id", quizId).order("started_at", { ascending: false }),
  ) as Attempt[];
}

export async function saveAnswers(attemptId: string, responses: Record<string, string>): Promise<void> {
  const rows = Object.entries(responses).map(([questionId, response]) => ({
    attempt_id: attemptId,
    question_id: questionId,
    response,
  }));
  if (rows.length === 0) return;
  unwrap(await supabase().from("answers").upsert(rows, { onConflict: "attempt_id,question_id" }));
}

export async function listAnswersForAttempt(attemptId: string): Promise<QuizAnswer[]> {
  return unwrap(await supabase().from("answers").select("*").eq("attempt_id", attemptId)) as QuizAnswer[];
}

/** Grades and closes the attempt server-side, returning the score in percent. */
export async function submitAttempt(attemptId: string): Promise<number> {
  return rpc<number>("submit_attempt", { p_attempt_id: attemptId });
}

export async function listGradableAttempts(quizId: string): Promise<GradableAttempt[]> {
  const submitted = (await listAttemptsForQuiz(quizId)).filter((a) => a.submitted_at != null);
  if (submitted.length === 0) return [];
  const names = await profileNames(submitted.map((a) => a.student_id));
  return submitted.map((attempt) => ({
    attempt,
    studentName: names.get(attempt.student_id) ?? "Unknown student",
  }));
}

export async function listRubrics(quizId: string): Promise<Rubric[]> {
  return unwrap(
    await supabase().from("rubrics").select("*").eq("quiz_id", quizId).order("order_index", { ascending: true }),
  ) as Rubric[];
}

export async function addRubric(quizId: string, criterion: string, maxPoints: number, orderIndex: number): Promise<void> {
  unwrap(
    await supabase()
      .from("rubrics")
      .insert([{ quiz_id: quizId, criterion, max_points: maxPoints, order_index: orderIndex }]),
  );
}

export async function deleteRubric(id: string): Promise<void> {
  unwrap(await supabase().from("rubrics").delete().eq("id", id));
}

/** Marks a short answer right or wrong; the server recomputes the attempt's score. */
export async function gradeAnswer(answerId: string, isCorrect: boolean): Promise<number> {
  return rpc<number>("grade_answer", { p_answer_id: answerId, p_is_correct: isCorrect });
}
