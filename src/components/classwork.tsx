"use client";

import { Award, CalendarDays, CircleCheck, Paperclip, X } from "lucide-react";
import { useRef, useState, type FormEvent } from "react";
import { cn, defaultDueInputValue, fmtDateTime, fromLocalInputValue, toLocalInputValue } from "@/lib/utils";
import { FormModal, Modal, ModalActions } from "./overlay";
import { Button, Card, Chip, IconButton, Spinner, TextField } from "./ui";

/**
 * "Due Dec 23, 2026 11:59 PM" with a button to change it. Picking happens in
 * a dialog with a date-and-time field; the change is reported as ISO or null.
 */
export function DueDateRow({
  value,
  onChange,
  emptyLabel = "No due date",
  buttonLabel = "Set due date",
  saving = false,
}: {
  value: string | null;
  onChange: (iso: string | null) => void;
  emptyLabel?: string;
  buttonLabel?: string;
  saving?: boolean;
}) {
  const [open, setOpen] = useState(false);
  return (
    <div className="flex items-center gap-3 py-1">
      <CalendarDays className="size-5 shrink-0 text-ink-muted" aria-hidden />
      <span className="flex-1 text-[15px]">{value ? `Due ${fmtDateTime(value)}` : emptyLabel}</span>
      {saving && <Spinner className="size-4 text-ink-muted" />}
      <Button variant="text" onClick={() => setOpen(true)}>
        {buttonLabel}
      </Button>
      {open && (
        <DueDateModal
          title={buttonLabel}
          value={value}
          onClose={() => setOpen(false)}
          onSave={(iso) => {
            setOpen(false);
            onChange(iso);
          }}
        />
      )}
    </div>
  );
}

function DueDateModal({
  title,
  value,
  onClose,
  onSave,
}: {
  title: string;
  value: string | null;
  onClose: () => void;
  onSave: (iso: string | null) => void;
}) {
  const [input, setInput] = useState(() => (value ? toLocalInputValue(value) : defaultDueInputValue()));
  function submit(e: FormEvent) {
    e.preventDefault();
    onSave(fromLocalInputValue(input));
  }
  return (
    <Modal title={title} onClose={onClose}>
      <form onSubmit={submit} className="space-y-4">
        <TextField
          label="Date and time"
          type="datetime-local"
          required
          value={input}
          onChange={(e) => setInput(e.target.value)}
        />
        <ModalActions>
          {value && (
            <Button variant="text" className="mr-auto text-danger hover:bg-danger-soft" onClick={() => onSave(null)}>
              Remove
            </Button>
          )}
          <Button variant="text" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit">Save</Button>
        </ModalActions>
      </form>
    </Modal>
  );
}

/** The attached material of an assignment or team task: open, remove, or attach one. */
export function MaterialRow({
  fileName,
  onOpen,
  onAttach,
  onRemove,
  attaching,
}: {
  fileName: string | null;
  onOpen: () => void;
  onAttach: (file: File) => void;
  onRemove: () => void;
  attaching: boolean;
}) {
  const input = useRef<HTMLInputElement>(null);
  return (
    <div className="flex items-center gap-3 py-1">
      <Paperclip className="size-5 shrink-0 text-ink-muted" aria-hidden />
      {fileName ? (
        <>
          <button type="button" onClick={onOpen} className="min-w-0 flex-1 truncate text-left text-[15px] text-brand hover:underline">
            {fileName}
          </button>
          <IconButton label="Remove material" onClick={onRemove}>
            <X className="size-5" />
          </IconButton>
        </>
      ) : (
        <>
          <span className="flex-1 text-[15px] text-ink-muted">No material attached</span>
          <Button variant="text" loading={attaching} onClick={() => input.current?.click()}>
            Attach material
          </Button>
          <input
            ref={input}
            type="file"
            hidden
            onChange={(e) => {
              const file = e.target.files?.[0];
              e.target.value = "";
              if (file) onAttach(file);
            }}
          />
        </>
      )}
    </div>
  );
}

