import type { AddChoice } from "@/components/circles/QuickAdd";
import { circleTabs } from "@/components/circles/CircleFrame";
import { CircleShell } from "@/components/circles/Shell";
import { RecordTimeZone } from "@/components/circles/RecordTimeZone";
import { ShareUpdates } from "@/components/circles/ShareUpdates";
import { NotifyCheck } from "@/components/notifications/TurnOnCard";
import { env, notificationsReady } from "@/lib/env";
import { can } from "@/lib/permissions";
import { getActor } from "@/lib/auth";
import { getCircle, getPersonName, listCircles } from "@/services/circles";
import { getCircleRunner, getPendingUpdates } from "@/services/members";
import { whatTheySee } from "@/lib/what-you-see";
import { needsWelcome } from "@/lib/welcome-server";

/**
 * The circle's frame (sidebar, header, phone bar), drawn once and kept on screen while moving
 * between areas, so a click changes only the page inside. Pages still check access themselves
 * and send a signed-out visitor to sign in with the right return address.
 */
export default async function CircleLayout({ children, params }: { children: React.ReactNode; params: Promise<{ id: string }> }) {
  const { id } = await params;
  const actor = await getActor(id);
  if (!actor) return <>{children}</>;
  // Someone signed in (who runs this circle, or helps in it through their account) gets Sign out and a switcher between their circles.
  const signedIn = actor.kind === "caregiver" || Boolean(actor.userId);
  const account = signedIn ? await getActor() : null;
  const [content, personName, pending, circles, runner, welcome] = await Promise.all([
    getCircle(actor, id),
    getPersonName(actor, id),
    getPendingUpdates(actor, id),
    account ? listCircles(account) : Promise.resolve([]),
    getCircleRunner(actor, id),
    needsWelcome(actor),
  ]);
  const choices: AddChoice[] = [];
  const base = `/circles/${id}`;
  const subject = { circleId: id };
  if (can(actor, "updates:post", subject)) choices.push({ icon: "feed", label: "Share an update", href: `${base}/updates?compose=1` });
  if (can(actor, "calendar:edit", subject)) choices.push({ icon: "event", label: "Add an appointment", href: `${base}/calendar/new` });
  if (can(actor, "tasks:manage", subject)) choices.push({ icon: "reminder", label: "Add a reminder", href: `${base}/todos?add=1` });
  if (can(actor, "medications:edit", subject)) choices.push({ icon: "medicine", label: "Add a medication", href: `${base}/medications/new` });
  if (can(actor, "handoff:create", subject)) choices.push({ icon: "visit", label: "Scan after-visit summary", href: `/new?circle=${id}` });
  if (can(actor, "members:manage", subject)) choices.push({ icon: "person", label: "Add a person", href: `${base}/members?add=1` });
  return (
    <CircleShell
      signedIn={signedIn}
      circles={circles}
      circle={{
        personName: personName ?? "Your care circle",
        tabs: circleTabs(actor, id),
        choices,
        runner,
        // The first time someone opens their link: who added them and what they can see, until they tap Got it.
        welcome: welcome && actor.kind === "helper" ? { circleId: id, personName, sees: whatTheySee(actor.role, actor.visibility) } : null,
      }}
    >
      {/* After the caregiver changes something, the people who can see it are offered their same link with a note. */}
      {actor.kind === "caregiver" && content && !content.time_zone ? <RecordTimeZone circleId={id} /> : null}
      {/* Each time the app opens: is this device still on for notifications here. */}
      {notificationsReady() && can(actor, "notifications:own", { circleId: id }) ? <NotifyCheck circleId={id} publicKey={env.vapidPublicKey} /> : null}
      {pending.length ? <ShareUpdates circleId={id} personName={content?.person_name ?? "your person"} pending={pending} /> : null}
      {children}
    </CircleShell>
  );
}
