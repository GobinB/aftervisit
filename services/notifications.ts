import "server-only";
import type { Actor } from "@/lib/auth";
import { env, notificationsReady } from "@/lib/env";
import { linkTag } from "@/lib/helper-cookie";
import { helperFromRow, type MemberAccessRow } from "@/lib/helper-actor";
import { UPDATE_AREAS, type UpdateArea } from "@/lib/link-life";
import { kindsFor, type NotifyKind, type NotifySettings, type PushSubscriptionInput, type SettingsInput } from "@/lib/notify/kinds";
import { FEED_WINDOW_MS, planCircle, wallClock, type CircleSnapshot, type DatedEvent, type DatedTodo, type Planned, type Recipient } from "@/lib/notify/plan";
import { pushTo } from "@/lib/notify/send";
import { can } from "@/lib/permissions";
import { CircleContentSchema } from "@/lib/schema/circles";
import { addDays, type CareEvent } from "@/lib/schema/events";
import type { Medication } from "@/lib/schema/medications";
import { isTimeZone } from "@/lib/time-zone";
import { clientFor, serviceClient } from "@/store/db";

type SupabaseClient = ReturnType<typeof serviceClient>;

/**
 * Notifications for one person in one circle: their devices, their settings, and the timed run that
 * sends what is due (app/api/cron/notify). docs/decisions/0017-notifications.md.
 *
 * The caregiver's rows are read and written with their own session (row security); a person with a
 * link goes through the service role after `can()`, as everywhere else (docs/decisions/0004).
 */

type Result = { ok: true } | { ok: false; error: string };
const denied = "You cannot change notifications here.";
const generic = "That could not be saved. Try again.";

export type NotifyState = {
  /** False when this site has no keys for notifications: nothing is offered. */
  ready: boolean;
  /** Handed to the browser when it subscribes. Public by design. */
  publicKey: string;
  kinds: NotifyKind[];
  /** Null until they first turn notifications on in this circle. */
  settings: NotifySettings | null;
  caregiver: boolean;
};

/** Whose row it is: the caregiver's account, or a person's member row. */
function owner(actor: Actor): { user_id: string | null; member_id: string | null } {
  return actor.kind === "caregiver" ? { user_id: actor.userId, member_id: null } : { user_id: null, member_id: actor.memberId };
}

function settingsQuery(db: SupabaseClient, actor: Actor, circleId: string) {
  const query = db.from("notify_settings").select("*").eq("circle_id", circleId);
  return actor.kind === "caregiver" ? query.eq("user_id", actor.userId).is("member_id", null) : query.eq("member_id", actor.memberId);
}

function toSettings(row: Record<string, unknown>): NotifySettings {
  return {
    enabled: Boolean(row.enabled),
    feed: Boolean(row.feed_since),
    changes: Boolean(row.changes),
    appointments: Boolean(row.appointments),
    reminders: Boolean(row.reminders),
    needsSomeone: Boolean(row.needs_someone),
    medicines: Boolean(row.medicines),
    quietStart: (row.quiet_start as string | null) ?? null,
    quietEnd: (row.quiet_end as string | null) ?? null,
    turnedOnAt: row.turned_on_at as string,
  };
}

export async function getNotifyState(actor: Actor, circleId: string): Promise<NotifyState | null> {
  if (!can(actor, "notifications:own", { circleId })) return null;
  const ready = notificationsReady();
  const base = { ready, publicKey: ready ? env.vapidPublicKey : "", kinds: kindsFor(actor, circleId), caregiver: actor.kind === "caregiver" };
  if (!ready) return { ...base, settings: null };
  try {
    const { data } = await settingsQuery(clientFor(actor), actor, circleId).maybeSingle();
    return { ...base, settings: data ? toSettings(data) : null };
  } catch {
    return { ...base, settings: null };
  }
}

/** How this device opened the circle, kept on its row and checked again at every send. */
async function deviceAccess(actor: Actor): Promise<{ user_id: string | null; member_id: string | null; link_tag: string | null } | null> {
  if (actor.kind === "caregiver") return { user_id: actor.userId, member_id: null, link_tag: null };
  if (actor.userId) return { user_id: actor.userId, member_id: actor.memberId, link_tag: null };
  // Opened with the link: the actor exists only because the cookie matched the current link.
  const { data } = await serviceClient().from("members").select("token_hash").eq("id", actor.memberId).maybeSingle();
  const hash = (data?.token_hash as string | null) ?? null;
  return hash ? { user_id: null, member_id: actor.memberId, link_tag: linkTag(hash) } : null;
}

