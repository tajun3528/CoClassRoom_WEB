// CoClassRoom's service worker: shows push notifications.
//
// Firebase Cloud Messaging delivers each message as a Web Push payload shaped
// like { notification: { title, body }, data: { url }, fcmMessageId }. The page
// registers this worker itself and hands it to Firebase's getToken(), so the
// Firebase SDK isn't needed here (see src/lib/push.ts).

self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (event) => event.waitUntil(self.clients.claim()));

self.addEventListener("push", (event) => event.waitUntil(showPush(event)));

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  event.waitUntil(openApp(event.notification.data?.url));
});

async function showPush(event) {
  let payload;
  try {
    payload = event.data?.json() ?? {};
  } catch {
    payload = {};
  }
  const title = payload.notification?.title ?? payload.data?.title ?? "CoClassRoom";
  const body = payload.notification?.body ?? payload.data?.body ?? "";
  const url = appPath(payload.data?.url);

  // Like Firebase's own worker: while the app is on screen, let the page show
  // it in place (a snackbar) instead of a system notification.
  const windows = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
  const visible = windows.filter((client) => client.visibilityState === "visible");
  if (visible.length > 0) {
    for (const client of visible) client.postMessage({ type: "coclassroom:push", title, body, url });
    return;
  }

  await self.registration.showNotification(title, {
    body,
    icon: "/favicon.ico",
    tag: payload.fcmMessageId,
    data: { url },
  });
}

/** Shows `path` in an open CoClassRoom tab, or opens one. */
async function openApp(path) {
  const url = appPath(path);
  const windows = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
  const target = windows.find((client) => client.focused) ?? windows[0];
  if (!target) {
    await self.clients.openWindow(url);
    return;
  }
  // The page navigates itself: a client's url is where it was first loaded,
  // not where the app has moved since.
  target.postMessage({ type: "coclassroom:open", url });
  await target.focus();
}

/** Keeps notification links inside the app: anything else opens the inbox. */
function appPath(path) {
  if (typeof path !== "string" || !path.startsWith("/") || path.startsWith("//")) return "/notifications";
  const url = new URL(path, self.location.origin);
  return url.origin === self.location.origin ? url.pathname + url.search : "/notifications";
}
