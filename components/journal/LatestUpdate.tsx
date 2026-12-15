import { ArrowRight, MessagesSquare } from "lucide-react";
import Link from "next/link";
import { LocalTime } from "@/components/ui/LocalTime";
import { Unread } from "@/components/journal/Unread";
import type { Post } from "@/lib/schema/journal";

export function LatestUpdate({ circleId, post, canPost, error }: { circleId: string; post?: Post; canPost: boolean; error: boolean }) {
  const preview = post && [post.mood, ...post.symptoms, post.body, post.hasPhoto && "Photo"].filter(Boolean).join(" · ");
  const replies = post?.replies.length ?? 0;
  return (
    <Link href={`/circles/${circleId}/updates`} className="group block rounded-2xl bg-[#e5eef8] p-4 transition hover:bg-[#dae8f7] sm:p-5">
      <div className="flex items-center gap-2 text-primary-900">
        <MessagesSquare size={21} />
        <h2 className="flex-1 text-name font-semibold">Family feed</h2>
        {post && <Unread ids={[post, ...post.replies].flatMap(row => row.readKey ? [row.readKey] : [])} />}
        <ArrowRight size={20} />
      </div>
      <p className="mt-2 line-clamp-2 text-label text-ink-900 [overflow-wrap:anywhere]">
        {post ? <><strong>{post.name}</strong> · {preview}</> : error ? "Open to retry loading updates." : canPost ? "Share a note, mood, symptoms or a photo." : "Read updates shared with case managers."}
      </p>
      {post && <p className="mt-2 text-hint text-primary-900">
        <LocalTime iso={post.createdAt} /> · {replies ? `${replies} ${replies === 1 ? "reply" : "replies"}` : canPost ? "Reply" : "View update"}
      </p>}
    </Link>
  );
}
