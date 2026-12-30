"use client";

import { BellOff, BellRing } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { useSession } from "@/components/auth";
import { useToast } from "@/components/overlay";
import { Button, Card } from "@/components/ui";
import { useAction, useInvalidate } from "@/lib/hooks";
import { disablePush, enablePush, isPushConfigured, syncPush, usePushStatus, type PushStatus } from "@/lib/push";
import { qk } from "@/lib/queries";

const descriptions: Record<PushStatus, string> = {
  on: "On in this browser: new posts, quizzes and assignments reach you even when CoClassRoom is closed.",
  off: "Get new posts, quizzes and assignments on this device, even when CoClassRoom is closed.",
  blocked: "Notifications are blocked for this site. Allow them in your browser's site settings to turn this on.",
  unsupported: "This browser can't receive push notifications.",
};

/** Turns classroom pushes on or off for this browser. */
export function PushSettings() {
  const { user, isTeacher } = useSession();
  const status = usePushStatus(user.id);
  const action = useAction();

  // Classroom pushes only go to enrolled students.
  if (!isPushConfigured || isTeacher || status === null) return null;

  return (
    <Card className="mb-4 flex flex-wrap items-center gap-3 p-4">
      {status === "on" ? (
        <BellRing className="size-6 shrink-0 text-brand" aria-hidden />
      ) : (
        <BellOff className="size-6 shrink-0 text-ink-muted" aria-hidden />
      )}
      <div className="min-w-48 flex-1">
        <h2 className="font-medium">Push notifications</h2>
        <p className="text-sm text-ink-muted">{descriptions[status]}</p>
      </div>
      {status === "off" && (
        <Button
          loading={action.pending}
          onClick={() => void action.run(() => enablePush(user.id), "Push notifications are on")}
        >
          Turn on
        </Button>
      )}
      {status === "on" && (
        <Button
          variant="outlined"
          loading={action.pending}
          onClick={() => void action.run(() => disablePush(user.id), "Push notifications are off")}
        >
          Turn off
        </Button>
      )}
    </Card>
  );
}

type WorkerMessage =
  | { type: "coclassroom:push"; title: string; body: string }
  | { type: "coclassroom:open"; url: string };

function isWorkerMessage(data: unknown): data is WorkerMessage {
  if (typeof data !== "object" || data === null || !("type" in data)) return false;
  if (data.type === "coclassroom:push") return "title" in data && typeof data.title === "string";
  if (data.type === "coclassroom:open") {
    return "url" in data && typeof data.url === "string" && data.url.startsWith("/") && !data.url.startsWith("//");
  }
  return false;
}

/**
 * Keeps this browser's push token current, and handles what public/sw.js
 * hands over: pushes that arrive while the app is on screen (shown as a
 * snackbar) and clicked notifications for a tab that's already open.
 */
export function PushSync() {
  const { user } = useSession();
  const router = useRouter();
  const toast = useToast();
  const invalidate = useInvalidate();

  useEffect(() => {
    syncPush(user.id).catch((e: unknown) => console.warn("Couldn't refresh the push token:", e));
  }, [user.id]);

  useEffect(() => {
    if (!("serviceWorker" in navigator)) return;
    const worker = navigator.serviceWorker;
    function onMessage(event: MessageEvent) {
      const message: unknown = event.data;
      if (!isWorkerMessage(message)) return;
      if (message.type === "coclassroom:open") {
        router.push(message.url);
        return;
      }
      toast(message.body ? `${message.title}: ${message.body}` : message.title);
      void invalidate(qk.notifications);
    }
    worker.addEventListener("message", onMessage);
    return () => worker.removeEventListener("message", onMessage);
  }, [router, toast, invalidate]);

  return null;
}
