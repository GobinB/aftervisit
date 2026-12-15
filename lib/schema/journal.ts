import { z } from "zod";

export const MOODS = ["Good", "Mixed", "Low"] as const;
export const AUDIENCES = { family: "Caregiver and family", team: "Caregiver, family and case managers" } as const;
export const PAGE_SIZE = 12;

const uuid = z.string().uuid();
const encoded = z.string().regex(/^[A-Za-z0-9_-]+$/);
const Photo = z.object({ data: encoded.min(40).max(340000), key: encoded.length(43) }).strict();
export type JournalPhoto = z.infer<typeof Photo>;

export const PostInput = z
  .object({
    circleId: uuid,
    audience: z.enum(["family", "team"]),
    body: z.string().trim().max(2000),
    mood: z.enum(MOODS).nullable(),
    symptoms: z.array(z.string().trim().min(1).max(60)).max(8),
    photo: Photo.optional(),
  })
  .strict()
  .refine((p) => p.body || p.mood || p.symptoms.length || p.photo, "Add something to share.");

export const PostRef = z.object({ circleId: uuid, id: uuid }).strict();
export const ReplyInput = PostRef.extend({ body: z.string().trim().min(1).max(1000) });
export const Removal = PostRef.extend({ kind: z.enum(["post", "reply"]) });
export const Change = z.union([PostInput, ReplyInput, Removal]);
export type Change = z.infer<typeof Change>;

export type Reply = { readKey?: string; id: string; name: string; createdAt: string; body: string; removable: boolean };
export type Post = Reply &
  Pick<z.infer<typeof PostInput>, "audience" | "mood" | "symptoms"> & {
    hasPhoto: boolean;
    replies: Reply[];
  };
export const Cursor = z.object({ time: z.iso.datetime({ offset: true }), id: uuid });
export type Cursor = z.infer<typeof Cursor>;
