import { describe, expect, test } from "vitest";
import type { Actor } from "@/lib/auth";
import { DEFAULT_SETTINGS, inQuietHours, isPushEndpoint, kindsFor, PushSubscriptionSchema, type NotifySettings } from "@/lib/notify/kinds";
import { planCircle, wallClock, type CircleSnapshot, type DatedEvent, type DatedTodo, type Recipient } from "@/lib/notify/plan";
import type { Visibility, HelperRole } from "@/lib/schema/circles";
import type { Medication } from "@/lib/schema/medications";

// Fictional circle: Grandma Rosa in New York. Winter: New York is UTC-5.
const CIRCLE = "11111111-1111-4111-8111-111111111111";
const NY = "America/New_York";
const OWNER = "owner-user";

function med(overrides: Partial<Medication> = {}): Medication {
  return {
    id: overrides.id ?? `med-${Math.random()}`,
    name: "Lisinopril",
    dose: "10 mg",
    amount: null,
    form: "tablet",
    schedule: "daily",
    every: null,
    weekdays: [],
    times: ["08:00"],
    startDate: null,
    stopDate: null,
    status: "active",
    reason: "blood pressure",
    instructions: null,
    prescriber: null,
    refillsLeft: null,
    lastRefill: null,
    source: "caregiver",
    updatedAt: "2026-11-01T12:00:00Z",
    ...overrides,
  };
}

function event(overrides: Partial<DatedEvent> = {}): DatedEvent {
  return {
    id: overrides.id ?? `event-${Math.random()}`,
    title: "Cardiology follow-up",
    date: "2026-12-02",
    startTime: "10:30",
    endTime: null,
    location: null,
    notes: null,
    repeat: "none",
    repeatUntil: null,
    going: null,
    needsVolunteer: false,
    createdAt: "2026-11-20T12:00:00Z",
    ...overrides,
  };
}

function todo(overrides: Partial<DatedTodo> = {}): DatedTodo {
  return {
    id: overrides.id ?? `todo-${Math.random()}`,
    title: "Pick up insulin",
    note: null,
    dueDate: "2026-12-01",
    assignee: { kind: "caregiver" },
    status: "open",
    doneAt: null,
    createdAt: "2026-11-20T12:00:00Z",
    ...overrides,
  };
}

function circle(overrides: Partial<CircleSnapshot> = {}): CircleSnapshot {
  return { id: CIRCLE, personName: "Rosa", timeZone: NY, medications: [], events: [], todos: [], updates: [], posts: [], ...overrides };
}

function settings(overrides: Partial<NotifySettings> = {}): NotifySettings {
  return { ...DEFAULT_SETTINGS, turnedOnAt: "2026-11-01T00:00:00Z", ...overrides };
}

function caregiver(overrides: Partial<Recipient> = {}): Recipient {
  return {
    key: `caregiver:${OWNER}`,
    actor: { kind: "caregiver", userId: OWNER, circleIds: [CIRCLE], role: "owner", accessToken: "" },
    settings: settings(),
    devices: [{ id: "device-owner", timeZone: NY }],
    ...overrides,
  };
}

function member(id: string, role: HelperRole = "family", visibility: Visibility = {}, overrides: Partial<Recipient> = {}): Recipient {
  const actor: Actor = { kind: "helper", memberId: id, circleId: CIRCLE, role, visibility };
  return {
    key: `member:${id}`,
    actor,
    settings: settings(),
    devices: [{ id: `device-${id}`, timeZone: NY }],
    lastSeenAt: "2026-11-25T12:00:00Z",
    lastToldAt: null,
    linkIssuedAt: "2026-11-01T12:00:00Z",
    lastChangesSentAt: null,
    ...overrides,
  };
}

const at = (iso: string) => new Date(iso);

