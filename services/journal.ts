import "server-only";
import { createHash, randomUUID } from "node:crypto";
import type { Actor } from "@/lib/auth";
import { wrapPhotoKey } from "@/services/circle-keys";
import { can } from "@/lib/permissions";
import { checkActorRateLimit } from "@/lib/ratelimit";
import { PAGE_SIZE, type Change, type Cursor, type Post, type Reply } from "@/lib/schema/journal";
import { clientFor, serviceClient } from "@/store/db";

const denied = { ok: false, error: "You cannot change this update. Open your circle again to check access." } as const;
const failed = { ok: false, error: "Could not save that change. Please try again." } as const;
const author = (actor: Actor) => (actor.kind === "helper" ? actor.memberId : null);
const fields = "id, created_at, author_member_id, body, members(name)";
const columns = `${fields}, mood, symptoms, audience, has_photo, journal_replies(${fields})`;
type EntryRow = {
  id: string;
  created_at: string;
  author_member_id: string | null;
  body: string;
  members: { name: string } | null;
};
type PostRow = EntryRow & Pick<Post, "mood" | "symptoms" | "audience"> & { has_photo: boolean; journal_replies: EntryRow[] };

function toEntry(actor: Actor, circleId: string, row: EntryRow): Reply {
  const owner = !row.author_member_id;
  const mine = author(actor) === row.author_member_id;
  const name = owner ? "Caregiver" : can(actor, "members:read", { circleId }) ? row.members?.name || "Family" : "Family";
  return {
    id: row.id,
    readKey: mine ? undefined : createHash("sha256").update([circleId, author(actor) ?? actor.userId, row.id].join(":")).digest("hex").slice(0, 32),
    name: mine ? `${name} (you)` : name,
    body: row.body,
    createdAt: row.created_at,
    removable: actor.kind === "caregiver" || (mine && can(actor, "updates:post", { circleId })),
  };
}

// Filter the parent before loading replies. Neither photo data nor key material is part of a feed response.
export async function journalPage(actor: Actor, circleId: string, cursor?: Cursor, limit = PAGE_SIZE) {
  if (!can(actor, "updates:read", { circleId })) return null;
  let query = clientFor(actor).from("journal_posts").select(columns).eq("circle_id", circleId);
  if (!can(actor, "updates:read:family", { circleId })) query = query.eq("audience", "team");
  if (cursor) query = query.or(`created_at.lt.${cursor.time},and(created_at.eq.${cursor.time},id.lt.${cursor.id})`);
  const { data, error } = await query
    .order("created_at", { ascending: false })
    .order("id", { ascending: false })
    .order("created_at", { referencedTable: "journal_replies" })
    .limit(limit + 1);
  if (error || !data) return { error: true, posts: [], next: null } as const;
  const posts: Post[] = (data as unknown as PostRow[]).slice(0, limit).map((row) => ({
    ...toEntry(actor, circleId, row),
    audience: row.audience,
    mood: row.mood,
    symptoms: row.symptoms,
    hasPhoto: row.has_photo,
    replies: row.journal_replies.map((reply) => toEntry(actor, circleId, reply)),
  }));
  const last = posts.at(-1);
  return { error: false, posts, next: data.length > limit && last ? { time: last.createdAt, id: last.id } : null } as const;
}

export async function changeJournal(actor: Actor, change: Change) {
  const { circleId } = change;
  if (!can(actor, "updates:post", { circleId }) || !can(actor, "updates:read:family", { circleId })) return denied;
  const member = author(actor);
  if ("kind" in change) {
    const table = change.kind === "post" ? "journal_posts" : "journal_replies";
    let query = clientFor(actor).from(table).delete().eq("circle_id", circleId).eq("id", change.id);
    if (member) query = query.eq("author_member_id", member);
    const { data, error } = await query.select("id").maybeSingle();
    return error || !data ? denied : ({ ok: true } as const);
  }
  if (!(await checkActorRateLimit(actor.kind === "helper" ? actor.memberId : actor.userId, "journal", 60))) {
    return { ok: false, error: "You’ve shared a lot this hour. Please try again later." } as const;
  }
  // Composite foreign keys enforce that the author and any parent belong to this circle.
  const common = { circle_id: circleId, author_member_id: member, body: change.body };
  if ("id" in change) {
    const { error } = await serviceClient()
      .from("journal_replies")
      .insert({ ...common, post_id: change.id });
    return error ? failed : ({ ok: true } as const);
  }
  const id = randomUUID();
  let wrapped = null;
  if (change.photo) {
    try {
      wrapped = wrapPhotoKey(actor, circleId, id, change.photo.key);
    } catch {
      return { ok: false, error: "We couldn’t protect this photo. Remove it to post without it." } as const;
    }
  }
  const { error } = await serviceClient()
    .from("journal_posts")
    .insert({
      ...common,
      id,
      audience: change.audience,
      mood: change.mood,
      symptoms: change.symptoms,
      photo: change.photo?.data ?? null,
      photo_key: wrapped,
    });
  return error ? failed : ({ ok: true } as const);
}
