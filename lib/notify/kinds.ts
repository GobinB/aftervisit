import { z } from "zod";
import type { Actor } from "@/lib/auth";
import { can } from "@/lib/permissions";

/**
 * Notifications (docs/decisions/0017-notifications.md). Shared by the screens and the server, so
 * nothing here reads the database or the environment.
 */
export const NOTIFY_KINDS = ["feed", "changes", "appointments", "reminders", "needs_someone", "medicines"] as const;
export type NotifyKind = (typeof NOTIFY_KINDS)[number];

export type NotifySettings = {
  /** The one switch for everything. Off: nothing is sent to any of their devices for this circle. */
  enabled: boolean;
  feed: boolean;
  changes: boolean;
  appointments: boolean;
  reminders: boolean;
  needsSomeone: boolean;
  medicines: boolean;
  /** "21:00" to "07:00": nothing but medicine times is sent then. Both null: no quiet hours. */
  quietStart: string | null;
  quietEnd: string | null;
  /** When they last turned notifications on. Nothing older than this is sent. */
  turnedOnAt: string;
};

export const DEFAULT_SETTINGS: Omit<NotifySettings, "turnedOnAt"> = {
  enabled: true,
  feed: true,
  changes: true,
  appointments: true,
  reminders: true,
  needsSomeone: true,
  medicines: false,
  quietStart: "21:00",
  quietEnd: "07:00",
};

export const SETTING_OF: Record<NotifyKind, keyof Pick<NotifySettings, "feed" | "changes" | "appointments" | "reminders" | "needsSomeone" | "medicines">> = {
  feed: "feed",
  changes: "changes",
  appointments: "appointments",
  reminders: "reminders",
  needs_someone: "needsSomeone",
  medicines: "medicines",
};

/** The switch for each kind, in plain words. */
export const KIND_WORDS: Record<NotifyKind, { label: string; help: (caregiver: boolean) => string }> = {
  feed: { label: "Family feed", help: () => "When someone else shares a new post you can see. The alert keeps the contents private." },
  changes: { label: "When something changes", help: () => "Once a day at most, when medicines, the calendar, reminders or notes change and you have not looked yet." },
  appointments: {
    label: "Appointments tomorrow",
    help: (caregiver) => (caregiver ? "The evening before anything on the calendar." : "The evening before an appointment you are going to."),
  },
  reminders: { label: "Reminders due today", help: () => "One message in the morning for the reminders that are yours." },
  needs_someone: {
    label: "When help is needed",
    help: (caregiver) => (caregiver ? "When someone else adds an appointment that needs someone to go." : "When a reminder or appointment is added that needs someone."),
  },
  medicines: { label: "Medicine times", help: () => "At each time of day medicines are taken. Sent even in quiet hours." },
};

const CLOCK = /^([01]\d|2[0-3]):[0-5]\d$/;

/** The kinds that can reach this person, from what they can see and do in the circle. */
export function kindsFor(actor: Actor, circleId: string): NotifyKind[] {
  const subject = { circleId };
  const own = actor.kind === "helper" ? { circleId, assigneeId: actor.memberId } : subject;
  const kinds: NotifyKind[] = [];
  if (can(actor, "updates:read", subject)) kinds.push("feed");
  if (
    actor.kind === "helper" &&
    (can(actor, "medications:read", subject) ||
      can(actor, "calendar:read", subject) ||
      can(actor, "tasks:read", subject) ||
      can(actor, "tasks:read:own", own) ||
      can(actor, "summary:read", subject) ||
      can(actor, "visits:read", subject))
  ) {
    kinds.push("changes");
  }
  if (can(actor, "calendar:read", subject)) kinds.push("appointments");
  if (can(actor, "tasks:read", subject) || can(actor, "tasks:read:own", own)) kinds.push("reminders");
  // Only people who can take something on: claim a reminder, or say they will go. The caregiver hears
  // about appointments someone else added.
  if (can(actor, "calendar:edit", subject) || (actor.kind === "helper" && can(actor, "tasks:claim", subject))) kinds.push("needs_someone");
  if (can(actor, "medications:read", subject)) kinds.push("medicines");
  return kinds;
}

/**
 * Push services the browsers use. The server sends only to these, so a made-up address cannot make
 * it call anywhere else.
 */
const PUSH_HOSTS = [/^fcm\.googleapis\.com$/, /^android\.googleapis\.com$/, /(^|\.)push\.services\.mozilla\.com$/, /(^|\.)push\.apple\.com$/, /(^|\.)notify\.windows\.com$/];

export function isPushEndpoint(value: string): boolean {
  try {
    const url = new URL(value);
    return url.protocol === "https:" && !url.port && !url.username && !url.password && PUSH_HOSTS.some((host) => host.test(url.hostname));
  } catch {
    return false;
  }
}

const base64url = (min: number, max: number) => z.string().min(min).max(max).regex(/^[A-Za-z0-9_-]+=*$/);

/** What the browser hands over when notifications are turned on (PushSubscription.toJSON()). */
export const PushSubscriptionSchema = z.object({
  endpoint: z.string().max(1000).refine(isPushEndpoint, "Not a push address."),
  keys: z.object({ p256dh: base64url(20, 200), auth: base64url(8, 100) }),
});
export type PushSubscriptionInput = z.infer<typeof PushSubscriptionSchema>;

export const DeviceInputSchema = z
  .object({
    circleId: z.string().uuid(),
    subscription: PushSubscriptionSchema,
    timeZone: z.string().max(64).optional(),
  })
  .strict();

export const EndpointInputSchema = z.object({ circleId: z.string().uuid(), endpoint: z.string().max(1000) }).strict();

export const SettingsInputSchema = z
  .object({
    circleId: z.string().uuid(),
    feed: z.boolean().optional(), // Older installed clients leave the new choice alone.
    changes: z.boolean(),
    appointments: z.boolean(),
    reminders: z.boolean(),
    needsSomeone: z.boolean(),
    medicines: z.boolean(),
    quietStart: z.string().regex(CLOCK).nullable(),
    quietEnd: z.string().regex(CLOCK).nullable(),
  })
  .strict()
  .refine((value) => (value.quietStart === null) === (value.quietEnd === null), { message: "Pick both times, or no quiet hours." });
export type SettingsInput = z.infer<typeof SettingsInputSchema>;

/** True when the clock time "HH:MM" falls in quiet hours. Quiet hours can run past midnight. */
export function inQuietHours(clock: string, start: string | null, end: string | null): boolean {
  if (!start || !end || start === end) return false;
  return start < end ? clock >= start && clock < end : clock >= start || clock < end;
}
