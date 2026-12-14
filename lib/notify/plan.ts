import type { Actor } from "@/lib/auth";
import { medsOnDay } from "@/lib/med-days";
import { can } from "@/lib/permissions";
import { addDays, occurrences, type CareEvent } from "@/lib/schema/events";
import { clockTime, type Medication } from "@/lib/schema/medications";
import type { Todo } from "@/lib/schema/todos";
import { zonedToUtc } from "@/lib/time-zone";
import { whoNeedsUpdate, type UpdateRow } from "@/lib/updates";
import { changedWords } from "@/lib/link-life";
import { inQuietHours, kindsFor, SETTING_OF, type NotifyKind, type NotifySettings } from "@/lib/notify/kinds";
import type { HelperRole, Visibility } from "@/lib/schema/circles";

/**
 * What is due to be sent, worked out from the circle and the clock alone, so it can be tested
 * without a database or a push service. The timed job (app/api/cron/notify) loads the circle, asks
 * this, claims each slot in notify_sent and sends what it won.
 *
 * Times: medicine and appointment times are wall-clock times where the person lives (the circle's
 * time zone). Quiet hours are wall-clock times where each device is.
 *
 * Nothing sent says what a reminder or appointment is called, names a medicine, or says whether a
 * dose was taken: titles are free text and could hold a diagnosis, and the app does not record doses.
 */

/** How late a timed job may run and still send a medicine time. Runs are every 5 minutes. */
export const MEDICINE_GRACE_MINUTES = 20;
/** A change is sent once the caregiver has stopped making changes for this long, so a burst is one message. */
export const CHANGES_SETTLE_MINUTES = 10;
/** Something that needs someone is sent this long after it is added (in case it is given to someone straight away). */
export const NEEDS_SETTLE_MINUTES = 5;
/** ...and not at all once it is a day old. */
export const NEEDS_MAX_HOURS = 24;
/** The evening before an appointment. */
export const APPOINTMENT_EVENING = "18:00";
/** The morning message about reminders due today: from this time... */
export const REMINDER_MORNING = "08:00";
/** ...until this time (later than that, the day is mostly over). */
export const REMINDER_LATEST = "20:00";

const MINUTE = 60_000;
/** Keep posts through overnight quiet hours, with a one-day cutoff for stale alerts. */
export const FEED_WINDOW_MS = 24 * 60 * MINUTE;

export type PlannedDevice = { id: string; timeZone: string | null };

export type Recipient = {
  /** "caregiver:<user id>" or "member:<member id>", as notify_sent and the activity log write it. */
  key: string;
  /** Built from the caregiver row or the member row, checked just before planning. */
  actor: Actor;
  settings: NotifySettings;
  devices: PlannedDevice[];
  /** People only: when they last opened the circle, were sent their link, and got their current link. */
  lastSeenAt?: string | null;
  lastToldAt?: string | null;
  linkIssuedAt?: string;
  /** When the last "something changed" notification was sent to them in this circle. */
  lastChangesSentAt?: string | null;
  /** The "needs someone" items already sent to them ("event:<id>", "todo:<id>"). */
  sentNeeds?: ReadonlySet<string>;
  /** Start of the current feed opt-in. Never alert on a backlog after switching it back on. */
  feedSince?: string | null;
  sentPosts?: ReadonlySet<string>;
};

/** `createdBy` is "caregiver:<id>" or "member:<id>", as events.created_by records it; null when not known. */
export type DatedEvent = CareEvent & { createdAt: string; createdBy?: string | null };
export type DatedTodo = Todo & { createdAt: string };

export type CircleSnapshot = {
  id: string;
  personName: string;
  /** The circle's time zone. Without one, nothing timed is sent (there is no way to know when 8 AM is). */
  timeZone: string | null;
  medications: Medication[];
  events: DatedEvent[];
  todos: DatedTodo[];
  updates: UpdateRow[];
  posts: { id: string; authorMemberId: string | null; audience: "family" | "team"; createdAt: string }[];
};

export type Message = { title: string; body: string; url: string; tag: string };

