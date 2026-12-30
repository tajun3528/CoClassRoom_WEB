"use client";

import { EllipsisVertical } from "lucide-react";
import {
  createContext,
  use,
  useCallback,
  useEffect,
  useId,
  useRef,
  useState,
  type FormEvent,
  type ReactNode,
} from "react";
import { createPortal } from "react-dom";
import { cn } from "@/lib/utils";
import { Button, IconButton } from "./ui";

/**
 * A modal dialog on the native `<dialog>` element, which brings focus
 * trapping, Escape to close and an inert background. Render it only while it
 * should be open; it opens on mount, so its form state starts fresh each time.
 *
 * It renders at the end of <body>, so a modal opened from inside a page's form
 * (like the due date picker in the assignment editor) never nests one <form>
 * in another: the browser would then submit natively and reload the page.
 */
export function Modal({
  title,
  onClose,
  children,
  wide = false,
}: {
  title: ReactNode;
  onClose: () => void;
  children: ReactNode;
  wide?: boolean;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const pressedBackdrop = useRef(false);
  // Names the dialog after its title, so screen readers announce it on open.
  const titleId = useId();

  useEffect(() => {
    const dialog = ref.current;
    dialog?.showModal();
    return () => dialog?.close();
  }, []);

  return createPortal(
    <dialog
      ref={ref}
      aria-labelledby={titleId}
      // React still bubbles events out of a portal to the components that
      // rendered it: keep a modal's form submit from also submitting theirs.
      onSubmit={(e) => e.stopPropagation()}
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      onMouseDown={(e) => {
        pressedBackdrop.current = e.target === e.currentTarget;
      }}
      onClick={(e) => {
        if (pressedBackdrop.current && e.target === e.currentTarget) onClose();
      }}
      className={cn(
        "m-auto max-h-[calc(100dvh-2rem)] w-[calc(100%-2rem)] overflow-y-auto rounded-3xl bg-white p-0 text-ink shadow-2xl",
        wide ? "max-w-xl" : "max-w-md",
      )}
    >
      <div className="p-6">
        <h2 id={titleId} className="mb-5 text-2xl font-normal">
          {title}
        </h2>
        {children}
      </div>
    </dialog>,
    document.body,
  );
}

/** A modal whose body is a form, with Cancel and a submit button. */
export function FormModal({
  title,
  onClose,
  onSubmit,
  submitLabel,
  submitting = false,
  children,
  wide,
}: {
  title: ReactNode;
  onClose: () => void;
  onSubmit: () => void | Promise<void>;
  submitLabel: string;
  submitting?: boolean;
  children: ReactNode;
  wide?: boolean;
}) {
  function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    void onSubmit();
  }
  return (
    <Modal title={title} onClose={onClose} wide={wide}>
      <form onSubmit={handleSubmit} className="space-y-4">
        {children}
        <ModalActions>
          <Button variant="text" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" loading={submitting}>
            {submitLabel}
          </Button>
        </ModalActions>
      </form>
    </Modal>
  );
}

export function ModalActions({ children }: { children: ReactNode }) {
  return <div className="flex flex-wrap justify-end gap-2 pt-2">{children}</div>;
}

/** "Are you sure?" with a destructive or neutral confirm button. */
export function ConfirmModal({
  title,
  message,
  confirmLabel,
  danger = false,
  onConfirm,
  onClose,
}: {
  title: string;
  message: string;
  confirmLabel: string;
  danger?: boolean;
  onConfirm: () => void;
  onClose: () => void;
}) {
  return (
    <Modal title={title} onClose={onClose}>
      <p className="text-ink-muted">{message}</p>
      <ModalActions>
        <Button variant="text" onClick={onClose}>
          Cancel
        </Button>
        <Button
          variant={danger ? "danger" : "filled"}
          onClick={() => {
            onClose();
            onConfirm();
          }}
        >
          {confirmLabel}
        </Button>
      </ModalActions>
    </Modal>
  );
}