function zoneOrNull(value: string | undefined): string | null {
  return value && isTimeZone(value) ? value : null;
}

/**
 * Turns notifications on for this person in this circle, on this device: their settings (made with
 * the defaults the first time, switched back on otherwise) and the device's push address.
 */
export async function turnOnDevice(actor: Actor, circleId: string, subscription: PushSubscriptionInput, timeZone?: string): Promise<{ ok: true; settings: NotifySettings } | { ok: false; error: string }> {
  if (!can(actor, "notifications:own", { circleId })) return { ok: false, error: denied };
  if (!notificationsReady()) return { ok: false, error: "Notifications are not set up on this site yet." };
  const access = await deviceAccess(actor);
  if (!access) return { ok: false, error: generic };
  const db = clientFor(actor);
  const now = new Date().toISOString();

  const current = await settingsQuery(db, actor, circleId).maybeSingle();
  if (current.error) return { ok: false, error: generic };
  const wasOn = Boolean(current.data?.enabled);
  const saved = current.data
    ? await db
        .from("notify_settings")
        .update(wasOn ? { enabled: true } : { enabled: true, turned_on_at: now })
        .eq("id", current.data.id as string)
        .select("*")
        .maybeSingle()
    : await db
        .from("notify_settings")
        .insert({
          circle_id: circleId,
          ...owner(actor),
          turned_on_at: now,
          feed_since: can(actor, "updates:read", { circleId }) ? now : null,
        })
        .select("*")
        .maybeSingle();
  if (saved.error || !saved.data) return { ok: false, error: generic };

  const row = {
    circle_id: circleId,
    ...access,
    endpoint: subscription.endpoint,
    p256dh: subscription.keys.p256dh,
    auth: subscription.keys.auth,
    time_zone: zoneOrNull(timeZone),
    last_seen_at: now,
  };
  let device = await db.from("notify_devices").upsert(row, { onConflict: "circle_id,endpoint" }).select("id").maybeSingle();
  if (device.error && actor.kind === "caregiver") {
    // This device was last turned on by a person with a link (a shared tablet). The caregiver's own
    // session cannot see that row; the browser holding the push address shows it is this device.
    await serviceClient().from("notify_devices").delete().eq("circle_id", circleId).eq("endpoint", subscription.endpoint).not("member_id", "is", null);
    device = await db.from("notify_devices").upsert(row, { onConflict: "circle_id,endpoint" }).select("id").maybeSingle();
  }
  if (device.error || !device.data) return { ok: false, error: generic };
  return { ok: true, settings: toSettings(saved.data) };
}

/**
 * Called each time the app opens. "on": this device is turned on for this person here, and its keys
 * and time zone are brought up to date. "off": it is not (never turned on, turned off, or the device
 * now belongs to someone else).
 */
export async function checkDevice(actor: Actor, circleId: string, subscription: PushSubscriptionInput | null, timeZone?: string): Promise<"on" | "off"> {
  if (!can(actor, "notifications:own", { circleId }) || !notificationsReady() || !subscription) return "off";
  const db = clientFor(actor);
  const settings = await settingsQuery(db, actor, circleId).maybeSingle();
  if (settings.error || !settings.data?.enabled) return "off";
  const access = await deviceAccess(actor);
  if (!access) return "off";
  let query = db.from("notify_devices").select("id").eq("circle_id", circleId).eq("endpoint", subscription.endpoint);
  query = access.member_id ? query.eq("member_id", access.member_id) : query.is("member_id", null).eq("user_id", actor.kind === "caregiver" ? actor.userId : "");
  const { data } = await query.maybeSingle();
  if (!data) return "off";
  await db
    .from("notify_devices")
    .update({ p256dh: subscription.keys.p256dh, auth: subscription.keys.auth, time_zone: zoneOrNull(timeZone), last_seen_at: new Date().toISOString(), ...access })
    .eq("id", data.id as string);
  return "on";
}