export type Planned = {
  recipient: string;
  kind: NotifyKind;
  /** Claimed in notify_sent before sending. A message goes when at least one of its slots was won. */
  slots: string[];
  message: Message;
  /** Seconds the push service may hold it for a phone that is off. */
  ttl: number;
  deviceIds: string[];
  /** When another run already sent some of the slots, the message for the rest. */
  regroup?: (won: string[]) => Message;
};

/** "2026-12-01" and "08:05" where the zone is, at that instant. */
export function wallClock(now: Date, timeZone: string): { date: string; time: string } {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone,
    hourCycle: "h23",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  }).formatToParts(now);
  const get = (type: string) => parts.find((part) => part.type === type)?.value ?? "00";
  return { date: `${get("year")}-${get("month")}-${get("day")}`, time: `${get("hour")}:${get("minute")}` };
}

const ms = (iso: string | null | undefined) => (iso ? new Date(iso).getTime() : 0);

function possessive(name: string): string {
  const trimmed = name.trim();
  return /s$/i.test(trimmed) ? `${trimmed}'` : `${trimmed}'s`;
}

function count(n: number, one: string, many: string): string {
  return n === 1 ? `1 ${one}` : `${n} ${many}`;
}

function andList(items: string[]): string {
  if (items.length <= 1) return items.join("");
  return `${items.slice(0, -1).join(", ")} and ${items.at(-1)}`;
}

/** The devices that may get a message now: all of them for medicine times, otherwise those not in quiet hours. */
function awake(recipient: Recipient, now: Date, circleZone: string | null, quietApplies: boolean): string[] {
  const { quietStart, quietEnd } = recipient.settings;
  return recipient.devices
    .filter((device) => {
      if (!quietApplies) return true;
      const zone = device.timeZone ?? circleZone;
      if (!zone) return true;
      return !inQuietHours(wallClock(now, zone).time, quietStart, quietEnd);
    })
    .map((device) => device.id);
}

function wants(recipient: Recipient, circleId: string, kind: NotifyKind): boolean {
  return recipient.settings.enabled && recipient.settings[SETTING_OF[kind]] && kindsFor(recipient.actor, circleId).includes(kind);
}

function memberIdOf(actor: Actor): string | null {
  return actor.kind === "helper" ? actor.memberId : null;
}

/** True when this person added the event. One with no record of who added it came from the caregiver (a visit summary). */
function addedBy(event: DatedEvent, recipient: Recipient): boolean {
  const by = event.createdBy ?? "caregiver:";
  return recipient.actor.kind === "caregiver" ? by.startsWith("caregiver:") : by === recipient.key;
}

/** Medicine times today (and late last night, for a run just after midnight), one message per time of day. */
function medicines(circle: CircleSnapshot, zone: string, now: Date): { slot: string; time: string }[] {
  const today = wallClock(now, zone).date;
  const due: { slot: string; time: string }[] = [];
  for (const date of [addDays(today, -1), today]) {
    // Active medicines only. medsOnDay leaves out "only when needed" and days outside the start date.
    const times = new Set(medsOnDay(circle.medications.filter((med) => med.status === "active"), date).flatMap((dose) => dose.times));
    for (const time of [...times].sort()) {
      const at = zonedToUtc(date, time, zone).getTime();
      if (now.getTime() >= at && now.getTime() < at + MEDICINE_GRACE_MINUTES * MINUTE) due.push({ slot: `${date}T${time}`, time });
    }
  }
  return due;
}

/**
 * Everything due for one circle at `now`, for each person who turned notifications on. Each person
 * gets at most one message of each kind per run.
 */
