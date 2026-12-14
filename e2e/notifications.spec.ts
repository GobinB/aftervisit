import { createHash, createHmac, randomUUID } from "node:crypto";
import { loadEnvConfig } from "@next/env";
import { expect, test, type BrowserContext, type Page } from "@playwright/test";

/**
 * Notifications. Lena, a fictional caregiver, runs Rosa's circle; Pat (family) opens a link.
 * - Today offers "Turn on reminders" and asks the browser nothing until it is tapped; Not now
 *   shrinks it to one line. On iPhone in a browser tab it shows the Add to Home Screen steps instead.
 * - Settings (Lena) and Account (Pat) hold the switches.
 * - The service worker shows a push at once, even one it cannot read, and a tap opens the page it names.
 * - The timed route refuses a call without the cron secret.
 * A real push service cannot be reached from the test browser, so delivery itself is checked by hand.
 * Skipped when the test database or the notification keys are not set up here.
 */
loadEnvConfig(process.cwd());
const URL_ = process.env.SUPABASE_URL ?? "";
const ANON = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? "";
const SERVICE = process.env.SUPABASE_SERVICE_ROLE_KEY ?? "";
const HELPER_SECRET = process.env.HELPER_SESSION_SECRET ?? "";
const SALT = process.env.IP_HASH_SALT ?? "";
const ready = Boolean(URL_ && ANON && SERVICE && HELPER_SECRET && process.env.VAPID_PUBLIC_KEY && process.env.VAPID_PRIVATE_KEY);

const tokenFor = (memberId: string) => createHmac("sha256", HELPER_SECRET).update(`ahc-member-link:${memberId}:1`).digest("base64url").slice(0, 24);
const hashOf = (token: string) => createHash("sha256").update([SALT, "invite", token].join(":")).digest("hex");

async function rest(path: string, init: RequestInit = {}, bearer = SERVICE) {
  const res = await fetch(`${URL_}${path}`, {
    ...init,
    headers: { apikey: bearer === SERVICE ? SERVICE : ANON, Authorization: `Bearer ${bearer}`, "content-type": "application/json", Prefer: "return=representation", ...(init.headers ?? {}) },
  });
  if (!res.ok) throw new Error(`${init.method ?? "GET"} ${path}: ${res.status} ${await res.text()}`);
  const text = await res.text();
  return text ? JSON.parse(text) : null;
}

type Seeded = { circleId: string; session: Record<string, unknown> & { access_token: string }; patToken: string } | null;

async function seed(): Promise<Seeded> {
  const email = `lena.notify.${randomUUID().slice(0, 8)}@example.com`;
  const password = randomUUID();
  await rest("/auth/v1/admin/users", { method: "POST", body: JSON.stringify({ email, password, email_confirm: true, user_metadata: { name: "Lena Ortiz" } }) });
  const res = await fetch(`${URL_}/auth/v1/token?grant_type=password`, { method: "POST", headers: { apikey: ANON, "content-type": "application/json" }, body: JSON.stringify({ email, password }) });
  if (!res.ok) return null;
  const session = await res.json();
  const consents = ["authorized_to_share", "terms", "privacy"].map((type) => ({ type, version: "2026-11-20", text_hash: createHash("sha256").update(type).digest("hex") }));
  const circleId = (await rest(
    "/rest/v1/rpc/create_circle",
    { method: "POST", body: JSON.stringify({ p_content: { person_name: "Rosa", allergies: [], doctors: [], emergency_contacts: [], time_zone: "America/New_York" }, p_consents: consents }) },
    session.access_token,
  )) as string;
  const patId = randomUUID();
  const now = new Date();
  await rest("/rest/v1/members", {
    method: "POST",
    body: JSON.stringify({
      id: patId,
      circle_id: circleId,
      name: "Pat Ortiz",
      role: "family",
      token_hash: hashOf(tokenFor(patId)),
      link_version: 1,
      link_issued_at: now.toISOString(),
      expires_at: new Date(now.getTime() + 30 * 86_400_000).toISOString(),
      visibility: {},
    }),
  });
  return { circleId, session, patToken: tokenFor(patId) };
}

async function signIn(context: BrowserContext, session: Record<string, unknown>) {
  const name = `sb-${new URL(URL_).hostname.split(".")[0]}-auth-token`;
  const value = `base64-${Buffer.from(JSON.stringify(session)).toString("base64url")}`;
  await context.addCookies([{ name, value, url: test.info().project.use.baseURL, httpOnly: true, sameSite: "Lax" }]);
}

