"use client";

import { useQuery } from "@tanstack/react-query";
import { ClipboardCheck, Plus, Sparkles, Trash2 } from "lucide-react";
import { useParams, useRouter } from "next/navigation";
import { useState } from "react";
import { PageHeader } from "@/components/chrome";
import { DueDateRow } from "@/components/classwork";
import { FormModal, Tabs, useToast } from "@/components/overlay";
import { QuestionEditorModal } from "@/components/question-editor";
import { Avatar, Button, Card, Fab, FabArea, IconButton, ListItem, Page, QueryView, TextField } from "@/components/ui";
import { notifyClassroom } from "@/lib/api/classroom";
import {
  addQuestion,
  addRubric,
  deleteQuestion,
  deleteRubric,
  listRubrics,
  publishQuiz,
  setQuizDueDate,
  updateQuestion,
} from "@/lib/api/quiz";
import { useAction, useInvalidate } from "@/lib/hooks";
import { qk, useBuilderQuestions, useQuiz } from "@/lib/queries";
import type { Question, QuestionDraft } from "@/lib/types";
import { questionTypeLabel } from "@/lib/utils";

type Tab = "questions" | "rubric";
type Editing = { mode: "new" } | { mode: "edit"; question: Question } | null;

export default function QuizBuilderPage() {
  const { id: quizId } = useParams<{ id: string }>();
  const router = useRouter();
  const quiz = useQuiz(quizId);
  const questions = useBuilderQuestions(quizId);
  const rubrics = useQuery({ queryKey: qk.rubrics(quizId), queryFn: () => listRubrics(quizId) });
  const invalidate = useInvalidate();
  const toast = useToast();
  const publish = useAction();
  const dueDate = useAction();
  const { run } = useAction();
  const [tab, setTab] = useState<Tab>("questions");
  const [editing, setEditing] = useState<Editing>(null);
  const [addingCriterion, setAddingCriterion] = useState(false);

  // Grading and result screens read the questions through their own query.
  const refreshQuestions = () => invalidate(qk.builderQuestions(quizId), qk.reviewQuestions(quizId));
  // The classroom's quiz list shows each quiz's status and due date too.
  const refreshQuiz = () =>
    invalidate(qk.quiz(quizId), ...(quiz.data?.classroom_id ? [qk.quizzes(quiz.data.classroom_id)] : []));

  async function saveQuestion(draft: QuestionDraft) {
    const saved = await run(async () => {
      if (editing?.mode === "edit") await updateQuestion(editing.question.id, draft);
      else await addQuestion(quizId, draft, questions.data?.length ?? 0);
      return true;
    });
    if (!saved) return;
    setEditing(null);
    void refreshQuestions();
  }

  async function removeQuestion(id: string) {
    await run(() => deleteQuestion(id));
    void refreshQuestions();
  }

  async function removeCriterion(id: string) {
    await run(() => deleteRubric(id));
    void invalidate(qk.rubrics(quizId));
  }

  async function changeDueDate(dueAt: string | null) {
    await dueDate.run(() => setQuizDueDate(quizId, dueAt));
    void refreshQuiz();
  }

  async function publishNow() {
    if (!quiz.data) return;
    if ((questions.data?.length ?? 0) === 0) {
      toast("Add at least one question before publishing.");
      return;
    }
    const published = await publish.run(async () => {
      await publishQuiz(quizId);
      return true;
    }, "Quiz published");
    if (!published) return;
    void refreshQuiz();
    if (quiz.data.classroom_id) void notifyClassroom(quiz.data.classroom_id, "New quiz available", quiz.data.title);
  }

  return (
    <>
      <PageHeader
        title={quiz.data?.title ?? (quiz.error ? "Quiz" : "")}
        actions={
          <>
            <IconButton label="Grade responses" onClick={() => router.push(`/quiz/${quizId}/grade`)}>
              <ClipboardCheck className="size-5" />
            </IconButton>
            {quiz.data &&
              (quiz.data.is_published ? (
                <span className="px-4 text-sm text-ink-muted">Published</span>
              ) : (
                <Button variant="text" loading={publish.pending} onClick={() => void publishNow()}>
                  Publish
                </Button>
              ))}
          </>
        }
      >
        <Tabs
          label="Quiz sections"
          value={tab}
          onChange={setTab}
          tabs={[
            { value: "questions", label: "Questions" },
            { value: "rubric", label: "Rubric" },
          ]}
        />
      </PageHeader>

      <Page>
        {quiz.data && (
          <DueDateRow value={quiz.data.due_at} onChange={(v) => void changeDueDate(v)} saving={dueDate.pending} />
        )}

        {tab === "questions" ? (
          <QueryView query={questions}>
            {(list) =>
              list.length === 0 ? (
                <p className="py-24 text-center text-ink-muted">No questions yet. Add one, or generate with AI.</p>
              ) : (
                <div className="mt-2 space-y-3">
                  {list.map((q, index) => (
                    <Card key={q.id}>
                      <ListItem
                        onClick={() => setEditing({ mode: "edit", question: q })}
                        leading={<Avatar solid={false}>{index + 1}</Avatar>}
                        title={q.body}
                        subtitle={questionTypeLabel(q.type)}
                        trailing={
                          <IconButton label="Delete question" onClick={() => void removeQuestion(q.id)}>
                            <Trash2 className="size-5" />
                          </IconButton>
                        }
                      />
                    </Card>
                  ))}
                </div>
              )
            }
          </QueryView>
        ) : (
          <QueryView query={rubrics}>
            {(list) =>
              list.length === 0 ? (
                <p className="px-6 py-24 text-center text-ink-muted">
                  No rubric yet. Add criteria to guide grading of short-answer questions.
                </p>
              ) : (
                <div className="mt-2 space-y-3">
                  {list.map((r) => (
                    <Card key={r.id}>
                      <ListItem
                        title={r.criterion}
                        subtitle={`${r.max_points} points`}
                        trailing={
                          <IconButton label="Delete criterion" onClick={() => void removeCriterion(r.id)}>
                            <Trash2 className="size-5" />
                          </IconButton>
                        }
                      />
                    </Card>
                  ))}
                </div>
              )
            }
          </QueryView>
        )}
      </Page>

      <FabArea>
        {tab === "questions" ? (
          <>
            <Fab icon={<Sparkles className="size-5" />} href={`/quiz/${quizId}/generate`}>
              Generate with AI
            </Fab>
            <Fab icon={<Plus className="size-6" aria-label="Add question" />} onClick={() => setEditing({ mode: "new" })} />
          </>
        ) : (
          <Fab icon={<Plus className="size-5" />} onClick={() => setAddingCriterion(true)}>
            Add criterion
          </Fab>
        )}
      </FabArea>

      {editing && (
        <QuestionEditorModal
          initial={
            editing.mode === "edit"
              ? {
                  type: editing.question.type,
                  body: editing.question.body,
                  options: editing.question.options,
                  correct_answer: editing.question.correct_answer ?? "",
                  explanation: editing.question.explanation,
                  difficulty: editing.question.difficulty,
                  topic: editing.question.topic,
                }
              : undefined
          }
          onSave={saveQuestion}
          onClose={() => setEditing(null)}
        />
      )}
      {addingCriterion && (
        <AddCriterionModal
          quizId={quizId}
          orderIndex={rubrics.data?.length ?? 0}
          onClose={() => setAddingCriterion(false)}
        />
      )}
    </>
  );
}

function AddCriterionModal({ quizId, orderIndex, onClose }: { quizId: string; orderIndex: number; onClose: () => void }) {
  const [criterion, setCriterion] = useState("");
  const [points, setPoints] = useState("5");
  const invalidate = useInvalidate();
  const { pending, run } = useAction();

  async function submit() {
    const added = await run(async () => {
      await addRubric(quizId, criterion.trim(), Number.parseInt(points, 10), orderIndex);
      return true;
    });
    if (!added) return;
    void invalidate(qk.rubrics(quizId));
    onClose();
  }

  return (
    <FormModal title="Add rubric criterion" onClose={onClose} onSubmit={submit} submitLabel="Add" submitting={pending}>
      <TextField
        label="Criterion"
        multiline
        rows={2}
        required
        autoFocus
        value={criterion}
        onChange={(e) => setCriterion(e.target.value as string)}
      />
      <TextField
        label="Max points"
        type="number"
        required
        min={1}
        step={1}
        value={points}
        onChange={(e) => setPoints(e.target.value)}
      />
    </FormModal>
  );
}