describe("Family feed", () => {
  const feedSince = "2026-12-01T13:00:00Z";
  const now = at("2026-12-01T15:00:00Z");
  const post = { id: "a", authorMemberId: null, audience: "family" as const, createdAt: "2026-12-01T14:00:00Z" };
  const team = { ...post, id: "b", authorMemberId: "pat", audience: "team" as const };
  const owner = caregiver({ feedSince });
  const pat = member("pat", "family", {}, { feedSince });
  const manager = member("case", "care_manager", {}, { feedSince });
  const both = circle({ posts: [post, team] });

  test("only other readers hear about a post, with a private message and the right circle link", () => {
    const due = planCircle(both, [
      owner, pat, manager,
      member("lee", "family", {}, { feedSince }),
      member("hidden", "family", { hidden: ["updates"] }, { feedSince }),
      member("aide", "home_aide", {}, { feedSince }),
      member("day", "day_program", {}, { feedSince }),
    ], now);
    expect(due.map(({ recipient, slots }) => [recipient, slots])).toEqual([
      [owner.key, ["b"]], [pat.key, ["a"]], [manager.key, ["b"]], ["member:lee", ["a", "b"]],
    ]);
    for (const item of due) {
      expect(item.kind).toBe("feed");
      expect(item.message).toEqual({
        title: "Family feed", body: "Your circle has a new update. Tap to read it.", url: `/circles/${CIRCLE}/updates`, tag: `${CIRCLE}:feed`,
      });
    }
    expect(planCircle(circle({ posts: [post] }), [manager, owner], now)).toEqual([]);
  });

  test("no alerts before opt-in, after opt-out or while notifications are off", () => {
    expect(planCircle(both, [
      member("old-subscriber"),
      { ...pat, feedSince: null },
      { ...pat, settings: settings({ feed: false }) },
      { ...pat, settings: settings({ enabled: false }) },
      { ...pat, settings: settings({ turnedOnAt: now.toISOString() }) },
      { ...pat, feedSince: now.toISOString() },
      { ...pat, devices: [] },
    ], now)).toEqual([]);
  });

  test("groups overnight posts, excludes sent, future and stale posts and skips quiet devices", () => {
    const posts = [
      { ...post, id: "stale", createdAt: "2026-12-01T11:00:00Z" },
      { ...post, id: "one", createdAt: "2026-12-02T03:00:00Z" },
      { ...post, id: "two", createdAt: "2026-12-02T03:30:00Z" },
      { ...post, id: "future", createdAt: "2026-12-02T13:00:00Z" },
    ];
    const reader = { ...pat, feedSince: "2026-11-20T13:00:00Z", devices: [...pat.devices, { id: "west", timeZone: "America/Los_Angeles" }] };
    expect(planCircle(circle({ posts }), [pat], at("2026-12-02T04:00:00Z"))).toEqual([]);
    const morning = at("2026-12-02T12:00:00Z");
    const due = planCircle(circle({ posts }), [reader], morning);
    expect(due).toHaveLength(1);
    expect(due[0]).toMatchObject({ slots: ["one", "two"], deviceIds: ["device-pat"] });
    expect(planCircle(circle({ posts }), [{ ...reader, sentPosts: new Set(due[0].slots) }], morning)).toEqual([]);
  });
});

