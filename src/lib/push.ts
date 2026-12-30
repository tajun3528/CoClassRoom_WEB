import { useSyncExternalStore } from "react";
import { registerDeviceToken, removeDeviceToken } from "@/lib/api/devices";

// Push goes through Firebase Cloud Messaging, like the mobile apps: the
// `send-push-notification` edge function sends to every token a classroom's
// students saved in `device_tokens`. This browser's token comes from the
// Firebase web app below, received by our own worker in public/sw.js.
const firebaseConfig = {
  apiKey: process.env.NEXT_PUBLIC_FIREBASE_API_KEY ?? "",
  projectId: process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID ?? "",
  appId: process.env.NEXT_PUBLIC_FIREBASE_APP_ID ?? "",
  messagingSenderId: process.env.NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID ?? "",
};
const vapidKey = process.env.NEXT_PUBLIC_FIREBASE_VAPID_KEY || undefined;

export const isPushConfigured = Object.values(firebaseConfig).every((value) => value !== "");

/**
 * Where push stands in this browser for one user:
 * - `unsupported`: no Web Push here (Safari on iOS only has it in home-screen apps)
 * - `blocked`: notifications are denied for the site in the browser's settings
 * - `off` / `on`: whether this user turned push on in this browser
 */
export type PushStatus = "unsupported" | "blocked" | "off" | "on";

const changeEvent = "coclassroom:push-change";
/** The token this browser last saved, so signing out can remove it. */
const tokenKey = "coclassroom.push.token";
/** Per user: everyone who signs in on a browser shares its one token. */
const optInKey = (userId: string) => `coclassroom.push.on.${userId}`;

function load(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

function save(key: string, value: string | null) {
  try {
    if (value === null) localStorage.removeItem(key);
    else localStorage.setItem(key, value);
  } catch {
    // Storage can be off (private modes); push then just isn't remembered.
  }
}

function changed() {
  window.dispatchEvent(new Event(changeEvent));
}

function pushStatus(userId: string): PushStatus {
  if (!("serviceWorker" in navigator) || !("PushManager" in window) || !("Notification" in window)) {
    return "unsupported";
  }
  if (Notification.permission === "denied") return "blocked";
  return Notification.permission === "granted" && load(optInKey(userId)) ? "on" : "off";
}

function subscribe(onChange: () => void) {
  window.addEventListener(changeEvent, onChange);
  window.addEventListener("storage", onChange);
  // Also follow permission changes made in the browser's site settings.
  let permission: PermissionStatus | undefined;
  let subscribed = true;
  navigator.permissions?.query({ name: "notifications" }).then(
    (status) => {
      if (!subscribed) return;
      permission = status;
      status.addEventListener("change", onChange);
    },
    () => {},
  );
  return () => {
    subscribed = false;
    window.removeEventListener(changeEvent, onChange);
    window.removeEventListener("storage", onChange);
    permission?.removeEventListener("change", onChange);
  };
}

/** `userId`'s push status in this browser; `null` while rendering on the server. */
export function usePushStatus(userId: string): PushStatus | null {
  return useSyncExternalStore(subscribe, () => pushStatus(userId), () => null);
}

/** Loads Firebase only once someone uses push. */
async function loadMessaging() {
  const [{ getApps, initializeApp }, fcm] = await Promise.all([import("firebase/app"), import("firebase/messaging")]);
  return { fcm, messaging: fcm.getMessaging(getApps()[0] ?? initializeApp(firebaseConfig)) };
}

/** Registers the worker and returns this browser's token (Firebase caches it, refreshing weekly). */
async function currentToken() {
  const registration = await navigator.serviceWorker.register("/sw.js", { scope: "/", updateViaCache: "none" });
  // getToken() subscribes straight away, which fails until a worker is active.
  await navigator.serviceWorker.ready;
  const { fcm, messaging } = await loadMessaging();
  const token = await fcm.getToken(messaging, { vapidKey, serviceWorkerRegistration: registration });
  return { token, fcm, messaging };
}

/**
 * Push changes run one at a time. Otherwise the refresh that starts on every
 * visit could finish after "Turn off" or sign-out and save the token again.
 */
let pending: Promise<unknown> = Promise.resolve();
function oneAtATime<T>(task: () => Promise<T>): Promise<T> {
  const result = pending.then(task);
  pending = result.catch(() => {});
  return result;
}

async function registerThisBrowser() {
  const { token } = await currentToken();
  await registerDeviceToken(token);
  save(tokenKey, token);
}

/** Asks for permission, then sends `userId`'s classroom pushes to this browser. */
export async function enablePush(userId: string): Promise<void> {
  // Ask before anything slow, while the click still counts as a user gesture.
  const permission = await Notification.requestPermission();
  changed();
  if (permission !== "granted") {
    throw new Error(
      permission === "denied" ? "Notifications are blocked for this site." : "Notifications weren't allowed.",
    );
  }
  await oneAtATime(async () => {
    await registerThisBrowser();
    save(optInKey(userId), "1");
  });
  changed();
}

/** Stops pushes to this browser and forgets `userId`'s opt-in. */
export async function disablePush(userId: string): Promise<void> {
  await oneAtATime(async () => {
    const saved = load(tokenKey);
    if (saved) await removeDeviceToken(saved);
    try {
      // deleteToken() needs getToken() to have seen our worker first.
      const { fcm, messaging } = await currentToken();
      await fcm.deleteToken(messaging);
    } catch {
      // The server no longer has the token, which is what matters.
    }
    save(tokenKey, null);
    save(optInKey(userId), null);
  });
  changed();
}

/**
 * Re-saves the token on each visit: Firebase rotates tokens, and another
 * account may have taken this browser's token over since.
 */
export async function syncPush(userId: string): Promise<void> {
  await oneAtATime(async () => {
    if (isPushConfigured && pushStatus(userId) === "on") await registerThisBrowser();
  });
}

/**
 * Call while still signed in, before signing out: the next person on this
 * browser shouldn't get this user's pushes. Their opt-in is kept, so pushes
 * resume when they sign back in.
 */
export async function releasePush(): Promise<void> {
  // Let a refresh that's under way finish first, but never hold up signing
  // out for long over it.
  await Promise.race([pending, new Promise((resolve) => setTimeout(resolve, 3000))]);
  const saved = load(tokenKey);
  if (!saved) return;
  save(tokenKey, null);
  try {
    await removeDeviceToken(saved);
  } catch {
    // Best-effort: signing out must not fail over this.
  }
}
