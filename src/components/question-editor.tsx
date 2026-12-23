"use client";

import { CircleMinus, Plus } from "lucide-react";
import { useState } from "react";
import type { QuestionDraft, QuestionType } from "@/lib/types";
import { FormModal } from "./overlay";
import { Button, IconButton, Segmented, TextField } from "./ui";

const MIN_OPTIONS = 2;
const MAX_OPTIONS = 6;
const DEFAULT_OPTIONS = 4;

/**
 * Writes or edits one question: multiple choice (2–6 options, one marked
 * correct), true/false, or short answer. Difficulty and topic, which only
 * AI drafts carry, pass through unchanged.
 */
export function QuestionEditorModal({
  initial,
  onSave,
  onClose,
}: {
  initial?: QuestionDraft;
  onSave: (draft: QuestionDraft) => void | Promise<void>;
  onClose: () => void;
}) {
  const [type, setType] = useState<QuestionType>(initial?.type ?? "mcq");
  const [body, setBody] = useState(initial?.body ?? "");
  const [options, setOptions] = useState<string[]>(() => {
    const given = initial?.options ?? [];
    const count = Math.min(Math.max(given.length || DEFAULT_OPTIONS, MIN_OPTIONS), MAX_OPTIONS);
    return Array.from({ length: count }, (_, i) => given[i] ?? "");
  });
  const [correctIndex, setCorrectIndex] = useState(() => {
    const index = initial?.options?.indexOf(initial.correct_answer) ?? 0;
    return index < 0 ? 0 : index;
  });
  const [trueFalse, setTrueFalse] = useState<"true" | "false">(
    initial?.type === "true_false" && initial.correct_answer === "false" ? "false" : "true",
  );
  const [shortAnswer, setShortAnswer] = useState(initial?.type === "short" ? initial.correct_answer : "");
  const [explanation, setExplanation] = useState(initial?.explanation ?? "");
  const [saving, setSaving] = useState(false);

  function removeOption(index: number) {
    if (options.length <= MIN_OPTIONS) return;
    setOptions(options.filter((_, i) => i !== index));
    if (correctIndex >= options.length - 1) setCorrectIndex(options.length - 2);
    else if (correctIndex > index) setCorrectIndex(correctIndex - 1);
  }

  async function submit() {
    const trimmedOptions = options.map((o) => o.trim());
    const draft: QuestionDraft = {
      type,
      body: body.trim(),
      options: type === "mcq" ? trimmedOptions : null,
      correct_answer:
        type === "mcq" ? trimmedOptions[correctIndex] : type === "true_false" ? trueFalse : shortAnswer.trim(),
      explanation: explanation.trim() || null,
      difficulty: initial?.difficulty ?? null,
      topic: initial?.topic ?? null,
    };
    setSaving(true);
    try {
      await onSave(draft);
    } finally {
      setSaving(false);
    }
  }

  return (
    <FormModal
      title={initial ? "Edit question" : "Add question"}
      onClose={onClose}
      onSubmit={submit}
      submitLabel={initial ? "Save" : "Add"}
      submitting={saving}
      wide
    >
      <Segmented
        label="Question type"
        value={type}
        onChange={setType}
        options={[
          { value: "mcq", label: "MCQ" },
          { value: "true_false", label: "True/False" },
          { value: "short", label: "Short" },
        ]}
      />
      <TextField
        label="Question"
        multiline
        rows={2}
        required
        autoFocus
        value={body}
        onChange={(e) => setBody(e.target.value as string)}
      />

      {type === "mcq" && (
        <fieldset className="space-y-2">
          <legend className="mb-2 text-sm text-ink-muted">Select the radio button next to the correct option.</legend>
          {options.map((option, i) => (
            <div key={i} className="flex items-center gap-2">
              <input
                type="radio"
                name="correct-option"
                aria-label={`Option ${i + 1} is correct`}
                checked={correctIndex === i}
                onChange={() => setCorrectIndex(i)}
                className="size-5 accent-brand"
              />
              <TextField
                className="flex-1"
                aria-label={`Option ${i + 1}`}
                placeholder={`Option ${i + 1}`}
                required
                value={option}
                onChange={(e) => setOptions(options.map((o, j) => (j === i ? e.target.value : o)))}
              />
              <IconButton
                label="Remove option"
                disabled={options.length <= MIN_OPTIONS}
                onClick={() => removeOption(i)}
              >
                <CircleMinus className="size-5" />
              </IconButton>
            </div>
          ))}
          <Button
            variant="text"
            icon={<Plus className="size-4" />}
            disabled={options.length >= MAX_OPTIONS}
            onClick={() => setOptions([...options, ""])}
          >
            Add option
          </Button>
        </fieldset>
      )}

      {type === "true_false" && (
        <Segmented
          label="Correct answer"
          value={trueFalse}
          onChange={setTrueFalse}
          options={[
            { value: "true", label: "True" },
            { value: "false", label: "False" },
          ]}
        />
      )}

      {type === "short" && (
        <TextField
          label="Correct answer"
          required
          value={shortAnswer}
          onChange={(e) => setShortAnswer(e.target.value)}
        />
      )}

      <TextField
        label="Explanation (optional)"
        multiline
        rows={2}
        value={explanation}
        onChange={(e) => setExplanation(e.target.value as string)}
      />
    </FormModal>
  );
}