describe("medicine times", () => {
  const meds = (list: Medication[], when: string, who: Recipient[] = [caregiver({ settings: settings({ medicines: true }) })]) =>
    planCircle(circle({ medications: list }), who, at(when)).filter((item) => item.kind === "medicines");

  test("are off until the person switches them on", () => {
    expect(planCircle(circle({ medications: [med()] }), [caregiver()], at("2026-12-01T13:00:00Z"))).toEqual([]);
  });

  test("8 AM in New York is 13:00 UTC in winter; one message per time of day, never a name or a dose", () => {
    const due = meds([med({ name: "Lisinopril" }), med({ name: "Metformin", times: ["08:00", "20:00"] })], "2026-12-01T13:02:00Z");
    expect(due).toHaveLength(1);
    expect(due[0].message.body).toBe("Time for Rosa's 8 AM medicines.");
    expect(due[0].slots).toEqual(["2026-12-01T08:00"]);
    expect(JSON.stringify(due[0].message)).not.toMatch(/Lisinopril|Metformin|10 mg|blood pressure/);
    expect(due[0].message.url).toBe(`/circles/${CIRCLE}/medications`);
  });

  test("only inside the grace window after the time", () => {
    expect(meds([med()], "2026-12-01T12:59:00Z")).toHaveLength(0);
    expect(meds([med()], "2026-12-01T13:19:00Z")).toHaveLength(1);
    expect(meds([med()], "2026-12-01T13:21:00Z")).toHaveLength(0);
  });

  test("a time just before midnight is still sent by a run just after it", () => {
    expect(meds([med({ times: ["23:55"] })], "2026-12-02T05:03:00Z").map((item) => item.slots[0])).toEqual(["2026-12-01T23:55"]);
  });

  test("only when needed, stopped, and not yet started are skipped", () => {
    const now = "2026-12-01T13:05:00Z";
    expect(meds([med({ schedule: "as_needed" })], now)).toHaveLength(0);
    expect(meds([med({ status: "stopped", stopDate: "2026-11-30" })], now)).toHaveLength(0);
    expect(meds([med({ startDate: "2026-12-02" })], now)).toHaveLength(0);
    expect(meds([med({ startDate: "2026-12-01" })], now)).toHaveLength(1);
    expect(meds([med({ times: [] })], now)).toHaveLength(0);
  });

  test("every few days, certain weekdays, every few weeks and every few months", () => {
    // 2026-12-01 is a Tuesday.
    const now = "2026-12-01T13:05:00Z";
    expect(meds([med({ schedule: "every_x_days", every: 2, startDate: "2026-11-29" })], now)).toHaveLength(1);
    expect(meds([med({ schedule: "every_x_days", every: 2, startDate: "2026-11-30" })], now)).toHaveLength(0);
    expect(meds([med({ schedule: "weekdays", weekdays: [2, 4] })], now)).toHaveLength(1);
    expect(meds([med({ schedule: "weekdays", weekdays: [1, 3] })], now)).toHaveLength(0);
    expect(meds([med({ schedule: "every_x_weeks", every: 2, startDate: "2026-11-17" })], now)).toHaveLength(1);
    expect(meds([med({ schedule: "every_x_weeks", every: 2, startDate: "2026-11-24" })], now)).toHaveLength(0);
    expect(meds([med({ schedule: "every_x_months", every: 1, startDate: "2026-10-01" })], now)).toHaveLength(1);
    expect(meds([med({ schedule: "every_x_months", every: 2, startDate: "2026-11-01" })], now)).toHaveLength(0);
  });

  test("follow the circle's time zone, not the server's", () => {
    const la = circle({ timeZone: "America/Los_Angeles", medications: [med()] });
    const who = [caregiver({ settings: settings({ medicines: true }) })];
    expect(planCircle(la, who, at("2026-12-01T13:05:00Z"))).toHaveLength(0);
    expect(planCircle(la, who, at("2026-12-01T16:05:00Z"))).toHaveLength(1);
  });

  test("move with daylight saving time", () => {
    // Summer: New York is UTC-4, so 8 AM is 12:00 UTC.
    expect(meds([med()], "2026-07-01T12:05:00Z")).toHaveLength(1);
    expect(meds([med()], "2026-07-01T13:05:00Z")).toHaveLength(0);
    // March 8, 2026: clocks go from 2 AM to 3 AM. 8 AM that day is 12:00 UTC.
    expect(meds([med()], "2026-03-08T12:05:00Z")).toHaveLength(1);
    // A 2:30 AM time that does not exist that day is still sent once.
    const missing = meds([med({ times: ["02:30"] })], "2026-03-08T07:35:00Z").concat(meds([med({ times: ["02:30"] })], "2026-03-08T06:35:00Z"));
    expect(missing).toHaveLength(1);
    // November 1, 2026: 1:30 AM happens twice; the slot is the same both times, so it is claimed once.
    const first = meds([med({ times: ["01:30"] })], "2026-11-01T05:35:00Z");
    const second = meds([med({ times: ["01:30"] })], "2026-11-01T06:35:00Z");
    expect([...first, ...second].map((item) => item.slots[0]).every((slot) => slot === "2026-11-01T01:30")).toBe(true);
  });

  test("are sent in quiet hours, which they say on the switch", () => {
    expect(meds([med({ times: ["22:00"] })], "2026-12-02T03:05:00Z")).toHaveLength(1);
  });

  test("never reach someone the caregiver hid medicines from", () => {
    const hidden = member("m-1", "family", { hidden: ["medications"] }, { settings: settings({ medicines: true }) });
    const shown = member("m-2", "home_aide", {}, { settings: settings({ medicines: true }) });
    const due = meds([med()], "2026-12-01T13:05:00Z", [hidden, shown]);
    expect(due.map((item) => item.recipient)).toEqual(["member:m-2"]);
  });

  test("need a time zone to know when 8 AM is", () => {
    expect(planCircle(circle({ timeZone: null, medications: [med()] }), [caregiver({ settings: settings({ medicines: true }) })], at("2026-12-01T13:05:00Z"))).toEqual([]);
  });
});