/** Stops this device for this person in this circle. Their other devices keep going. */
export async function turnOffDevice(actor: Actor, circleId: string, endpoint: string): Promise<Result> {
  if (!can(actor, "notifications:own", { circleId })) return { ok: false, error: denied };
  const who = owner(actor);
  let query = clientFor(actor).from("notify_devices").delete().eq("circle_id", circleId).eq("endpoint", endpoint);
  query = who.member_id ? query.eq("member_id", who.member_id) : query.is("member_id", null).eq("user_id", who.user_id ?? "");
  const { error } = await query;
  return error ? { ok: false, error: generic } : { ok: true };
}

/** Everything off in one tap: nothing more is sent to any of their devices for this circle. */
export async function turnOffAll(actor: Actor, circleId: string): Promise<Result> {
  if (!can(actor, "notifications:own", { circleId })) return { ok: false, error: denied };
  const db = clientFor(actor);
  const current = await settingsQuery(db, actor, circleId).maybeSingle();
  if (current.error) return { ok: false, error: generic };
  if (current.data) {
    const { error } = await db.from("notify_settings").update({ enabled: false }).eq("id", current.data.id as string);
    if (error) return { ok: false, error: generic };
  }
  const who = owner(actor);
  let query = db.from("notify_devices").delete().eq("circle_id", circleId);
  query = who.member_id ? query.eq("member_id", who.member_id) : query.is("member_id", null).eq("user_id", who.user_id ?? "");
  const { error } = await query;
  return error ? { ok: false, error: generic } : { ok: true };
}

/** Each kind on or off, and quiet hours. Kinds that cannot reach this person stay as they are. */
export async function saveSettings(actor: Actor, input: SettingsInput): Promise<{ ok: true; settings: NotifySettings } | { ok: false; error: string }> {
  const circleId = input.circleId;
  if (!can(actor, "notifications:own", { circleId })) return { ok: false, error: denied };
  const db = clientFor(actor);
  const current = await settingsQuery(db, actor, circleId).maybeSingle();
  if (current.error || !current.data) return { ok: false, error: "Turn notifications on first." };
  const changeFeed = input.feed !== undefined && input.feed !== Boolean(current.data.feed_since) && can(actor, "updates:read", { circleId });
  const { data, error } = await db
    .from("notify_settings")
    .update({
      ...(changeFeed ? { feed_since: input.feed ? new Date().toISOString() : null } : {}),
      changes: input.changes,
      appointments: input.appointments,
      reminders: input.reminders,
      needs_someone: input.needsSomeone,
      medicines: input.medicines,
      quiet_start: input.quietStart,
      quiet_end: input.quietEnd,
    })
    .eq("id", current.data.id as string)
    .select("*")
    .maybeSingle();
  if (error || !data) return { ok: false, error: generic };
  return { ok: true, settings: toSettings(data) };
}

/** Signing out: this device stops getting the caregiver's notifications, in every circle. */
export async function forgetDeviceOnSignOut(actor: Actor | null, endpoint: string): Promise<void> {
  if (!actor || actor.kind !== "caregiver") return;
  try {
    await clientFor(actor).from("notify_devices").delete().eq("endpoint", endpoint).eq("user_id", actor.userId);
    // Devices tied to a person's row through this account: the service role, limited to this account.
    await serviceClient().from("notify_devices").delete().eq("endpoint", endpoint).eq("user_id", actor.userId);
  } catch {}
}

/* ------------------------------------------------------------------------------------------------
 * The timed run.
 * ---------------------------------------------------------------------------------------------- */

type DeviceRow = {
  id: string;
  circle_id: string;
  member_id: string | null;
  user_id: string | null;
  link_tag: string | null;
  endpoint: string;
  p256dh: string;
  auth: string;
  time_zone: string | null;
};

type MemberRow = MemberAccessRow & { last_seen_at: string | null; last_told_at: string | null; link_issued_at: string };

export type RunSummary = { circles: number; sent: number; gone: number; failed: number; skipped?: string };

