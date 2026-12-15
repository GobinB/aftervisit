"use server";

import { revalidatePath } from "next/cache";
import { getActor } from "@/lib/auth";
import { Change, PostRef } from "@/lib/schema/journal";
import { journalPhoto } from "@/services/circle-keys";
import { changeJournal } from "@/services/journal";

export async function journalAction(input: unknown) {
  const parsed = Change.safeParse(input);
  if (!parsed.success) return { ok: false as const, error: "Check your update and try again." };
  const { circleId } = parsed.data;
  const actor = await getActor(circleId);
  if (!actor) return { ok: false as const, error: "Open your circle again to continue." };
  const result = await changeJournal(actor, parsed.data);
  if (result.ok) {
    revalidatePath(`/circles/${circleId}`);
    revalidatePath(`/circles/${circleId}/updates`);
  }
  return result;
}

export async function journalPhotoAction(input: unknown) {
  const parsed = PostRef.safeParse(input);
  if (!parsed.success) return null;
  const { circleId, id } = parsed.data;
  const actor = await getActor(circleId);
  return actor ? journalPhoto(actor, circleId, id) : null;
}
