import { ArrowRight, Check, MessageCirclePlus, UserPlus } from "lucide-react";
import Link from "next/link";

export function GettingStarted({ circleId, invited, posted }: { circleId: string; invited: boolean; posted: boolean }) {
  if (invited && posted) return null;
  const Icon = invited ? MessageCirclePlus : UserPlus;
  return (
    <section aria-labelledby="start-title" className="rounded-2xl bg-[#fae8de] p-5 text-primary-900">
      <p className="mb-2 flex items-center gap-2 text-hint font-semibold text-attn-ink">
        <Check size={17} /> Circle started · Step {posted || invited ? 3 : 2} of 3
      </p>
      <h2 id="start-title" className="font-display text-section">{invited ? "Share a first update" : "Who helps with care?"}</h2>
      <p className="mt-2 text-note">{invited
        ? "Give everyone a place to start. Share how today went or what would help tomorrow."
        : "Invite someone you trust. You choose what they see, and they can open their link without an account."}</p>
      <Link className="mt-4 inline-flex min-h-12 items-center gap-2 rounded-xl bg-primary-900 px-4 font-semibold text-white hover:bg-primary-700"
        href={`/circles/${circleId}/${invited ? "updates?compose=1" : "members?add=1"}`}>
        <Icon size={19} /> {invited ? "Share an update" : "Add a person"} <ArrowRight size={17} />
      </Link>
    </section>
  );
}
