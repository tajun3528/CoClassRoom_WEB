"use client";

import { Check, Pencil, Sparkles } from "lucide-react";
import { useParams, useRouter, useSearchParams } from "next/navigation";
import { useState, type FormEvent } from "react";
import { PageHeader } from "@/components/chrome";
import { useToast } from "@/components/overlay";
import { QuestionEditorModal } from "@/components/question-editor";
import { Button, Card, IconButton, Page, Segmented, TextField } from "@/components/ui";
import { addQuestion, generateQuestions, renameQuiz } from "@/lib/api/quiz";
import { useAction, useInvalidate } from "@/lib/hooks";
import { qk, useBuilderQuestions } from "@/lib/queries";
import type { QuestionDraft, QuestionType } from "@/lib/types";
import { cn, plural, questionTypeLabel } from "@/lib/utils";

type Difficulty = "easy" | "medium" | "hard" | "mixed";
const ALL_TYPES: QuestionType[] = ["mcq", "true_false", "short"];

export default function AiGeneratePage() {
  const { id: quizId } = useParams<{ id: string }>();
  // Self-eval quizzes have no builder or publish step: once the questions
  // are added, the student goes straight into the attempt.
  const selfEval = useSearchParams().get("selfEval") === "true";
  const router = useRouter();
  const toast = useToast();
  const invalidate = useInvalidate();
  const existing = useBuilderQuestions(quizId);
  const generating = useAction();
  const adding = useAction();

  const [topic, setTopic] = useState("");
  const [count, setCount] = useState(5);
  const [difficulty, setDifficulty] = useState<Difficulty>("mixed");
  const [types, setTypes] = useState<QuestionType[]>(ALL_TYPES);
  const [drafts, setDrafts] = useState<QuestionDraft[] | null>(null);
  const [included, setIncluded] = useState<boolean[]>([]);
  const [editingIndex, setEditingIndex] = useState<number | null>(null);

  function toggleType(type: QuestionType) {
    setTypes(types.includes(type) ? types.filter((t) => t !== type) : ALL_TYPES.filter((t) => t === type || types.includes(t)));
  }

  async function generate(e: FormEvent) {
    e.preventDefault();
    if (types.length === 0) {
      toast("Pick at least one question type.");
      return;
    }
    const generated = await generating.run(() =>
      generateQuestions({ quizId, topic: topic.trim(), count, difficulty, types }),
    );
    if (!generated) return;
    setDrafts(generated);
    setIncluded(generated.map(() => true));
  }

  async function addSelected() {
    if (!drafts) return;
    const selected = drafts.filter((_, i) => included[i]);
    if (selected.length === 0) {
      toast("Select at least one question to add.");
      return;
    }
    const done = await adding.run(async () => {
      let orderIndex = existing.data?.length ?? 0;
      for (const draft of selected) await addQuestion(quizId, draft, orderIndex++);
      if (selfEval) await renameQuiz(quizId, topic.trim());
      return true;
    });
    void invalidate(qk.builderQuestions(quizId), qk.reviewQuestions(quizId), qk.quiz(quizId));
    if (!done) return;
    if (selfEval) router.replace(`/quiz/${quizId}/attempt`);
    else if (window.history.length > 1) router.back();
    else router.replace(`/quiz/${quizId}/build`);
  }

  const selectedCount = included.filter(Boolean).length;

  return (
    <>
      <PageHeader title="Generate with AI" />
      {drafts == null ? (
        <Page className="max-w-2xl">
          <form onSubmit={generate} className="space-y-6">
            <TextField
              label="Topic"
              placeholder="e.g. Photosynthesis, The French Revolution"
              required
              autoFocus
              value={topic}
              onChange={(e) => setTopic(e.target.value)}
            />
            <label className="block">
              <span className="mb-1.5 block text-sm font-medium text-ink-muted">Number of questions: {count}</span>
              <input
                type="range"
                min={1}
                max={15}
                step={1}
                value={count}
                onChange={(e) => setCount(Number(e.target.value))}
                className="w-full accent-brand"
              />
            </label>
            <div>
              <span className="mb-1.5 block text-sm font-medium text-ink-muted">Difficulty</span>
              <Segmented
                label="Difficulty"
                value={difficulty}
                onChange={setDifficulty}
                options={[
                  { value: "easy", label: "Easy" },
                  { value: "medium", label: "Medium" },
                  { value: "hard", label: "Hard" },
                  { value: "mixed", label: "Mixed" },
                ]}
              />
            </div>
            <div>
              <span className="mb-1.5 block text-sm font-medium text-ink-muted">Question types</span>
              <div className="flex flex-wrap gap-2">
                {ALL_TYPES.map((type) => {
                  const selected = types.includes(type);
                  return (
                    <button
                      key={type}
                      type="button"
                      aria-pressed={selected}
                      onClick={() => toggleType(type)}
                      className={cn(
                        "inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-sm transition-colors",
                        selected ? "border-brand-soft bg-brand-soft text-brand-dark" : "border-line bg-white hover:bg-black/5",
                      )}
                    >
                      {selected && <Check className="size-4" aria-hidden />}
                      {questionTypeLabel(type, true)}
                    </button>
                  );
                })}
              </div>
            </div>
            <Button
              type="submit"
              className="w-full"
              loading={generating.pending}
              icon={<Sparkles className="size-4" />}
            >
              Generate
            </Button>
          </form>
        </Page>
      ) : (
        <>
          <Page className="max-w-3xl pb-32">
            <div className="space-y-3">
              {drafts.map((draft, i) => (
                <Card key={i} className="flex items-start gap-3 p-4">
                  <input
                    type="checkbox"
                    aria-label={`Include question ${i + 1}`}
                    checked={included[i]}
                    onChange={(e) => setIncluded(included.map((v, j) => (j === i ? e.target.checked : v)))}
                    className="mt-1 size-5 shrink-0 accent-brand"
                  />
                  <div className="min-w-0 flex-1">
                    <p className="whitespace-pre-wrap">{draft.body}</p>
                    <p className="mt-1 text-sm text-ink-muted">
                      {questionTypeLabel(draft.type, true)}
                      {draft.difficulty && ` · ${draft.difficulty}`}
                    </p>
                    <p className="text-sm text-ink-muted">Answer: {draft.correct_answer}</p>
                  </div>
                  <IconButton label="Edit question" onClick={() => setEditingIndex(i)}>
                    <Pencil className="size-5" />
                  </IconButton>
                </Card>
              ))}
            </div>
          </Page>
          <div className="fixed inset-x-0 bottom-0 z-10 border-t border-line bg-white">
            <div className="mx-auto flex max-w-3xl gap-3 p-4">
              <Button variant="outlined" className="flex-1" disabled={adding.pending} onClick={() => setDrafts(null)}>
                Regenerate
              </Button>
              <Button className="flex-[2]" loading={adding.pending} onClick={() => void addSelected()}>
                {selfEval ? `Start quiz (${plural(selectedCount, "question")})` : `Add ${plural(selectedCount, "question")}`}
              </Button>
            </div>
          </div>
        </>
      )}

      {drafts && editingIndex != null && (
        <QuestionEditorModal
          initial={drafts[editingIndex]}
          onSave={(draft) => {
            setDrafts(drafts.map((d, i) => (i === editingIndex ? draft : d)));
            setEditingIndex(null);
          }}
          onClose={() => setEditingIndex(null)}
        />
      )}
    </>
  );
}