describe("appointments", () => {
  const appointments = (events: DatedEvent[], when: string, who: Recipient[] = [caregiver()]) =>
    planCircle(circle({ events }), who, at(when)).filter((item) => item.kind === "appointments");

  test("the evening before, from 6 PM, without the title", () => {
    expect(appointments([event()], "2026-12-01T22:59:00Z")).toHaveLength(0);
    const due = appointments([event()], "2026-12-01T23:05:00Z");
    expect(due).toHaveLength(1);
    expect(due[0].message.title).toBe("Appointment tomorrow");
    expect(due[0].message.body).toBe("Rosa has an appointment tomorrow at 10:30 AM.");
    expect(due[0].slots).toEqual(["2026-12-02"]);
    expect(JSON.stringify(due[0])).not.toMatch(/Cardiology/);
  });

  test("several on one day are one message", () => {
    const due = appointments([event({ startTime: "14:00" }), event({ startTime: "09:00" }), event({ startTime: null })], "2026-12-01T23:05:00Z");
    expect(due).toHaveLength(1);
    expect(due[0].message.body).toBe("Rosa has 3 appointments tomorrow. The first is at 9 AM.");
  });

  test("held by quiet hours, then sent in the morning as today, before it starts", () => {
    const quietEvening = caregiver({ settings: settings({ quietStart: "17:00", quietEnd: "07:00" }) });
    expect(appointments([event()], "2026-12-01T23:05:00Z", [quietEvening])).toHaveLength(0);
    const morning = appointments([event()], "2026-12-02T12:05:00Z", [quietEvening]);
    expect(morning[0].message.body).toBe("Rosa has an appointment today at 10:30 AM.");
    expect(morning[0].slots).toEqual(["2026-12-02"]);
    expect(appointments([event()], "2026-12-02T15:31:00Z", [quietEvening])).toHaveLength(0);
  });

  test("to whoever is going and the caregiver, not to everyone", () => {
    const going = member("m-going");
    const other = member("m-other");
    const due = appointments([event({ going: { kind: "member", memberId: "m-going" } })], "2026-12-01T23:05:00Z", [caregiver(), going, other]);
    expect(due.map((item) => item.recipient).sort()).toEqual(["caregiver:owner-user", "member:m-going"]);
    expect(due.find((item) => item.recipient === "member:m-going")?.message.body).toBe("Rosa has an appointment tomorrow at 10:30 AM. You are going.");
  });

  test("repeating appointments count on the days they fall on", () => {
    expect(appointments([event({ date: "2026-11-25", repeat: "weekly" })], "2026-12-01T23:05:00Z")).toHaveLength(1);
    expect(appointments([event({ date: "2026-11-26", repeat: "weekly" })], "2026-12-01T23:05:00Z")).toHaveLength(0);
  });

  test("not when the calendar is hidden from them, or the kind is off", () => {
    const hidden = member("m-hidden", "family", { hidden: ["calendar"] });
    const due = appointments([event({ going: { kind: "member", memberId: "m-hidden" } })], "2026-12-01T23:05:00Z", [hidden, caregiver({ settings: settings({ appointments: false }) })]);
    expect(due).toEqual([]);
  });
});

