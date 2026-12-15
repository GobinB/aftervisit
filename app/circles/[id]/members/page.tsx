import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { CircleFrame, circleTabs, roleLine } from "@/components/circles/CircleFrame";
import { MembersPanel } from "@/components/circles/MembersPanel";
import { MEMBER_LIMIT } from "@/lib/schema/circles";
import { getActor } from "@/lib/auth";
import { getCircle } from "@/services/circles";
import { listPeople } from "@/services/members";

export const metadata: Metadata = { title: "People", robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

export default async function MembersPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ add?: string }> }) {
  const { id } = await params;
  const actor = await getActor(id);
  if (!actor) redirect(`/login?next=/circles/${id}/members`);
  const startAdding = (await searchParams).add === "1";
  const listed = await listPeople(actor, id);
  if (!listed.ok) notFound();
  const count = listed.people.filter(p => p.kind === "caregiver" || (!p.revokedAt && p.expiresAt && Date.parse(p.expiresAt) > Date.now())).length;
  const circle = await getCircle(actor, id);
  return (
    <>
      <CircleFrame personName={circle?.person_name ?? "Your care circle"} subtitle={roleLine(actor)} tabs={circleTabs(actor, id)} help="Everyone who helps. Add a person to give them their own link. Tap a name to add their phone number, share their link, make a new one, or remove them." active="people">
        {listed.canManage && <p className="mb-4 text-note text-ink-500">{count} of {MEMBER_LIMIT} places used, including you. Expired and removed links don’t count.</p>}
        <MembersPanel key={String(startAdding)} startAdding={startAdding} circleId={id} personName={circle?.person_name ?? "the circle"} people={listed.people} canManage={listed.canManage} />
      </CircleFrame>
    </>
  );
}