function toMedication(row: Record<string, unknown>): Medication {
  return {
    id: row.id as string,
    name: "",
    dose: null,
    amount: null,
    form: null,
    schedule: row.schedule as Medication["schedule"],
    every: (row.every as number | null) ?? null,
    weekdays: ((row.weekdays as number[] | null) ?? []).map(Number),
    times: (row.times as string[] | null) ?? [],
    startDate: (row.start_date as string | null) ?? null,
    stopDate: (row.stop_date as string | null) ?? null,
    status: row.status as Medication["status"],
    reason: null,
    instructions: null,
    prescriber: null,
    refillsLeft: null,
    lastRefill: null,
    source: "caregiver",
    updatedAt: row.updated_at as string,
  };
}

function toEvent(row: Record<string, unknown>): DatedEvent {
  const memberId = (row.going_member_id as string | null) ?? null;
  return {
    id: row.id as string,
    title: "",
    date: row.event_date as string,
    startTime: (row.start_time as string | null) ?? null,
    endTime: (row.end_time as string | null) ?? null,
    location: null,
    notes: null,
    repeat: row.repeat as CareEvent["repeat"],
    repeatUntil: (row.repeat_until as string | null) ?? null,
    going: row.going_caregiver ? { kind: "caregiver" } : memberId ? { kind: "member", memberId } : null,
    needsVolunteer: Boolean(row.needs_volunteer),
    createdAt: row.created_at as string,
    createdBy: (row.created_by as string | null) ?? null,
  };
}

function toTodo(row: Record<string, unknown>): DatedTodo {
  const memberId = (row.assignee_member_id as string | null) ?? null;
  return {
    id: row.id as string,
    title: "",
    note: null,
    dueDate: (row.due_date as string | null) ?? null,
    assignee: row.assigned_to_caregiver ? { kind: "caregiver" } : memberId ? { kind: "member", memberId } : null,
    status: row.status as DatedTodo["status"],
    doneAt: null,
    createdAt: row.created_at as string,
  };
}

/**
 * Who in this circle gets notifications now, each with the devices that may still get them. Every
 * person's member row is checked here, as on every page; a device whose way in has ended is deleted.
 */
async function recipientsFor(db: SupabaseClient, circleId: string, devices: DeviceRow[]): Promise<{ recipients: Recipient[]; caregiverZone: string | null }> {
  const memberIds = [...new Set(devices.map((device) => device.member_id).filter((id): id is string => Boolean(id)))];
  const [settings, caregivers, members, sent] = await Promise.all([
    db.from("notify_settings").select("*").eq("circle_id", circleId).eq("enabled", true),
    db.from("circle_caregivers").select("user_id, role").eq("circle_id", circleId),
    memberIds.length
      ? db
          .from("members")
          .select("id, role, visibility, revoked_at, expires_at, token_hash, user_id, last_seen_at, last_told_at, link_issued_at")
          .eq("circle_id", circleId)
          .in("id", memberIds)
      : Promise.resolve({ data: [] as Record<string, unknown>[], error: null }),
    db.from("notify_sent").select("recipient, kind, slot, sent_at").eq("circle_id", circleId).in("kind", ["changes", "needs_someone"]).gte("sent_at", new Date(Date.now() - 45 * 86_400_000).toISOString()),
  ]);
  if (settings.error || caregivers.error || members.error || sent.error) throw new Error("load_failed");

  const owners = new Set((caregivers.data ?? []).filter((row) => row.role === "owner").map((row) => row.user_id as string));
  const memberRows = new Map((members.data ?? []).map((row) => [row.id as string, row as unknown as MemberRow]));
  const lastChanges = new Map<string, string>();
  const needsSent = new Map<string, Set<string>>();
  for (const row of sent.data ?? []) {
    const key = row.recipient as string;
    if (row.kind === "changes") {
      if ((row.sent_at as string) > (lastChanges.get(key) ?? "")) lastChanges.set(key, row.sent_at as string);
    } else {
      needsSent.set(key, (needsSent.get(key) ?? new Set()).add(row.slot as string));
    }
  }

  const recipients: Recipient[] = [];
  const stale: string[] = [];
  let caregiverZone: string | null = null;
  for (const row of settings.data ?? []) {
    const settingsRow = toSettings(row);
    const feedSince = row.feed_since as string | null;
    if (row.user_id) {
      const userId = row.user_id as string;
      if (!owners.has(userId)) continue;
      const mine = devices.filter((device) => !device.member_id && device.user_id === userId);
      caregiverZone ??= mine.find((device) => device.time_zone)?.time_zone ?? null;
      const key = `caregiver:${userId}`;
      recipients.push({
        key,
        actor: { kind: "caregiver", userId, circleIds: [circleId], role: "owner", accessToken: "" },
        settings: settingsRow,
        feedSince,
        devices: mine.map((device) => ({ id: device.id, timeZone: device.time_zone })),
        lastChangesSentAt: lastChanges.get(key) ?? null,
        sentNeeds: needsSent.get(key),
      });
      continue;
    }
    const memberId = row.member_id as string;
    const member = memberRows.get(memberId);
    if (!member) continue;
    let actor: Actor | null = null;
    const usable: DeviceRow[] = [];
    for (const device of devices.filter((item) => item.member_id === memberId)) {
      const access = device.user_id ? { via: "account" as const, userId: device.user_id } : { via: "link" as const, link: device.link_tag ?? "" };
      const helper = helperFromRow(member, circleId, access);
      if (helper) {
        actor ??= helper;
        usable.push(device);
      } else if (!member.revoked_at && new Date(member.expires_at).getTime() > Date.now()) {
        // The row still works, but not for this device's way in: it is gone for good.
        stale.push(device.id);
      }
    }
    if (!actor) continue;
    const key = `member:${memberId}`;
    recipients.push({
      key,
      actor,
      settings: settingsRow,
      feedSince,
      devices: usable.map((device) => ({ id: device.id, timeZone: device.time_zone })),
      lastSeenAt: member.last_seen_at,
      lastToldAt: member.last_told_at,
      linkIssuedAt: member.link_issued_at,
      lastChangesSentAt: lastChanges.get(key) ?? null,
      sentNeeds: needsSent.get(key),
    });
  }
  if (stale.length) await db.from("notify_devices").delete().in("id", stale);
  return { recipients, caregiverZone };
}