// Playwright's headless shell keeps notifications denied whatever is granted; full Chromium does not.
test.use({ channel: [async ({ browserName }, use) => use(browserName === "chromium" ? "chromium" : undefined), { scope: "worker" }] });

let seeded: Seeded = null;
test.beforeAll(async () => {
  if (ready) seeded = await seed();
});
test.afterAll(async () => {
  if (seeded) await rest(`/rest/v1/circles?id=eq.${seeded.circleId}`, { method: "DELETE" }).catch(() => undefined);
});

test("Today offers to turn reminders on, and asks the browser nothing until the tap", async ({ page, context }, info) => {
  test.skip(!ready || !seeded, "needs the test database and notification keys");
  const s = seeded!;
  await signIn(context, s.session);
  // Headless browsers start with notifications denied; a person's browser starts by asking.
  if (info.project.name !== "iphone-safari") await context.grantPermissions(["notifications"], { origin: info.project.use.baseURL });
  // Record whether the page asks for permission on its own.
  await page.addInitScript(() => {
    const asked = { count: 0 };
    (window as unknown as { asked: typeof asked }).asked = asked;
    if ("Notification" in window) {
      const original = Notification.requestPermission.bind(Notification);
      Notification.requestPermission = (...args: Parameters<typeof Notification.requestPermission>) => {
        asked.count++;
        return original(...args);
      };
    }
  });
  await page.goto(`/circles/${s.circleId}`);
  const card = page.getByRole("region", { name: /Turn on reminders|Get reminders on your iPhone/ });

  if (info.project.name === "iphone-safari") {
    // A browser tab on iPhone: the Home Screen steps, not a button that cannot work there.
    await expect(card).toContainText("Get reminders on your iPhone");
    await expect(card).toContainText("Add to Home Screen");
    await expect(card.getByRole("button", { name: "Turn on reminders" })).toHaveCount(0);
  } else {
    await expect(card.getByRole("button", { name: "Turn on reminders" })).toBeVisible();
    await page.waitForTimeout(500);
    expect(await page.evaluate(() => (window as unknown as { asked: { count: number } }).asked.count)).toBe(0);
  }

  await card.getByRole("button", { name: "Not now" }).click();
  const line = page.locator("[data-notify-line]");
  await expect(line).toContainText("Notifications are off.");
  await line.getByRole("link", { name: "Turn them on" }).click();
  await page.waitForURL(`**/circles/${s.circleId}/settings#notifications`);
  const panel = page.getByRole("region", { name: "Notifications" });
  await expect(panel).toBeVisible();
  if (info.project.name !== "iphone-safari") await expect(panel.getByRole("button", { name: "Turn on reminders" })).toBeVisible();
});

test("a person with a link has the same choices on Account", async ({ page, context }, info) => {
  test.skip(!ready || !seeded, "needs the test database and notification keys");
  test.skip(info.project.name === "iphone-safari", "the Home Screen steps are covered above");
  await context.grantPermissions(["notifications"], { origin: info.project.use.baseURL });
  await page.goto(`/i/${seeded!.patToken}`);
  await page.waitForURL(`**/circles/${seeded!.circleId}`);
  await expect(page.getByRole("button", { name: "Turn on reminders" })).toBeVisible();
  await page.goto(`/circles/${seeded!.circleId}/account?show=notifications`);
  await expect(page.getByRole("link", { name: "Back to Today" })).toBeVisible();
  const panel = page.getByRole("region", { name: "Notifications" });
  await expect(panel).toContainText("never name a medicine");
  await expect(panel.getByRole("button", { name: "Turn on reminders" })).toBeVisible();
});

test("a family member can manage new post alerts from the feed", async ({ page, context }, info) => {
  test.skip(!ready || !seeded || info.project.name !== "desktop-chrome", "Chromium with local notification keys");
  const { circleId, patToken } = seeded!;
  await context.grantPermissions(["notifications"], { origin: info.project.use.baseURL });
  // Stand in for the push service. This circle has no posts or other items to send.
  await page.addInitScript(() => {
    const subscription = { endpoint: "https://fcm.googleapis.com/fcm/send/test-feed", keys: { p256dh: "p".repeat(40), auth: "a".repeat(16) } };
    Object.defineProperty(PushManager.prototype, "subscribe", { value: async () => ({ toJSON: () => subscription }) });
  });
  await page.goto(`/i/${patToken}`);
  await page.waitForURL(`**/circles/${circleId}`);
  await page.goto(`/circles/${circleId}/updates`);
  await page.getByRole("link", { name: "Feed notifications" }).click();
  await page.waitForURL(`**/circles/${circleId}/account?show=notifications`);
  const panel = page.getByRole("region", { name: "Notifications" });
  await panel.getByRole("button", { name: "Turn on reminders" }).click();
  const toggle = panel.getByRole("switch", { name: "Family feed" });
  await expect(toggle).toBeChecked();
  const since = async () => (await rest(`/rest/v1/notify_settings?circle_id=eq.${circleId}&select=feed_since`))[0]?.feed_since;
  const start = await since();
  expect(start).toBeTruthy();
  await toggle.click();
  await expect.poll(since).toBeNull();
  await toggle.click();
  await expect.poll(async () => Date.parse(await since())).toBeGreaterThan(Date.parse(start));
});

