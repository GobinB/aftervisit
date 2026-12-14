import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { CircleForm } from "@/components/circles/CircleForm";
import { BackLink } from "@/components/circles/PageHead";
import { CircleShell } from "@/components/circles/Shell";
import { CIRCLE_LIMIT } from "@/lib/schema/circles";
import { getActor } from "@/lib/auth";

export const metadata: Metadata = { title: "Start a care circle", robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

export default async function NewCirclePage() {
  const actor = await getActor();
  if (!actor || actor.kind !== "caregiver") redirect("/login?next=/circles/new");
  return (
    <CircleShell signedIn narrow>
      <BackLink href="/circles" label="Your circles" />
      <div className="rounded-2xl border border-border-200 bg-white p-5 sm:p-8">
        <h1 className="font-display text-page text-primary-900">Start a care circle</h1>
        {actor.circleIds.length >= CIRCLE_LIMIT ? (
          <p className="mt-3">You already run {CIRCLE_LIMIT} circles. You can still join other people’s circles.</p>
        ) : (
          <>
            <p className="mt-2 mb-7 text-ink-500">Just their name for now. You can add allergies, doctors and more later, from Today.</p>
            <CircleForm />
          </>
        )}
      </div>
    </CircleShell>
  );
}