/** Only routing metadata leaves the journal. Keep this independent of time-sensitive reminders. */
async function recentPosts(db: SupabaseClient, circleId: string, now: Date, recipients: Recipient[]): Promise<CircleSnapshot["posts"]> {
  if (!recipients.some((r) => r.devices.length && r.feedSince && can(r.actor, "updates:read", { circleId }))) return [];
  const since = new Date(now.getTime() - FEED_WINDOW_MS).toISOString();
  const [posts, sent] = await Promise.all([
    db.from("journal_posts").select("id, author_member_id, audience, created_at").eq("circle_id", circleId)
      .gt("created_at", since).lte("created_at", now.toISOString()).order("created_at", { ascending: false }),
    db.from("notify_sent").select("recipient, slot").eq("circle_id", circleId).eq("kind", "feed").gt("sent_at", since),
  ]);
  if (posts.error || sent.error) throw new Error("load_failed");
  for (const recipient of recipients) {
    recipient.sentPosts = new Set(sent.data.filter((row) => row.recipient === recipient.key).map((row) => row.slot as string));
  }
  return posts.data.map((row) => ({
    id: row.id,
    authorMemberId: row.author_member_id,
    audience: row.audience,
    createdAt: row.created_at,
  }));
}

async function snapshot(db: SupabaseClient, circleId: string, fallbackZone: string | null, now: Date): Promise<CircleSnapshot | null> {
  const circle = await db.from("circles").select("content").eq("id", circleId).is("deleted_at", null).maybeSingle();
  if (circle.error || !circle.data) return null;
  const content = CircleContentSchema.safeParse(circle.data.content);
  const zone = (content.success ? content.data.time_zone : null) ?? fallbackZone;
  const from = addDays((zone ? wallClock(now, zone) : { date: now.toISOString().slice(0, 10) }).date, -2);
  const [meds, events, todos, updates] = await Promise.all([
    db
      .from("medications")
      .select("id, schedule, every, weekdays, times, start_date, stop_date, status, updated_at")
      .eq("circle_id", circleId)
      .eq("status", "active")
      .neq("schedule", "as_needed")
      .limit(500),
    db
      .from("events")
      .select("id, event_date, start_time, end_time, repeat, repeat_until, going_member_id, going_caregiver, needs_volunteer, created_at, created_by")
      .eq("circle_id", circleId)
      .or(`event_date.gte.${from},repeat.neq.none`)
      .limit(2000),
    db.from("todos").select("id, due_date, assignee_member_id, assigned_to_caregiver, status, created_at").eq("circle_id", circleId).eq("status", "open").limit(1000),
    db.from("circle_updates").select("area, changed_at").eq("circle_id", circleId),
  ]);
  if (meds.error || events.error || todos.error || updates.error) throw new Error("load_failed");
  return {
    id: circleId,
    personName: content.success ? content.data.person_name : "",
    timeZone: zone ?? null,
    posts: [],
    medications: (meds.data ?? []).map(toMedication),
    events: (events.data ?? []).map(toEvent),
    todos: (todos.data ?? []).map(toTodo),
    updates: (updates.data ?? [])
      .filter((row) => (UPDATE_AREAS as readonly string[]).includes(row.area as string))
      .map((row) => ({ area: row.area as UpdateArea, changedAt: row.changed_at as string })),
  };
}

