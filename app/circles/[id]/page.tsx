import { ArrowRight, Eye, ChevronDown } from "lucide-react";
import { todayIn } from "@/lib/time-zone";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { journalPage } from "@/services/journal";
import { LatestUpdate } from "@/components/journal/LatestUpdate";
import { GettingStarted } from "@/components/circles/GettingStarted";
import { SaveToAccountCard } from "@/components/circles/SaveToAccount";
import { Agenda } from "@/components/calendar/Agenda";
import { ActivityFeed, AddDetails, Alerts, AtAGlance, Card, MedsGlance, PeopleCard, SectionLabel, TodayHeader, TodosGlance } from "@/components/circles/Today";
import { LastVisitCard } from "@/components/visits/VisitNotes";
import { getActor } from "@/lib/auth";
import { can } from "@/lib/permissions";
import { isMine, sortTodos } from "@/lib/schema/todos";
import { calendarItems } from "@/lib/calendar-rows";
import { addDays } from "@/lib/schema/events";
import { hasNotes } from "@/lib/schema/visits";
import { buildAlerts, buildFeed, missingDetails } from "@/lib/today";
import { todoRows, viewerOf } from "@/lib/todo-rows";
import { listActivity } from "@/services/activity";
import { getCircle } from "@/services/circles";
import { listEvents } from "@/services/events";
import { listMedications } from "@/services/medications";
import { getCircleRunner, listPeople } from "@/services/members";
import { firstName, seenText, whatTheySee } from "@/lib/what-you-see";
import { needsWelcome } from "@/lib/welcome-server";
import { TurnOnCard } from "@/components/notifications/TurnOnCard";
import { getNotifyState } from "@/services/notifications";
import { listTodos } from "@/services/todos";
import { listVisits } from "@/services/visits";