describe("reminders due today", () => {
  const reminders = (todos: DatedTodo[], when: string, who: Recipient[] = [caregiver()]) =>
    planCircle(circle({ todos }), who, at(when)).filter((item) => item.kind === "reminders");

  test("one morning message for the reminders that are theirs", () => {
    expect(reminders([todo(), todo()], "2026-12-01T12:59:00Z")).toHaveLength(0);
    const due = reminders([todo(), todo(), todo({ dueDate: "2026-12-02" }), todo({ status: "done" })], "2026-12-01T13:05:00Z");
    expect(due).toHaveLength(1);
    expect(due[0].message.body).toBe("You have 2 reminders due today for Rosa.");
    expect(due[0].slots).toEqual(["2026-12-01"]);
    expect(JSON.stringify(due[0])).not.toMatch(/insulin/);
  });

  test("a person gets only their own, and a home aide too", () => {
    const aide = member("m-aide", "home_aide");
    const due = reminders([todo({ assignee: { kind: "member", memberId: "m-aide" } }), todo()], "2026-12-01T13:05:00Z", [aide]);
    expect(due).toHaveLength(1);
    expect(due[0].message.body).toBe("You have 1 reminder due today for Rosa.");
  });

  test("not after 8 PM", () => {
    expect(reminders([todo()], "2026-12-02T01:05:00Z")).toHaveLength(0);
  });
});

describe("something needs someone", () => {
  const needs = (c: Partial<CircleSnapshot>, when: string, who: Recipient[]) => planCircle(circle(c), who, at(when)).filter((item) => item.kind === "needs_someone");
  const now = "2026-12-01T15:00:00Z";
  const fresh = "2026-12-01T14:50:00Z";

  test("grouped, to people who can take it on, a few minutes after it is added", () => {
    const due = needs(
      {
        todos: [todo({ id: "t1", assignee: null, createdAt: fresh, dueDate: null }), todo({ id: "t2", assignee: null, createdAt: fresh, dueDate: null })],
        events: [event({ id: "e1", needsVolunteer: true, createdAt: fresh })],
      },
      now,
      [member("m-family"), member("m-cm", "care_manager"), member("m-aide", "home_aide"), caregiver()],
    );
    // Family can take a reminder and say they will go; case managers and aides can do neither. The
    // caregiver added these (no record of who added it means the caregiver), so is not told.
    expect(due.map((item) => item.recipient)).toEqual(["member:m-family"]);
    expect(due[0].message.body).toBe("Rosa's circle needs someone for 1 appointment and 2 reminders.");
    expect(due[0].slots).toEqual(["event:e1", "todo:t1", "todo:t2"]);
    expect(due[0].regroup?.(["todo:t2"]).body).toBe("Rosa's circle needs someone for 1 reminder.");
  });

  test("an appointment someone in the family added reaches the caregiver and the others, not them", () => {
    const due = needs(
      { events: [event({ id: "e2", needsVolunteer: true, createdAt: fresh, createdBy: "member:m-adder" })] },
      now,
      [member("m-adder"), member("m-other"), caregiver()],
    );
    expect(due.map((item) => item.recipient)).toEqual(["member:m-other", "caregiver:owner-user"]);
    // The caregiver's own appointments and reminders never come back to them.
    expect(needs({ events: [event({ needsVolunteer: true, createdAt: fresh, createdBy: "caregiver:owner-user" })], todos: [todo({ assignee: null, createdAt: fresh })] }, now, [caregiver()])).toEqual([]);
  });

  test("not while the caregiver may still be choosing someone, not once a day old, not twice", () => {
    const who = [member("m-family")];
    expect(needs({ todos: [todo({ assignee: null, createdAt: "2026-12-01T14:58:00Z" })] }, now, who)).toHaveLength(0);
    expect(needs({ todos: [todo({ assignee: null, createdAt: "2026-11-30T14:00:00Z" })] }, now, who)).toHaveLength(0);
    expect(needs({ todos: [todo({ id: "t1", assignee: null, createdAt: fresh })] }, now, [member("m-family", "family", {}, { sentNeeds: new Set(["todo:t1"]) })])).toHaveLength(0);
  });

  test("nothing from before they turned notifications on", () => {
    const late = member("m-family", "family", {}, { settings: settings({ turnedOnAt: "2026-12-01T14:55:00Z" }) });
    expect(needs({ todos: [todo({ assignee: null, createdAt: fresh })] }, now, [late])).toHaveLength(0);
  });

  test("not about reminders when reminders are hidden from them", () => {
    expect(needs({ todos: [todo({ assignee: null, createdAt: fresh })] }, now, [member("m-family", "family", { hidden: ["tasks"] })])).toHaveLength(0);
  });
});