async function worker(page: Page, context: BrowserContext) {
  await page.goto("/offline");
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready;
  });
  // The page is controlled once the worker has claimed it.
  await page.reload();
  return context.serviceWorkers()[0] ?? (await context.waitForEvent("serviceworker"));
}

test("the service worker shows every push at once, and a tap opens the page it names", async ({ page, context }, info) => {
  test.skip(info.project.name !== "desktop-chrome", "Chromium's service worker events; once");
  await context.grantPermissions(["notifications"], { origin: info.project.use.baseURL });
  const sw = await worker(page, context);

  const shown = await sw.evaluate(async () => {
    const scope = self as unknown as { PushEvent: new (type: string, init?: { data?: string }) => Event; registration: ServiceWorkerRegistration; dispatchEvent: (event: Event) => boolean };
    const send = async (data?: string) => {
      const event = new scope.PushEvent("push", data === undefined ? {} : { data });
      const waits: Promise<unknown>[] = [];
      Object.defineProperty(event, "waitUntil", { value: (p: Promise<unknown>) => waits.push(p) });
      scope.dispatchEvent(event);
      await Promise.all(waits);
    };
    await send(JSON.stringify({ title: "Medicine time", body: "Time for Rosa's 8 AM medicines.", url: "/privacy", tag: "c:medicines" }));
    await send(JSON.stringify({ title: "Family feed", body: "Your circle has a new update. Tap to read it.", url: "/circles/example/updates", tag: "c:feed" }));
    await send("not json");
    await send(JSON.stringify({ title: "Elsewhere", body: "x", url: "https://example.com/phish", tag: "c:other" }));
    const list = await scope.registration.getNotifications();
    return list.map((n: Notification) => ({ title: n.title, body: n.body, url: (n.data as { url: string }).url }));
  });
  expect(shown).toEqual(
    expect.arrayContaining([
      { title: "Medicine time", body: "Time for Rosa's 8 AM medicines.", url: "/privacy" },
      { title: "Family feed", body: "Your circle has a new update. Tap to read it.", url: "/circles/example/updates" },
      { title: "All Hands Care", body: "Open the app to see what is new.", url: "/" },
      // Only pages on this site: another site's address opens the home page.
      { title: "Elsewhere", body: "x", url: "/" },
    ]),
  );

  const tapped = await sw.evaluate(async () => {
    const scope = self as unknown as {
      NotificationEvent: new (type: string, init: { notification: Notification }) => Event;
      registration: ServiceWorkerRegistration;
      dispatchEvent: (event: Event) => boolean;
    };
    const [notification] = await scope.registration.getNotifications({ tag: "c:medicines" });
    const event = new scope.NotificationEvent("notificationclick", { notification });
    const waits: Promise<unknown>[] = [];
    Object.defineProperty(event, "waitUntil", { value: (p: Promise<unknown>) => waits.push(p) });
    scope.dispatchEvent(event);
    await Promise.all(waits);
    return (await scope.registration.getNotifications({ tag: "c:medicines" })).length;
  });
  expect(tapped).toBe(0);
  await page.waitForURL("**/privacy");
});

test("the timed route needs the cron secret", async ({ request }, info) => {
  test.skip(info.project.name !== "desktop-chrome", "API check; once");
  expect((await request.get("/api/cron/notify")).status()).toBe(401);
  expect((await request.get("/api/cron/notify", { headers: { authorization: "Bearer wrong" } })).status()).toBe(401);
  test.skip(!process.env.CRON_SECRET, "no cron secret here");
  const ok = await request.get("/api/cron/notify", { headers: { authorization: `Bearer ${process.env.CRON_SECRET}` } });
  expect(ok.status()).toBe(200);
  expect(await ok.json()).toEqual(expect.objectContaining({ sent: expect.any(Number), failed: expect.any(Number) }));
});
