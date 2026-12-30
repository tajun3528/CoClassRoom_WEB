import { format } from "date-fns";
import type { Classroom, DueClasswork, QuestionType } from "./types";

/** The hues Classroom cycles through for class banners (see app_theme.dart). */
export const classroomColors = [
  { name: "Green", hex: "#1E8E3E" },
  { name: "Blue", hex: "#1967D2" },
  { name: "Red", hex: "#C5221F" },
  { name: "Orange", hex: "#E37400" },
  { name: "Purple", hex: "#9334E6" },
  { name: "Cyan", hex: "#12B5CB" },
  { name: "Pink", hex: "#D01884" },
  { name: "Indigo", hex: "#3F5AA6" },
] as const;

/** A stable accent color for any id, so the same class always gets the same color. */
export function classColorFor(id: string): string {
  let hash = 0;
  for (let i = 0; i < id.length; i++) {
    hash = (hash * 31 + id.charCodeAt(i)) | 0;
  }
  return classroomColors[Math.abs(hash) % classroomColors.length].hex;
}

/** A class's color: the one its teachers picked, else its automatic one. */
export function classroomColor(classroom: Pick<Classroom, "id" | "banner_color">): string {
  return classroom.banner_color ?? classColorFor(classroom.id);
}

/** `#RRGGBB` at the given opacity, as `#RRGGBBAA`. */
export function withAlpha(hex: string, alpha: number): string {
  const a = Math.round(alpha * 255)
    .toString(16)
    .padStart(2, "0");
  return `${hex}${a}`;
}

/** Mixes the color toward black, like Flutter's `Color.lerp(color, Colors.black, t)`. */
export function darken(hex: string, amount: number): string {
  const n = parseInt(hex.slice(1), 16);
  const channel = (shift: number) => Math.round(((n >> shift) & 255) * (1 - amount));
  return `rgb(${channel(16)} ${channel(8)} ${channel(0)})`;
}

export function bannerGradient(hex: string): string {
  return `linear-gradient(to bottom right, ${hex}, ${darken(hex, 0.15)})`;
}

export function initialOf(name: string | null | undefined): string {
  return name && name.length > 0 ? name[0].toUpperCase() : "?";
}

export function cn(...classes: (string | false | null | undefined)[]): string {
  return classes.filter(Boolean).join(" ");
}

// Date formats matching the Flutter app's intl patterns.
/** "Dec 23, 2026" (DateFormat.yMMMd). */
export const fmtDate = (iso: string) => format(new Date(iso), "MMM d, yyyy");
/** "Dec 23, 2026 11:59 PM" (DateFormat.yMMMd().add_jm()). */
export const fmtDateTime = (iso: string) => format(new Date(iso), "MMM d, yyyy h:mm a");
/** "Dec 23 11:59 PM" (DateFormat.MMMd().add_jm()). */
export const fmtShortDateTime = (iso: string) => format(new Date(iso), "MMM d h:mm a");
/** "Dec 23" (DateFormat.MMMd). */
export const fmtShortDate = (iso: string) => format(new Date(iso), "MMM d");
/** "11:59 PM" (DateFormat.jm). */
export const fmtTime = (iso: string) => format(new Date(iso), "h:mm a");

export function isOverdue(iso: string | null): boolean {
  return iso != null && new Date(iso).getTime() < Date.now();
}

/**
 * The file name in a storage key like `classroom/1712345678_notes.pdf`: drops
 * the folder and the `millis_` prefix added at upload time. Keys turn spaces
 * and other characters Storage rejects into underscores, so show a stored
 * `file_name` when there is one and use this only as the fallback.
 */
export function filenameOf(fileKey: string): string {
  const name = fileKey.slice(fileKey.lastIndexOf("/") + 1);
  const underscore = name.indexOf("_");
  return underscore === -1 ? name : name.slice(underscore + 1);
}

const imageExtensions = new Set(["jpg", "jpeg", "png", "gif", "webp", "bmp"]);

export function looksLikeImage(fileName: string | null): boolean {
  if (!fileName) return false;
  const dot = fileName.lastIndexOf(".");
  return dot !== -1 && imageExtensions.has(fileName.slice(dot + 1).toLowerCase());
}

export function questionTypeLabel(type: QuestionType, short = false): string {
  switch (type) {
    case "mcq":
      return short ? "MCQ" : "Multiple choice";
    case "true_false":
      return short ? "True/False" : "True / False";
    case "short":
      return short ? "Short" : "Short answer";
  }
}

export function plural(count: number, word: string): string {
  return `${count} ${word}${count === 1 ? "" : "s"}`;
}

/** Where a calendar or to-do item opens, by role (dashboard_providers.dart). */
export function classworkRoute(item: DueClasswork, isTeacher: boolean): string {
  if (isTeacher) {
    return item.routeOverride ?? (item.isQuiz ? `/quiz/${item.id}/build` : `/assignment/${item.id}/build`);
  }
  return item.isQuiz ? `/quiz/${item.id}/attempt` : `/assignment/${item.id}/submit`;
}

/** An ISO timestamp as the value of an `<input type="datetime-local">`, in local time. */
export function toLocalInputValue(iso: string | null): string {
  if (!iso) return "";
  return format(new Date(iso), "yyyy-MM-dd'T'HH:mm");
}

/** A `datetime-local` value back to an ISO timestamp, or null when empty. */
export function fromLocalInputValue(value: string): string | null {
  return value ? new Date(value).toISOString() : null;
}

/** Orders ISO timestamps chronologically (Postgres trims fractional seconds, so strings don't sort reliably). */
export function compareIso(a: string, b: string): number {
  return new Date(a).getTime() - new Date(b).getTime();
}

/** Today at 23:59 local time, as a `datetime-local` value: the Flutter pickers' default deadline. */
export function defaultDueInputValue(): string {
  const d = new Date();
  d.setHours(23, 59, 0, 0);
  return format(d, "yyyy-MM-dd'T'HH:mm");
}
