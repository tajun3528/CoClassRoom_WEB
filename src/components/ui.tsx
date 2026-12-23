"use client";

import Link from "next/link";
import { LoaderCircle } from "lucide-react";
import type { ComponentProps, ReactNode } from "react";
import { cn, initialOf, withAlpha } from "@/lib/utils";

type ButtonVariant = "filled" | "outlined" | "text" | "danger";

const buttonBase =
  "inline-flex h-10 shrink-0 items-center justify-center gap-2 rounded-full text-sm font-medium transition-colors " +
  "disabled:pointer-events-none disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand";

const buttonVariants: Record<ButtonVariant, string> = {
  filled: "bg-brand px-6 text-white hover:bg-brand-dark",
  outlined: "border border-line bg-white px-6 text-brand hover:bg-brand-soft",
  text: "px-3 text-brand hover:bg-brand-soft",
  danger: "bg-danger-soft px-6 text-danger hover:bg-[#fad2cf]",
};

export function Button({
  variant = "filled",
  loading = false,
  icon,
  className,
  children,
  disabled,
  ...props
}: ComponentProps<"button"> & { variant?: ButtonVariant; loading?: boolean; icon?: ReactNode }) {
  return (
    <button
      type="button"
      className={cn(buttonBase, buttonVariants[variant], className)}
      disabled={disabled || loading}
      {...props}
    >
      {loading ? <Spinner className="size-4" /> : icon}
      {children}
    </button>
  );
}

export function ButtonLink({
  variant = "filled",
  icon,
  className,
  children,
  ...props
}: ComponentProps<typeof Link> & { variant?: ButtonVariant; icon?: ReactNode }) {
  return (
    <Link className={cn(buttonBase, buttonVariants[variant], className)} {...props}>
      {icon}
      {children}
    </Link>
  );
}

/** A round icon-only button. `label` is its accessible name and tooltip. */
export function IconButton({
  label,
  className,
  children,
  tone = "default",
  ...props
}: ComponentProps<"button"> & { label: string; tone?: "default" | "light" | "filled" }) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      className={cn(
        "inline-flex size-10 shrink-0 items-center justify-center rounded-full transition-colors",
        "disabled:pointer-events-none disabled:opacity-40 focus-visible:outline-2 focus-visible:outline-brand",
        tone === "default" && "text-ink-muted hover:bg-black/5",
        tone === "light" && "text-white hover:bg-white/15",
        tone === "filled" && "bg-brand text-white hover:bg-brand-dark",
        className,
      )}
      {...props}
    >
      {children}
    </button>
  );
}

export function Spinner({ className }: { className?: string }) {
  return <LoaderCircle aria-hidden className={cn("size-6 animate-spin", className)} />;
}

export function CenteredSpinner({ className }: { className?: string }) {
  return (
    <div role="status" aria-label="Loading" className={cn("flex justify-center py-16 text-brand", className)}>
      <Spinner />
    </div>
  );
}

export function ErrorText({ error }: { error: unknown }) {
  const message =
    error instanceof Error
      ? error.message
      : typeof error === "object" && error && "message" in error
        ? String((error as { message: unknown }).message)
        : String(error);
  return <p className="px-4 py-16 text-center text-danger">{message}</p>;
}

export function EmptyState({ icon, children }: { icon?: ReactNode; children: ReactNode }) {
  return (
    <div className="flex flex-col items-center gap-4 px-6 py-24 text-center text-ink-muted">
      {icon && <div className="text-[#bdc1c6]">{icon}</div>}
      <div>{children}</div>
    </div>
  );
}

/** Loading, error and data states of a query, in one place. */
export function QueryView<T>({
  query,
  children,
  loading,
}: {
  query: { data: T | undefined; error: unknown; isPending: boolean };
  children: (data: T) => ReactNode;
  loading?: ReactNode;
}) {
  if (query.data !== undefined) return <>{children(query.data)}</>;
  if (query.error) return <ErrorText error={query.error} />;
  return <>{loading ?? <CenteredSpinner />}</>;
}

export function Card({ className, ...props }: ComponentProps<"div">) {
  return <div className={cn("rounded-xl border border-line bg-white", className)} {...props} />;
}

/** One row of a list: leading visual, title and subtitle, trailing controls. */
export function ListItem({
  leading,
  title,
  subtitle,
  trailing,
  href,
  onClick,
  className,
}: {
  leading?: ReactNode;
  title: ReactNode;
  subtitle?: ReactNode;
  trailing?: ReactNode;
  href?: string;
  onClick?: () => void;
  className?: string;
}) {
  const body = (
    <>
      {leading}
      <div className="min-w-0 flex-1">
        <div className="truncate text-[15px] text-ink">{title}</div>
        {subtitle && <div className="mt-0.5 text-sm text-ink-muted">{subtitle}</div>}
      </div>
    </>
  );
  const interactive = "flex min-w-0 flex-1 items-center gap-4 rounded-lg text-left";
  return (
    <div className={cn("flex items-center gap-2 px-4 py-3", className)}>
      {href ? (
        <Link href={href} className={cn(interactive, "hover:opacity-80")}>
          {body}
        </Link>
      ) : onClick ? (
        <button type="button" onClick={onClick} className={cn(interactive, "hover:opacity-80")}>
          {body}
        </button>
      ) : (
        <div className="flex min-w-0 flex-1 items-center gap-4">{body}</div>
      )}
      {trailing && <div className="flex shrink-0 items-center gap-1">{trailing}</div>}
    </div>
  );
}