export function planCircle(circle: CircleSnapshot, recipients: Recipient[], now: Date): Planned[] {
  const out: Planned[] = [];
  const zone = circle.timeZone;
  const name = circle.personName.trim() || "the person you care for";
  const base = `/circles/${circle.id}`;
  const today = zone ? wallClock(now, zone).date : null;

  for (const recipient of recipients) {
    if (!recipient.settings.enabled || !recipient.devices.length) continue;
    const actor = recipient.actor;
    const memberId = memberIdOf(actor);
    const subject = { circleId: circle.id };
    const turnedOn = ms(recipient.settings.turnedOnAt);
    const push = (kind: NotifyKind, slots: string[], message: Omit<Message, "tag">, ttl: number, quietApplies = true) => {
      const deviceIds = awake(recipient, now, zone, quietApplies);
      if (!deviceIds.length || !slots.length) return;
      out.push({ recipient: recipient.key, kind, slots, message: { ...message, tag: `${circle.id}:${kind}` }, ttl, deviceIds });
    };

    // Medicine times: one message per time of day, never a name or a dose.
    if (zone && wants(recipient, circle.id, "medicines") && can(actor, "medications:read", subject)) {
      for (const due of medicines(circle, zone, now)) {
        push(
          "medicines",
          [due.slot],
          { title: "Medicine time", body: `Time for ${possessive(name)} ${clockTime(due.time)} medicines.`, url: `${base}/medications` },
          MEDICINE_GRACE_MINUTES * 60,
          false,
        );
      }
    }

    // Appointments: the evening before, to whoever is going and to the caregiver. Kept until the
    // first one starts, so quiet hours in the evening move it to the morning instead of losing it.
    if (zone && today && wants(recipient, circle.id, "appointments") && can(actor, "calendar:read", subject)) {
      for (const date of [today, addDays(today, 1)]) {
        const mine = circle.events
          .filter((event) => occurrences(event, date, date).length > 0)
          .filter((event) => actor.kind === "caregiver" || (event.going?.kind === "member" && event.going.memberId === memberId))
          .sort((a, b) => (a.startTime ?? "99").localeCompare(b.startTime ?? "99"));
        if (!mine.length) continue;
        const from = zonedToUtc(addDays(date, -1), APPOINTMENT_EVENING, zone).getTime();
        const first = mine.find((event) => event.startTime)?.startTime ?? null;
        const until = zonedToUtc(date, first ?? "12:00", zone).getTime();
        if (now.getTime() < from || now.getTime() >= until) continue;
        const when = date === today ? "today" : "tomorrow";
        const going = mine.some((event) => (actor.kind === "caregiver" ? event.going?.kind === "caregiver" : true));
        const body =
          mine.length === 1
            ? `${name} has an appointment ${when}${first ? ` at ${clockTime(first)}` : ""}.${going ? " You are going." : ""}`
            : `${name} has ${mine.length} appointments ${when}${first ? `. The first is at ${clockTime(first)}` : ""}.`;
        push("appointments", [date], { title: when === "today" ? "Appointment today" : "Appointment tomorrow", body, url: `${base}/calendar` }, Math.max(60, Math.round((until - now.getTime()) / 1000)));
      }
    }

    // Reminders due today that are theirs: one morning message.
    if (zone && today && wants(recipient, circle.id, "reminders")) {
      const mine = circle.todos.filter(
        (todo) =>
          todo.status === "open" &&
          todo.dueDate === today &&
          (actor.kind === "caregiver" ? todo.assignee?.kind === "caregiver" : todo.assignee?.kind === "member" && todo.assignee.memberId === memberId),
      );
      const visible = actor.kind === "caregiver" || can(actor, "tasks:read", subject) || can(actor, "tasks:read:own", { circleId: circle.id, assigneeId: memberId ?? undefined });
      const from = zonedToUtc(today, REMINDER_MORNING, zone).getTime();
      const until = zonedToUtc(today, REMINDER_LATEST, zone).getTime();
      if (mine.length && visible && now.getTime() >= from && now.getTime() < until) {
        push(
          "reminders",
          [today],
          { title: "Reminders for today", body: `You have ${count(mine.length, "reminder", "reminders")} due today for ${name}.`, url: `${base}/todos` },
          Math.round((until - now.getTime()) / 1000),
        );
      }
    }

    // Something new needs someone: to everyone who could take it on except whoever added it, once
    // per item, grouped. Reminders are added only by the caregiver; anyone in family can add an appointment.
    if (wants(recipient, circle.id, "needs_someone")) {
      const fresh = (slot: string, createdAt: string) => {
        const at = ms(createdAt);
        return !recipient.sentNeeds?.has(slot) && at > turnedOn && at <= now.getTime() - NEEDS_SETTLE_MINUTES * MINUTE && at > now.getTime() - NEEDS_MAX_HOURS * 60 * MINUTE;
      };
      const todos = actor.kind === "helper" && can(actor, "tasks:claim", subject)
        ? circle.todos.filter((todo) => todo.status === "open" && !todo.assignee && fresh(`todo:${todo.id}`, todo.createdAt) && (!today || !todo.dueDate || todo.dueDate >= today))
        : [];
      const events = can(actor, "calendar:edit", subject)
        ? circle.events.filter(
            (event) =>
              event.needsVolunteer &&
              !event.going &&
              !addedBy(event, recipient) &&
              fresh(`event:${event.id}`, event.createdAt) &&
              (!today || occurrences(event, today, addDays(today, 366), 1).length > 0),
          )
        : [];
      const slots = [...events.map((event) => `event:${event.id}`), ...todos.map((todo) => `todo:${todo.id}`)];
      if (slots.length) {
        const message = (chosen: string[]) => {
          const e = chosen.filter((slot) => slot.startsWith("event:")).length;
          const t = chosen.length - e;
          const what = andList([...(e ? [count(e, "appointment", "appointments")] : []), ...(t ? [count(t, "reminder", "reminders")] : [])]);
          return {
            title: "Can you help?",
            body: `${possessive(name)} circle needs someone for ${what}.`,
            url: e && !t ? `${base}/calendar` : t && !e ? `${base}/todos` : base,
            tag: `${circle.id}:needs_someone`,
          };
        };
        const before = out.length;
        push("needs_someone", slots, message(slots), 6 * 60 * 60);
        if (out.length > before) out[out.length - 1].regroup = message;
      }
    }

    // Use the same audience check as journalPage. A null author is the caregiver.
    if (recipient.feedSince && wants(recipient, circle.id, "feed")) {
      const family = can(actor, "updates:read:family", subject);
      const after = Math.max(turnedOn, ms(recipient.feedSince), now.getTime() - FEED_WINDOW_MS);
      const slots = circle.posts
        .filter((post) => {
          const at = ms(post.createdAt);
          return (
            post.authorMemberId !== memberId &&
            (post.audience === "team" || (family && post.audience === "family")) &&
            at > after && at <= now.getTime() &&
            !recipient.sentPosts?.has(post.id)
          );
        })
        .map((post) => post.id);
      push("feed", slots, { title: "Family feed", body: "Your circle has a new update. Tap to read it.", url: `${base}/updates` }, 6 * 60 * 60);
    }

    // Something changed that they have not seen: bundled, at most one a day.
    if (actor.kind === "helper" && wants(recipient, circle.id, "changes") && circle.updates.length) {
      const heardAt = Math.max(ms(recipient.lastToldAt), ms(recipient.lastChangesSentAt), turnedOn);
      const [pending] = whoNeedsUpdate(circle.updates, [
        {
          id: actor.memberId,
          circleId: circle.id,
          name: "",
          role: actor.role as HelperRole,
          visibility: actor.visibility as Visibility,
          lastSeenAt: recipient.lastSeenAt ?? null,
          lastToldAt: new Date(heardAt).toISOString(),
          linkIssuedAt: recipient.linkIssuedAt ?? new Date(0).toISOString(),
        },
      ]);
      const latest = Math.max(0, ...circle.updates.filter((row) => pending?.areas.includes(row.area)).map((row) => ms(row.changedAt)));
      if (pending && latest <= now.getTime() - CHANGES_SETTLE_MINUTES * MINUTE) {
        const day = today ?? now.toISOString().slice(0, 10);
        const words = changedWords(pending.areas);
        push(
          "changes",
          [day],
          { title: `${possessive(name)} circle was updated`, body: `New in ${words}. Tap to see what changed.`, url: base },
          12 * 60 * 60,
        );
      }
    }
  }
  return out;
}