export interface MenuItem {
  label: string;
  onSelect: () => void;
  danger?: boolean;
}

/** An overflow (⋮) menu. */
export function Menu({
  items,
  label = "More options",
  tone = "default",
}: {
  items: MenuItem[];
  label?: string;
  tone?: "default" | "light";
}) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    function onPointerDown(e: PointerEvent) {
      if (!ref.current?.contains(e.target as Node)) setOpen(false);
    }
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") setOpen(false);
    }
    document.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [open]);

  if (items.length === 0) return null;
  return (
    <div ref={ref} className="relative">
      <IconButton
        label={label}
        tone={tone}
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={() => setOpen((o) => !o)}
      >
        <EllipsisVertical className="size-5" />
      </IconButton>
      {open && (
        <div
          role="menu"
          className="absolute top-full right-0 z-30 mt-1 min-w-56 rounded-lg border border-line bg-white py-1 shadow-lg"
        >
          {items.map((item) => (
            <button
              key={item.label}
              type="button"
              role="menuitem"
              onClick={() => {
                setOpen(false);
                item.onSelect();
              }}
              className={cn(
                "block w-full px-4 py-2.5 text-left text-sm hover:bg-black/5",
                item.danger ? "text-danger" : "text-ink",
              )}
            >
              {item.label}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

export function Tabs<T extends string>({
  tabs,
  value,
  onChange,
  label,
  color,
}: {
  tabs: { value: T; label: string }[];
  value: T;
  onChange: (value: T) => void;
  label: string;
  /** The selected tab's color; the brand green when not given. */
  color?: string;
}) {
  return (
    <div
      role="tablist"
      aria-label={label}
      className="flex overflow-x-auto border-b border-line bg-white px-2 [scrollbar-width:none]"
    >
      {tabs.map((tab) => {
        const selected = tab.value === value;
        return (
          <button
            key={tab.value}
            type="button"
            role="tab"
            aria-selected={selected}
            onClick={() => onChange(tab.value)}
            className={cn(
              "relative shrink-0 px-4 py-3.5 text-sm font-medium transition-colors",
              selected ? "text-brand" : "text-ink-muted hover:text-ink",
            )}
            style={selected && color ? { color } : undefined}
          >
            {tab.label}
            {selected && (
              <span
                className="absolute inset-x-2 bottom-0 h-[3px] rounded-t bg-brand"
                style={color ? { backgroundColor: color } : undefined}
              />
            )}
          </button>
        );
      })}
    </div>
  );
}

type Toast = { id: number; message: string };

const ToastContext = createContext<(message: string) => void>(() => {});

/** Shows a snackbar message, like Flutter's ScaffoldMessenger. */
export function useToast() {
  return use(ToastContext);
}

let nextToastId = 0;

/**
 * Snackbars live in a manual popover, so they join the top layer above any
 * open modal dialog instead of hiding behind its backdrop.
 */
export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<Toast[]>([]);
  const ref = useRef<HTMLDivElement>(null);

  const show = useCallback((message: string) => {
    const id = ++nextToastId;
    setToasts((current) => [...current.slice(-2), { id, message }]);
    setTimeout(() => setToasts((current) => current.filter((t) => t.id !== id)), 4000);
  }, []);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (el.matches(":popover-open")) el.hidePopover();
    if (toasts.length > 0) el.showPopover();
  }, [toasts]);

  return (
    <ToastContext value={show}>
      {children}
      <div
        ref={ref}
        popover="manual"
        aria-live="polite"
        className="inset-auto bottom-6 left-1/2 m-0 flex -translate-x-1/2 flex-col items-center gap-2 overflow-visible border-0 bg-transparent p-0"
      >
        {toasts.map((t) => (
          <div
            key={t.id}
            role="status"
            className="max-w-[min(90vw,36rem)] rounded-md bg-[#323232] px-4 py-3 text-sm text-white shadow-lg"
          >
            {t.message}
          </div>
        ))}
      </div>
    </ToastContext>
  );
}