describe("something changed", () => {
  const changes = (updates: CircleSnapshot["updates"], when: string, who: Recipient[]) => planCircle(circle({ updates }), who, at(when)).filter((item) => item.kind === "changes");

  test("bundled, once the caregiver has stopped for a while, only areas they can see", () => {
    const updates = [
      { area: "medications" as const, changedAt: "2026-12-01T14:40:00Z" },
      { area: "calendar" as const, changedAt: "2026-12-01T14:45:00Z" },
    ];
    expect(changes(updates, "2026-12-01T14:50:00Z", [member("m-1")])).toHaveLength(0);
    const due = changes(updates, "2026-12-01T15:00:00Z", [member("m-1"), member("m-2", "family", { hidden: ["medications"] })]);
    expect(due.map((item) => item.message.body)).toEqual(["New in medicines and the calendar. Tap to see what changed.", "New in the calendar. Tap to see what changed."]);
    expect(due[0].message.title).toBe("Rosa's circle was updated");
    expect(due[0].slots).toEqual(["2026-12-01"]);
  });

  test("not when they have opened the circle since, or were already told, or for the caregiver", () => {
    const updates = [{ area: "calendar" as const, changedAt: "2026-12-01T14:00:00Z" }];
    expect(changes(updates, "2026-12-01T15:00:00Z", [member("m-1", "family", {}, { lastSeenAt: "2026-12-01T14:30:00Z" })])).toHaveLength(0);
    expect(changes(updates, "2026-12-01T15:00:00Z", [member("m-1", "family", {}, { lastChangesSentAt: "2026-12-01T14:20:00Z" })])).toHaveLength(0);
    expect(changes(updates, "2026-12-01T15:00:00Z", [caregiver()])).toHaveLength(0);
  });

  test("at most one a day: the slot is the date where the circle is", () => {
    const updates = [{ area: "calendar" as const, changedAt: "2026-12-02T03:00:00Z" }];
    // 03:00 UTC on December 2 is still December 1 in New York; with no quiet hours it goes that night.
    const due = changes(updates, "2026-12-02T03:30:00Z", [member("m-1", "family", {}, { settings: settings({ quietStart: null, quietEnd: null }) })]);
    expect(due[0].slots).toEqual(["2026-12-01"]);
  });

  test("held in quiet hours, using the device's own time zone", () => {
    const updates = [{ area: "calendar" as const, changedAt: "2026-12-01T14:00:00Z" }];
    // 15:00 UTC is 10 AM in New York and 4 PM in Berlin.
    const berlin = member("m-1", "family", {}, { devices: [{ id: "d", timeZone: "Europe/Berlin" }], settings: settings({ quietStart: "13:00", quietEnd: "18:00" }) });
    expect(changes(updates, "2026-12-01T15:00:00Z", [berlin])).toHaveLength(0);
    const home = member("m-1", "family", {}, { devices: [{ id: "d", timeZone: NY }], settings: settings({ quietStart: "13:00", quietEnd: "18:00" }) });
    expect(changes(updates, "2026-12-01T15:00:00Z", [home])).toHaveLength(1);
  });
});