/** Grade and feedback for one submission, as in the Flutter grading dialogs. */
export function GradeModal({
  title,
  textResponse,
  attachmentLabel,
  onOpenAttachment,
  initialGrade,
  initialFeedback,
  onSave,
  onClose,
}: {
  title: string;
  textResponse: string | null;
  attachmentLabel?: string;
  onOpenAttachment?: () => void;
  initialGrade: number | null;
  initialFeedback: string | null;
  onSave: (grade: number, feedback: string | null) => Promise<boolean>;
  onClose: () => void;
}) {
  const [grade, setGrade] = useState(initialGrade?.toString() ?? "");
  const [feedback, setFeedback] = useState(initialFeedback ?? "");
  const [saving, setSaving] = useState(false);

  async function submit() {
    setSaving(true);
    const saved = await onSave(Number(grade), feedback.trim() || null);
    setSaving(false);
    if (saved) onClose();
  }

  return (
    <FormModal title={title} onClose={onClose} onSubmit={submit} submitLabel="Save grade" submitting={saving}>
      {textResponse && <p className="whitespace-pre-wrap">{textResponse}</p>}
      {onOpenAttachment && (
        <Chip icon={<Paperclip className="size-4 text-ink-muted" aria-hidden />} onClick={onOpenAttachment}>
          {attachmentLabel ?? "Open attachment"}
        </Chip>
      )}
      <TextField
        label="Grade"
        type="number"
        step="any"
        required
        value={grade}
        onChange={(e) => setGrade(e.target.value)}
      />
      <TextField
        label="Feedback (optional)"
        multiline
        rows={3}
        value={feedback}
        onChange={(e) => setFeedback(e.target.value as string)}
      />
    </FormModal>
  );
}

/**
 * Writing up work to turn in: a text response and/or one file. Used for
 * assignment submissions and team reports.
 */
export function WorkForm({
  heading,
  placeholder,
  initialText,
  existingFileName,
  isResubmit,
  onSubmit,
  onCancel,
}: {
  heading: string;
  placeholder: string;
  initialText: string;
  existingFileName: string | null;
  isResubmit: boolean;
  /** Resolves true once turned in. */
  onSubmit: (text: string | null, file: File | null) => Promise<boolean>;
  onCancel?: () => void;
}) {
  const [text, setText] = useState(initialText);
  const [file, setFile] = useState<File | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const input = useRef<HTMLInputElement>(null);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    const done = await onSubmit(text.trim() || null, file);
    setSubmitting(false);
    if (done) setFile(null);
  }

  return (
    <form onSubmit={submit} className="space-y-3">
      <h2 className="text-lg font-medium">{heading}</h2>
      <TextField
        aria-label={heading}
        placeholder={placeholder}
        multiline
        rows={5}
        value={text}
        onChange={(e) => setText(e.target.value as string)}
      />
      <div>
        {file ? (
          <Chip icon={<Paperclip className="size-4 text-ink-muted" aria-hidden />} onRemove={() => setFile(null)}>
            {file.name}
          </Chip>
        ) : existingFileName ? (
          <Chip icon={<Paperclip className="size-4 text-ink-muted" aria-hidden />}>{existingFileName}</Chip>
        ) : (
          <Button variant="outlined" icon={<Paperclip className="size-4" />} onClick={() => input.current?.click()}>
            Attach file
          </Button>
        )}
        <input
          ref={input}
          type="file"
          hidden
          onChange={(e) => {
            setFile(e.target.files?.[0] ?? null);
            e.target.value = "";
          }}
        />
      </div>
      <div className="flex gap-2 pt-1">
        <Button type="submit" loading={submitting}>
          {isResubmit ? "Resubmit" : "Turn in"}
        </Button>
        {onCancel && (
          <Button variant="text" onClick={onCancel}>
            Cancel
          </Button>
        )}
      </div>
    </form>
  );
}

/** Turned-in work: status or grade, the response, the file, and any feedback. */
export function SubmittedCard({
  grade,
  points,
  textResponse,
  attachmentLabel,
  onOpenAttachment,
  feedback,
  onEdit,
}: {
  grade: number | null;
  points?: number;
  textResponse: string | null;
  attachmentLabel?: string;
  onOpenAttachment?: () => void;
  feedback: string | null;
  onEdit?: () => void;
}) {
  const graded = grade != null;
  const Icon = graded ? Award : CircleCheck;
  return (
    <Card className="space-y-3 p-4">
      <p className="flex items-center gap-2 text-lg font-medium">
        <Icon className={cn("size-5", graded ? "text-[#ffa000]" : "text-brand")} aria-hidden />
        {graded ? `Graded: ${grade}${points != null ? `/${points}` : ""}` : "Turned in"}
      </p>
      {textResponse && <p className="whitespace-pre-wrap">{textResponse}</p>}
      {onOpenAttachment && (
        <Chip icon={<Paperclip className="size-4 text-ink-muted" aria-hidden />} onClick={onOpenAttachment}>
          {attachmentLabel ?? "Attachment"}
        </Chip>
      )}
      {graded && feedback && (
        <div>
          <p className="text-sm font-medium text-ink-muted">Feedback</p>
          <p className="whitespace-pre-wrap">{feedback}</p>
        </div>
      )}
      {onEdit && (
        <Button variant="text" className="-ml-3" onClick={onEdit}>
          Edit submission
        </Button>
      )}
    </Card>
  );
}