export const metadata: Metadata = { title: "Today", robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

/** The home of every circle. The caregiver sees what needs attention first; a helper sees what their role allows. */
export default async function CircleToday({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const actor = await getActor(id);
  if (!actor) redirect(`/login?next=/circles/${id}`);
  // Today where the person lives (the server runs in UTC). getCircle is cached, so the read below is free.
  const today = todayIn((await getCircle(actor, id))?.time_zone);
  // Everything Today shows is read at once rather than one after another.
  const [content, listed, medications, todos, events, activity, visits, runner, welcome, notify, journal] = await Promise.all([
    getCircle(actor, id),
    listPeople(actor, id),
    listMedications(actor, id),
    listTodos(actor, id),
    // A wide window, so the activity list can name events added for far-off dates.
    listEvents(actor, id, addDays(today, -90), addDays(today, 365)),
    listActivity(actor, id),
    listVisits(actor, id, 20),
    getCircleRunner(actor, id),
    needsWelcome(actor),
    getNotifyState(actor, id),
    journalPage(actor, id, undefined, 1),
  ]);
  if (!content && actor.kind === "caregiver") notFound();
  const personName = content?.person_name ?? "Your care circle";
  const people = listed.ok ? listed.people : null;
  const canManage = listed.ok && listed.canManage;
  const summaryHref = can(actor, "summary:read", { circleId: id }) ? `/circles/${id}/summary` : null;
  const peopleHref = `/circles/${id}/members`;
  const medsHref = `/circles/${id}/medications`;
  const viewer = viewerOf(actor);
  // The caregiver sees every open to-do; a helper sees theirs first, then ones they could take.
  const openTodos = sortTodos((todos ?? []).filter((todo) => todo.status === "open"));
  const nextTodos =
    actor.kind === "caregiver"
      ? openTodos
      : [...openTodos.filter((todo) => isMine(todo, viewer)), ...openTodos.filter((todo) => !todo.assignee)];
  const soonFrom = today;
  const soonTo = addDays(today, 14);
  const soon = events ? calendarItems(actor, id, events, [], people, soonFrom, soonTo) : [];
  const current = soon.filter(item => item.date === today || item.needsSomeone);
  const due = nextTodos.filter(todo => (todo.dueDate && todo.dueDate <= today) || !todo.assignee);
  const upcoming = current.length ? current : soon;
  const focusTodos = due.length ? due : nextTodos;
  const helpers = people?.some(person => person.kind === "member" && !person.revokedAt && person.expiresAt && Date.parse(person.expiresAt) > Date.now());
  const setup = canManage && people && journal && !journal.error && (!helpers || !journal.posts.length);
  const alerts = canManage && people ? buildAlerts(id, people, Date.now(), openTodos).filter(a => a.key !== "volunteer" || due.length > 3) : [];
  const hasSummary = content && (content.allergies.length || content.emergency_contacts.length || content.doctors.length || content.pharmacy);
  const comingUp = upcoming.length ? (
    <section aria-labelledby="soon-title">
      <SectionLabel>
        <span id="soon-title">{current.length ? "Appointments" : "Coming up"}</span>
      </SectionLabel>
      <Card>
        <Agenda items={upcoming} circleId={id} canEdit={false} limit={3} fromToday={false} empty="Nothing in the next two weeks." />
        <Link href={`/circles/${id}/calendar`} className="flex items-center gap-1 border-t border-border-200 px-4 py-2.5 text-note font-semibold text-primary-700 hover:text-primary-900">
          Calendar <ArrowRight className="size-3.5" aria-hidden="true" />
        </Link>
      </Card>
    </section>
  ) : null;
  const todoSection = focusTodos.length ? (
    <section aria-labelledby="todos-title">
      <SectionLabel>
        <span id="todos-title">{actor.kind === "caregiver" ? "Reminders" : "Your reminders"}</span>
      </SectionLabel>
      <TodosGlance
        todos={todoRows(actor, id, focusTodos.slice(0, 3), people)}
        circleId={id}
        href={`/circles/${id}/todos`}
        empty={actor.kind === "caregiver" ? "Nothing to do right now." : "Nothing is on your list."}
      />
    </section>
  ) : null;
  // What the newest visit said, cut down to what this viewer's role allows. Older visits are a tap away.
  const lastVisit = (visits ?? []).find(hasNotes);
  const fromVisit = lastVisit ? (
    <section aria-labelledby="visit-title">
      <SectionLabel>
        <span id="visit-title">From the last visit</span>
      </SectionLabel>
      <LastVisitCard visit={lastVisit} circleId={id} more={(visits ?? []).length - 1} />
    </section>
  ) : null;
  // Turn on reminders: asks the browser only from the tap. Nothing when this site has no keys for notifications.
  const notifyCard =
    notify?.ready && notify.kinds.length ? (
      <TurnOnCard
        circleId={id}
        publicKey={notify.publicKey}
        personName={personName}
        settingsHref={actor.kind === "caregiver" ? `/circles/${id}/settings#notifications` : `/circles/${id}/account?show=notifications`}
        showFeed={notify.kinds.includes("feed")}
        helper={actor.kind === "helper"}
      />
    ) : null;
  const meds = medications?.length ? (
    <section aria-labelledby="meds-title">
      <SectionLabel>
        <span id="meds-title">Medications</span>
      </SectionLabel>
      <MedsGlance medications={medications} href={medsHref} />
    </section>
  ) : null;

  // A person in the circle: one short line on what they can open, once the first-open welcome above has gone.
  const asker = runner && !runner.you && runner.name ? firstName(runner.name) : null;
  const seeLine =
    actor.kind === "helper" && !welcome ? (
      <p data-what-you-see className="mb-5 flex items-start gap-2 rounded-lg border border-border-200 bg-white px-3 py-2.5 text-note text-ink-500">
        <Eye className="mt-0.5 size-4 shrink-0 text-primary-700" aria-hidden="true" />
        <span>
          <span className="font-semibold text-ink-900">What you can see:</span> {seenText(whatTheySee(actor.role, actor.visibility))}.{" "}
          {asker ? `Ask ${asker} if you need more.` : "Ask the person who runs the circle if you need more."}
        </span>
      </p>
    ) : null;

  const feed = journal && (!setup || journal.posts.length > 0) ? (
    <LatestUpdate circleId={id} post={journal.posts[0]} error={journal.error} canPost={can(actor, "updates:post", { circleId: id })} />
  ) : null;
  const priorities = (
    <>
      {current.length ? comingUp : null}
      {due.length ? todoSection : null}
    </>
  );
  const history = canManage && people ? buildFeed(activity, people, 6, todos ?? [], events ?? []) : [];
  return (
    <>
      <TodayHeader help="See what’s coming up, offer to help and catch up with the circle. Open an item to see the details." />
      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1.5fr)_minmax(19rem,1fr)] lg:gap-8">
        <div className="min-w-0 space-y-6">
          {priorities}
          {setup && <GettingStarted circleId={id} invited={Boolean(helpers)} posted={Boolean(journal?.posts.length)} />}
          {events && todos && !current.length && !due.length && !setup && !alerts.length && (
            <p className="rounded-2xl bg-[#e2eee7] px-4 py-3 font-medium text-[#225343]">
              No appointments or reminders due today.
            </p>
          )}
          {feed && <div className="lg:hidden">{feed}</div>}
          {!current.length && comingUp}
          {!due.length && todoSection}
          {fromVisit}
          {alerts.length > 0 && <section><SectionLabel>Needs you</SectionLabel><Alerts alerts={alerts} /></section>}
        </div>
        <div className="min-w-0 space-y-5">
          {feed && <div className="hidden lg:block">{feed}</div>}
          {meds}
          {canManage && people && helpers && (
            <section>
              <SectionLabel>People</SectionLabel>
              <PeopleCard people={people.slice(0, 4)} showSeen href={peopleHref} linkLabel="Add or manage people" />
            </section>
          )}
          {actor.kind === "helper" && people && people.length > 0 && (
            <PeopleCard people={people.slice(0, 4)} showSeen={false} href={peopleHref} linkLabel="See everyone" />
          )}
          {notifyCard}
          {seeLine}
          {content && summaryHref && (hasSummary || canManage) ? (
            <details className="group rounded-2xl bg-white px-4 shadow-sm">
              <summary className="flex min-h-14 cursor-pointer list-none items-center justify-between font-semibold text-primary-900">
                {hasSummary ? "Care summary" : "Add care details"} <ChevronDown size={18} className="group-open:rotate-180" />
              </summary>
              <div className="space-y-3 pb-4">
                {hasSummary && <AtAGlance content={content} href={summaryHref} />}
                {canManage && <AddDetails items={missingDetails(id, content)} />}
                {!hasSummary && <Link href={summaryHref} className="block py-2 font-semibold text-primary-700">Full care summary</Link>}
              </div>
            </details>
          ) : null}
          {history.length > 1 && (
            <details className="group rounded-2xl bg-white px-4 shadow-sm">
              <summary className="flex min-h-14 cursor-pointer list-none items-center justify-between font-semibold text-primary-900">
                Recent activity <ChevronDown size={18} className="group-open:rotate-180" />
              </summary>
              <div className="pb-4"><ActivityFeed items={history} emptyHref={peopleHref} /></div>
            </details>
          )}
          {actor.kind === "helper" && !actor.userId ? <SaveToAccountCard circleId={id} /> : null}
        </div>
      </div>
    </>
  );
}