describe("everything off", () => {
  test("the one switch stops every kind", () => {
    const off = caregiver({ settings: settings({ enabled: false, medicines: true }) });
    expect(planCircle(circle({ medications: [med()], todos: [todo()] }), [off], at("2026-12-01T13:05:00Z"))).toEqual([]);
  });
});

describe("helpers", () => {
  test("quiet hours run past midnight", () => {
    expect(inQuietHours("22:00", "21:00", "07:00")).toBe(true);
    expect(inQuietHours("06:59", "21:00", "07:00")).toBe(true);
    expect(inQuietHours("07:00", "21:00", "07:00")).toBe(false);
    expect(inQuietHours("13:30", "13:00", "14:00")).toBe(true);
    expect(inQuietHours("13:30", null, null)).toBe(false);
  });

  test("the wall clock in a zone", () => {
    expect(wallClock(at("2026-12-01T13:05:00Z"), NY)).toEqual({ date: "2026-12-01", time: "08:05" });
    expect(wallClock(at("2026-12-02T04:30:00Z"), NY)).toEqual({ date: "2026-12-01", time: "23:30" });
  });

  test("push addresses are only the browsers' push services", () => {
    expect(isPushEndpoint("https://fcm.googleapis.com/fcm/send/abc")).toBe(true);
    expect(isPushEndpoint("https://web.push.apple.com/QGx")).toBe(true);
    expect(isPushEndpoint("https://updates.push.services.mozilla.com/wpush/v2/x")).toBe(true);
    expect(isPushEndpoint("https://wns2-par02p.notify.windows.com/w/?token=x")).toBe(true);
    expect(isPushEndpoint("http://fcm.googleapis.com/fcm/send/abc")).toBe(false);
    expect(isPushEndpoint("https://evil.example/fcm.googleapis.com")).toBe(false);
    expect(isPushEndpoint("https://fcm.googleapis.com.evil.example/x")).toBe(false);
    expect(isPushEndpoint("https://127.0.0.1/x")).toBe(false);
    expect(PushSubscriptionSchema.safeParse({ endpoint: "https://evil.example/x", keys: { p256dh: "a".repeat(40), auth: "b".repeat(16) } }).success).toBe(false);
  });

  test("which kinds can reach whom", () => {
    const owner: Actor = { kind: "caregiver", userId: OWNER, circleIds: [CIRCLE], role: "owner", accessToken: "" };
    expect(kindsFor(owner, CIRCLE)).toEqual(["feed", "appointments", "reminders", "needs_someone", "medicines"]);
    expect(kindsFor({ kind: "helper", memberId: "m", circleId: CIRCLE, role: "family", visibility: {} }, CIRCLE)).toEqual(["feed", "changes", "appointments", "reminders", "needs_someone", "medicines"]);
    expect(kindsFor({ kind: "helper", memberId: "m", circleId: CIRCLE, role: "home_aide", visibility: { hidden: ["medications", "calendar"] } }, CIRCLE)).toEqual(["changes", "reminders"]);
    expect(kindsFor({ kind: "helper", memberId: "m", circleId: CIRCLE, role: "family", visibility: {} }, "other-circle")).toEqual([]);
  });
});