/** Claims the slots in notify_sent. Returns the ones this run won; another run already has the rest. */
async function claim(db: SupabaseClient, circleId: string, planned: Planned, now: Date): Promise<string[]> {
  const rows = planned.slots.map((slot) => ({ circle_id: circleId, recipient: planned.recipient, kind: planned.kind, slot, sent_at: now.toISOString() }));
  const { data, error } = await db.from("notify_sent").upsert(rows, { onConflict: "circle_id,recipient,kind,slot", ignoreDuplicates: true }).select("slot");
  if (error) return [];
  return (data ?? []).map((row) => row.slot as string);
}

/**
 * One timed run: for every circle with a device turned on, work out what is due now and send it.
 * Safe to run twice at once: each send is claimed first.
 */
export async function runNotifications(now = new Date()): Promise<RunSummary> {
  const summary: RunSummary = { circles: 0, sent: 0, gone: 0, failed: 0 };
  if (!notificationsReady()) return { ...summary, skipped: "not_configured" };
  const db = serviceClient();
  const { data, error } = await db.from("notify_devices").select("id, circle_id, member_id, user_id, link_tag, endpoint, p256dh, auth, time_zone").limit(5000);
  if (error) throw new Error("load_failed");
  const byCircle = new Map<string, DeviceRow[]>();
  for (const row of (data ?? []) as DeviceRow[]) byCircle.set(row.circle_id, [...(byCircle.get(row.circle_id) ?? []), row]);

  for (const [circleId, devices] of byCircle) {
    try {
      const { recipients, caregiverZone } = await recipientsFor(db, circleId, devices);
      if (!recipients.length) continue;
      const circle = await snapshot(db, circleId, caregiverZone, now);
      if (!circle) continue;
      try {
        circle.posts = await recentPosts(db, circleId, now, recipients);
      } catch {
        // A journal outage must not prevent medication reminders from going out.
        summary.failed++;
      }
      summary.circles++;
      const byId = new Map(devices.map((device) => [device.id, device]));
      for (const planned of planCircle(circle, recipients, now)) {
        const won = await claim(db, circleId, planned, now);
        if (!won.length) continue;
        // Only part of a group was still unsent: say only those.
        const message = won.length === planned.slots.length || !planned.regroup ? planned.message : planned.regroup(won);
        for (const id of planned.deviceIds) {
          const device = byId.get(id);
          if (!device) continue;
          const result = await pushTo(device, message, planned.ttl);
          if (result === "sent") summary.sent++;
          else if (result === "gone") {
            summary.gone++;
            await db.from("notify_devices").delete().eq("endpoint", device.endpoint);
          } else summary.failed++;
        }
      }
    } catch {
      summary.failed++;
    }
  }
  return summary;
}

/** Old sent records and devices not opened in half a year go with the daily purge. */
export async function purgeNotifyRows(): Promise<void> {
  const db = serviceClient();
  await db.from("notify_sent").delete().lt("sent_at", new Date(Date.now() - 60 * 86_400_000).toISOString());
  await db.from("notify_devices").delete().lt("last_seen_at", new Date(Date.now() - 180 * 86_400_000).toISOString());
}

