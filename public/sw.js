/*
 * All Hands Care service worker.
 * Care details never go in the cache: pages, API answers and files always come from the network.
 * Only the build's own static files (scripts, styles, fonts, icons) are kept, plus the offline page,
 * which holds no care details. When a page cannot load, the offline page is shown instead.
 * Notifications: each push is shown at once (a push that shows nothing makes iPhone take the
 * permission away). The text arrives encrypted in the push itself and is never stored here.
 */
const VERSION = "v5";
const STATIC_CACHE = `ahc-static-${VERSION}`;
// A self-contained document avoids hydrating an unrelated route when the network is down.
const OFFLINE_URL = "/offline.html";
const PRECACHE = [OFFLINE_URL, "/brand/symbol.svg", "/icons/icon-192.png", "/icon.svg"];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(STATIC_CACHE)
      .then((cache) => cache.addAll(PRECACHE))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((key) => key.startsWith("ahc-") && key !== STATIC_CACHE).map((key) => caches.delete(key))))
      .then(() => self.clients.claim()),
  );
});

function isStaticAsset(url) {
  return url.pathname.startsWith("/_next/static/") || url.pathname.startsWith("/icons/") || url.pathname.startsWith("/brand/") || url.pathname === "/icon.svg";
}

self.addEventListener("fetch", (event) => {
  const request = event.request;
  if (request.method !== "GET") return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  if (request.mode === "navigate") {
    event.respondWith(fetch(request).catch(() => caches.match(OFFLINE_URL).then((cached) => cached || Response.error())));
    return;
  }

  if (isStaticAsset(url)) {
    event.respondWith(
      caches.match(request).then(
        (cached) =>
          cached ||
          fetch(request).then((response) => {
            if (response.ok) {
              const copy = response.clone();
              caches.open(STATIC_CACHE).then((cache) => cache.put(request, copy));
            }
            return response;
          }),
      ),
    );
  }
});

const FALLBACK = { title: "All Hands Care", body: "Open the app to see what is new.", url: "/", tag: "ahc" };

/** Only paths on this site; anything else opens the home page. */
function safePath(value) {
  try {
    const url = new URL(typeof value === "string" ? value : "/", self.location.origin);
    return url.origin === self.location.origin ? url.pathname + url.search : "/";
  } catch {
    return "/";
  }
}

self.addEventListener("push", (event) => {
  let message = FALLBACK;
  try {
    const data = event.data ? event.data.json() : null;
    if (data && typeof data.title === "string" && typeof data.body === "string") message = { ...FALLBACK, ...data };
  } catch {
    // Not JSON: show the fallback, never nothing.
  }
  event.waitUntil(
    self.registration.showNotification(message.title, {
      body: message.body,
      tag: typeof message.tag === "string" ? message.tag : FALLBACK.tag,
      icon: "/icons/icon-192.png",
      badge: "/icons/icon-192.png",
      data: { url: safePath(message.url) },
    }),
  );
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const path = safePath(event.notification.data && event.notification.data.url);
  const target = new URL(path, self.location.origin).href;
  // Focus may be refused; the page still moves to the right place, or a new window opens.
  const focus = (client) => new Promise((resolve) => resolve(client.focus())).catch(() => client);
  event.waitUntil(
    self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((windows) => {
      const same = windows.find((client) => client.url === target);
      if (same) return focus(same);
      const open = windows.find((client) => new URL(client.url).origin === self.location.origin && "navigate" in client);
      if (!open) return self.clients.openWindow(target);
      return focus(open)
        .then(() => open.navigate(target))
        .catch(() => self.clients.openWindow(target));
    }),
  );
});
