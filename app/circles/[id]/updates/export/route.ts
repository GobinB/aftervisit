import { getActor } from "@/lib/auth";
import { can } from "@/lib/permissions";
import { AUDIENCES, type Cursor, type Post } from "@/lib/schema/journal";
import { journalPage } from "@/services/journal";

export const dynamic = "force-dynamic";

function textOf(post: Post) {
  return [
    `${post.createdAt} · ${post.name} · ${AUDIENCES[post.audience]}`,
    post.body,
    post.mood && `Mood: ${post.mood}`,
    post.symptoms.length ? `Symptoms: ${post.symptoms.join(", ")}` : "",
    post.hasPhoto && "[Photo omitted]",
    ...post.replies.map((reply) => `  Reply · ${reply.createdAt} · ${reply.name}\n  ${reply.body}`),
  ]
    .filter(Boolean)
    .join("\n");
}

export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const actor = await getActor(id);
  if (!actor || !can(actor, "export:download", { circleId: id })) return new Response(null, { status: 404 });
  const encoder = new TextEncoder();
  let cursor: Cursor | undefined;
  const stream = new ReadableStream({
    async pull(controller) {
      const page = await journalPage(actor, id, cursor, 50);
      if (!page || page.error) return controller.error(new Error("Journal unavailable"));
      if (!cursor) controller.enqueue(encoder.encode("All Hands Care · Family feed · Times in UTC · Photos omitted\n\n"));
      for (const post of page.posts) controller.enqueue(encoder.encode(textOf(post) + "\n\n"));
      if (page.next) cursor = page.next;
      else controller.close();
    },
  });
  return new Response(stream, {
    headers: {
      "Content-Type": "text/plain; charset=utf-8",
      "Content-Disposition": 'attachment; filename="care-journal.txt"',
      "Cache-Control": "private, no-store",
    },
  });
}