export function Avatar({
  name,
  src,
  color = "#1E8E3E",
  size = 40,
  solid = false,
  children,
}: {
  name?: string | null;
  src?: string | null;
  color?: string;
  size?: number;
  /** A filled circle with white text, instead of a tinted one. */
  solid?: boolean;
  children?: ReactNode;
}) {
  return (
    <span
      aria-hidden
      className="inline-flex shrink-0 items-center justify-center overflow-hidden rounded-full font-semibold"
      style={{
        width: size,
        height: size,
        fontSize: size * 0.42,
        backgroundColor: solid ? color : withAlpha(color, 0.15),
        color: solid ? "#fff" : color,
      }}
    >
      {src ? <img src={src} alt="" className="size-full object-cover" /> : (children ?? initialOf(name))}
    </span>
  );
}

export function Chip({
  children,
  icon,
  onClick,
  onRemove,
  className,
}: {
  children: ReactNode;
  icon?: ReactNode;
  onClick?: () => void;
  onRemove?: () => void;
  className?: string;
}) {
  const classes = cn(
    "inline-flex max-w-full items-center gap-1.5 rounded-lg border border-line bg-white px-3 py-1.5 text-sm text-ink",
    onClick && "hover:bg-black/5",
    className,
  );
  const content = (
    <>
      {icon}
      <span className="truncate">{children}</span>
    </>
  );
  return (
    <span className={classes}>
      {onClick ? (
        <button type="button" onClick={onClick} className="inline-flex min-w-0 items-center gap-1.5">
          {content}
        </button>
      ) : (
        content
      )}
      {onRemove && (
        <button
          type="button"
          onClick={onRemove}
          aria-label="Remove"
          className="-mr-1 rounded-full px-1 text-ink-muted hover:bg-black/10"
        >
          ×
        </button>
      )}
    </span>
  );
}

const fieldClasses =
  "w-full rounded-lg border border-line bg-white px-3 py-2.5 text-[15px] text-ink outline-none transition " +
  "placeholder:text-[#9aa0a6] focus:border-brand focus:ring-1 focus:ring-brand disabled:bg-canvas";

export function TextField({
  label,
  hint,
  className,
  multiline,
  rows,
  ...props
}: Omit<ComponentProps<"input">, "ref"> & {
  label?: string;
  hint?: string;
  multiline?: boolean;
  rows?: number;
}) {
  return (
    <label className={cn("block", className)}>
      {label && <span className="mb-1.5 block text-sm font-medium text-ink-muted">{label}</span>}
      {multiline ? (
        <textarea
          rows={rows ?? 3}
          className={cn(fieldClasses, "resize-y")}
          {...(props as Omit<ComponentProps<"textarea">, "ref">)}
        />
      ) : (
        <input className={fieldClasses} {...props} />
      )}
      {hint && <span className="mt-1 block text-xs text-ink-muted">{hint}</span>}
    </label>
  );
}

/** A Material-style segmented button: one choice out of a few. */
export function Segmented<T extends string>({
  options,
  value,
  onChange,
  label,
}: {
  options: { value: T; label: string; icon?: ReactNode }[];
  value: T;
  onChange: (value: T) => void;
  label: string;
}) {
  return (
    <div role="radiogroup" aria-label={label} className="flex w-full overflow-hidden rounded-full border border-line">
      {options.map((option, i) => {
        const selected = option.value === value;
        return (
          <button
            key={option.value}
            type="button"
            role="radio"
            aria-checked={selected}
            onClick={() => onChange(option.value)}
            className={cn(
              "flex h-10 flex-1 items-center justify-center gap-2 px-3 text-sm font-medium transition-colors",
              i > 0 && "border-l border-line",
              selected ? "bg-brand-soft text-brand-dark" : "bg-white text-ink hover:bg-black/5",
            )}
          >
            {option.icon}
            {option.label}
          </button>
        );
      })}
    </div>
  );
}

/** The floating action button, bottom right. */
export function Fab({
  icon,
  children,
  onClick,
  href,
  className,
  disabled,
}: {
  icon: ReactNode;
  children?: ReactNode;
  onClick?: () => void;
  href?: string;
  className?: string;
  disabled?: boolean;
}) {
  const classes = cn(
    "inline-flex h-14 items-center gap-3 rounded-2xl bg-brand text-white shadow-lg transition hover:bg-brand-dark hover:shadow-xl",
    "disabled:opacity-60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand",
    children ? "px-5 text-sm font-medium" : "w-14 justify-center",
    className,
  );
  return href ? (
    <Link href={href} className={classes}>
      {icon}
      {children}
    </Link>
  ) : (
    <button type="button" onClick={onClick} className={classes} disabled={disabled}>
      {icon}
      {children}
    </button>
  );
}

export function FabArea({ children }: { children: ReactNode }) {
  return <div className="fixed right-6 bottom-6 z-20 flex flex-col items-end gap-3">{children}</div>;
}

export function SectionTitle({ children, action }: { children: ReactNode; action?: ReactNode }) {
  return (
    <div className="flex items-center justify-between border-b border-line pb-2">
      <h2 className="text-lg font-medium text-ink">{children}</h2>
      {action}
    </div>
  );
}

/** The centered content column every screen uses. */
export function Page({ children, className }: { children: ReactNode; className?: string }) {
  return <main className={cn("mx-auto w-full max-w-4xl px-4 py-4 pb-28", className)}>{children}</main>;
}
