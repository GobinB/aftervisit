import { describe, expect, test, vi } from "vitest";
import type { Actor } from "@/lib/auth";
import { Change, Cursor, PostInput } from "@/lib/schema/journal";
import { journalPage, changeJournal } from "@/services/journal";
import { journalPhoto } from "@/services/circle-keys";

vi.mock("server-only", () => ({}));
vi.mock("@/store/db", () => ({
  clientFor: () => {
    throw Error("Unexpected database read");
  },
  serviceClient: () => {
    throw Error("Unexpected service access");
  },
}));

const circleId = "11111111-1111-4111-8111-111111111111";
const id = "22222222-2222-4222-8222-222222222222";
const empty = { circleId, audience: "family" as const, body: " ", symptoms: [], mood: null };

describe("family feed", () => {
  test("a check-in can be a single observation, never a blank or spoofed update", () => {
    for (const input of [{ mood: "Mixed" }, { symptoms: ["Tired"] }, { body: "Back home" }]) {
      expect(PostInput.safeParse({ ...empty, ...input }).success).toBe(true);
    }
    for (const input of [
      {},
      { mood: "Unknown" },
      { body: "test", author_member_id: id },
      { body: "test", audience: "public" },
      { body: "a".repeat(2001) },
      { symptoms: [" "] },
      { symptoms: Array(9).fill("Pain") },
      { photo: { data: "fake", key: "key" } },
    ]) {
      expect(Change.safeParse({ ...empty, ...input }).success).toBe(false);
    }
    expect(Change.safeParse({ circleId, id, body: " " }).success).toBe(false);
    expect(Change.safeParse({ circleId, id, body: "ok", audience: "team" }).success).toBe(false);
    expect(Cursor.safeParse({ time: "2026-12-11T00:00:00.123456+00:00", id }).success).toBe(true);
    expect(Cursor.safeParse({ time: "x,created_at.gt.now", id }).success).toBe(false);
  });

  test("restricted roles, hidden feeds and other circles never reach posts or photos", async () => {
    const family: Actor = { kind: "helper", role: "family", memberId: id, circleId, visibility: {} };
    const denied: Actor[] = [
      { ...family, visibility: { hidden: ["updates"] } },
      { ...family, circleId: id },
      { ...family, role: "home_aide" },
      { ...family, role: "day_program" },
      { kind: "caregiver", role: "owner", userId: id, circleIds: [id], accessToken: "" },
    ];
    for (const actor of denied) {
      expect(await journalPage(actor, circleId)).toBeNull();
      expect(await journalPhoto(actor, circleId, id)).toBeNull();
    }
    for (const actor of [...denied, { ...family, role: "care_manager" as const }]) {
      expect((await changeJournal(actor, { ...empty, body: "Hello" })).ok).toBe(false);
      expect((await changeJournal(actor, { circleId, id, body: "reply" })).ok).toBe(false);
      expect((await changeJournal(actor, { circleId, id, kind: "post" })).ok).toBe(false);
    }
  });
});
