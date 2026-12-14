import { ArrowRight, MessagesSquare } from "lucide-react";
import Link from "next/link";
import { LocalTime } from "@/components/ui/LocalTime";
import type { Actor } from "@/lib/auth";
import { can } from "@/lib/permissions";
import { journalPage } from "@/services/journal";

export async function LatestUpdate({ actor, circleId }: { actor: Actor; circleId: string }) {
  const page = await journalPage(actor, circleId, undefined, 1);
  if (!page) return null;
  const post = page.posts[0];
  const preview = post && [post.mood, ...post.symptoms, post.body, post.hasPhoto && "Photo"].filter(Boolean).join(" · ");
  return (
    <Link
      href={`/circles/${circleId}/updates`}
      className="no-print group flex min-w-0 items-center gap-3 rounded-2xl border border-border-200 bg-white p-4 shadow-sm hover:border-primary-700"
    >
      <span className="grid size-11 shrink-0 place-items-center rounded-full bg-attn-bg text-attn-ink">
        <MessagesSquare size={22} />
      </span>
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-baseline justify-between gap-x-2">
          <h2 className="font-display text-name text-primary-900">Family feed</h2>
          {post && (
            <span className="text-hint text-ink-500">
              <LocalTime iso={post.createdAt} />
            </span>
          )}
        </div>
        <p className="mt-0.5 line-clamp-2 text-note text-ink-500 [overflow-wrap:anywhere]">
          {post ? (
            <>
              <strong className="text-ink-900">{post.name}</strong> · {preview}
            </>
          ) : page.error ? (
            "Open to retry loading updates."
          ) : can(actor, "updates:post", { circleId }) ? (
            "Share a note, mood, symptoms or a photo."
          ) : (
            "Read updates shared with case managers."
          )}
        </p>
      </div>
      <ArrowRight size={20} className="shrink-0 text-primary-700" />
    </Link>
  );
}
