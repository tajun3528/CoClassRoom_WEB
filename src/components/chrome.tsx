"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowLeft,
  Bell,
  CalendarDays,
  CircleHelp,
  ListChecks,
  MessageCircle,
  School,
  Settings,
  User,
  X,
} from "lucide-react";
import { useEffect, useRef, type ReactNode } from "react";
import { useSession } from "./auth";
import { Avatar, IconButton } from "./ui";

/** Goes back in history, like Flutter's `context.pop()`; home if there's nowhere to go. */
export function BackButton({ tone = "default", fallback = "/" }: { tone?: "default" | "light"; fallback?: string }) {
  const router = useRouter();
  return (
    <IconButton
      label="Back"
      tone={tone}
      onClick={() => (window.history.length > 1 ? router.back() : router.push(fallback))}
    >
      <ArrowLeft className="size-5" />
    </IconButton>
  );
}

/** The white app bar at the top of every screen. */
export function PageHeader({
  title,
  leading,
  actions,
  children,
  back = true,
}: {
  title: ReactNode;
  leading?: ReactNode;
  actions?: ReactNode;
  /** Shown under the bar, e.g. tabs. */
  children?: ReactNode;
  back?: boolean;
}) {
  return (
    <header className="sticky top-0 z-10 border-b border-line bg-white">
      <div className="flex h-16 items-center gap-2 px-2 sm:px-4">
        {leading ?? (back && <BackButton />)}
        <h1 className="min-w-0 flex-1 truncate pl-1 text-xl font-medium text-ink">{title}</h1>
        {actions && <div className="flex shrink-0 items-center gap-1">{actions}</div>}
      </div>
      {children}
    </header>
  );
}

const drawerLinks = [
  { href: "/calendar", label: "Calendar", icon: CalendarDays },
  { href: "/notifications", label: "Notifications", icon: Bell },
  { href: "/todos", label: "To-do", icon: ListChecks },
  { href: "/messages", label: "Messages", icon: MessageCircle },
  { href: "/", label: "Enrolled classes", icon: School },
];

/** The side navigation drawer opened from the home screen's menu button. */
export function AppDrawer({ onClose }: { onClose: () => void }) {
  const { profile } = useSession();
  const ref = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const dialog = ref.current;
    dialog?.showModal();
    return () => dialog?.close();
  }, []);

  const link = (href: string, label: string, Icon: typeof User) => (
    <Link
      key={label}
      href={href}
      onClick={onClose}
      className="flex items-center gap-6 rounded-r-full py-3 pr-4 pl-6 text-[15px] text-ink hover:bg-black/5"
    >
      <Icon className="size-5 text-ink-muted" aria-hidden />
      {label}
    </Link>
  );

  return (
    <dialog
      ref={ref}
      aria-label="Navigation"
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      className="m-0 h-dvh max-h-dvh w-80 max-w-[85vw] bg-white p-0 text-ink shadow-2xl"
    >
      <div className="flex h-full flex-col">
        <div className="relative bg-brand px-6 pt-10 pb-5 text-white">
          <IconButton label="Close menu" tone="light" className="absolute top-2 right-2" onClick={onClose}>
            <X className="size-5" />
          </IconButton>
          <Avatar name={profile.name} src={profile.avatar_url} color="#ffffff" size={48}>
            <User className="size-6" />
          </Avatar>
          <p className="mt-3 text-lg font-semibold">{profile.name}</p>
          <p className="text-sm text-white/70">{profile.role === "teacher" ? "Teacher" : "Student"}</p>
        </div>
        <nav className="flex-1 overflow-y-auto py-2">
          {drawerLinks.map((l) => link(l.href, l.label, l.icon))}
          <hr className="my-2 border-line" />
          {link("/profile", "Settings", Settings)}
          {link("/help", "Help", CircleHelp)}
        </nav>
      </div>
    </dialog>
  );
}
