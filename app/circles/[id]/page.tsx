import { ArrowRight, Eye, UserPlus } from "lucide-react";
import { todayIn } from "@/lib/time-zone";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { LatestUpdate } from "@/components/journal/LatestUpdate";
import { GettingStarted } from "@/components/circles/GettingStarted";
import { SaveToAccountCard } from "@/components/circles/SaveToAccount";
import { Agenda } from "@/components/calendar/Agenda";
import { ActivityFeed, AddDetails, Alerts, AtAGlance, Card, MedsGlance, PeopleCard, SectionLabel, StatCards, TodayActions, TodayHeader, TodosGlance } from "@/components/circles/Today";
import { LastVisitCard } from "@/components/visits/VisitNotes";
import { getActor } from "@/lib/auth";
import { can } from "@/lib/permissions";
import { isMine, sortTodos } from "@/lib/schema/todos";
import { calendarItems } from "@/lib/calendar-rows";
import { addDays } from "@/lib/schema/events";
import { hasNotes } from "@/lib/schema/visits";
import { buildAlerts, buildFeed, buildTodayActions, buildTodayCards, missingDetails } from "@/lib/today";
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

/** The home of every circle. The caregiver sees numbers, activity and what needs them; a helper sees what their role allows. */
export default async function CircleToday({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const actor = await getActor(id);
  if (!actor) redirect(`/login?next=/circles/${id}`);
  // Today where the person lives (the server runs in UTC). getCircle is cached, so the read below is free.
  const today = todayIn((await getCircle(actor, id))?.time_zone);
  // Everything Today shows is read at once rather than one after another.
  const [content, listed, medications, todos, events, activity, visits, runner, welcome, notify] = await Promise.all([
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
  const soonFrom = addDays(today, -1);
  const soonTo = addDays(today, 14);
  const soon = events ? calendarItems(actor, id, events, [], people, soonFrom, soonTo) : [];
  const needsSomeone = soon.filter((item) => item.needsSomeone).length;
  const comingUp = events ? (
    <section aria-labelledby="soon-title">
      <SectionLabel>
        <span id="soon-title">Coming up</span>
      </SectionLabel>
      <Card>
        <Agenda items={soon} circleId={id} canEdit={false} limit={5} empty="Nothing in the next two weeks." />
        <Link href={`/circles/${id}/calendar`} className="flex items-center gap-1 border-t border-border-200 px-4 py-2.5 text-[13px] font-semibold text-primary-700 hover:text-primary-900">
          Calendar <ArrowRight className="size-3.5" aria-hidden="true" />
        </Link>
      </Card>
    </section>
  ) : null;
  const todoSection = todos ? (
    <section aria-labelledby="todos-title">
      <SectionLabel>
        <span id="todos-title">{actor.kind === "caregiver" ? "Reminders" : "Your reminders"}</span>
      </SectionLabel>
      <TodosGlance
        todos={todoRows(actor, id, nextTodos.slice(0, 5), people)}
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
  const meds = medications ? (
    <section aria-labelledby="meds-title">
      <SectionLabel>
        <span id="meds-title">Medications</span>
      </SectionLabel>
      <MedsGlance medications={medications} href={medsHref} />
    </section>
  ) : null;

  const header = (
    <TodayHeader
      help={
        canManage
          ? "Everything for today in one place. Tap a card to see more or add something; the menu takes you to each part."
          : "What is happening for " + personName + " today. Tap a card to see more."
      }
      actions={
        canManage ? (
          <Link
            href={peopleHref}
            className="inline-flex h-10 items-center gap-2 rounded-md border border-border-200 bg-white px-3.5 text-[14px] font-semibold text-primary-700 hover:bg-sky-100"
          >
            <UserPlus className="size-4" aria-hidden="true" /> Add a person
          </Link>
        ) : null
      }
    />
  );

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

  return (
    <>
      {header}
      {seeLine}
      {can(actor, "updates:read", { circleId: id }) && (
        <div className="mb-4"><LatestUpdate actor={actor} circleId={id} /></div>
      )}
      {canManage && people ? (
        <>
          <TodayActions actions={buildTodayActions(id)} />
          <div className="mt-3">
            <StatCards stats={buildTodayCards(id, content, medications, todos)} />
          </div>
          {fromVisit ? <div className="mt-5">{fromVisit}</div> : null}
          <div className="mt-5 grid gap-5 lg:grid-cols-[minmax(0,1fr)_320px]">
            <div className="min-w-0 space-y-5">
              {comingUp}
              {todoSection}
              <section aria-labelledby="activity-title">
                <SectionLabel>
                  <span id="activity-title">Recent activity</span>
                </SectionLabel>
                <ActivityFeed items={buildFeed(activity, people, 8, todos ?? [], events ?? [])} emptyHref={peopleHref} />
              </section>
              <section aria-labelledby="people-title">
                <SectionLabel>
                  <span id="people-title">People</span>
                </SectionLabel>
                <PeopleCard people={people.slice(0, 6)} showSeen href={peopleHref} linkLabel="Add or manage people" />
              </section>
            </div>
            {/* On phones, what needs the caregiver comes before the activity list. */}
            <div className="order-first space-y-5 lg:order-none">
              <GettingStarted circleId={id} people={people} />
              {notifyCard}
              {missingDetails(id, content).length ? (
                <section aria-labelledby="details-title">
                  <SectionLabel>
                    <span id="details-title">Add their details</span>
                  </SectionLabel>
                  <AddDetails items={missingDetails(id, content)} />
                </section>
              ) : null}
              <section aria-labelledby="alerts-title">
                <SectionLabel>
                  <span id="alerts-title">Needs you</span>
                </SectionLabel>
                <Alerts
                  alerts={[
                    ...(needsSomeone
                      ? [{ key: "events", label: "Events that need someone to go", count: needsSomeone, tone: "amber" as const, href: `/circles/${id}/calendar` }]
                      : []),
                    ...buildAlerts(id, people, Date.now(), todos ?? []),
                  ]}
                />
              </section>
              {meds}
              {content ? (
                <section aria-labelledby="glance-title">
                  <SectionLabel>
                    <span id="glance-title">At a glance</span>
                  </SectionLabel>
                  <AtAGlance content={content} href={summaryHref} />
                </section>
              ) : null}
            </div>
          </div>
        </>
      ) : (
        <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_320px]">
          <div className="min-w-0 space-y-5">
            {notifyCard}
            {fromVisit}
            {comingUp}
            {todoSection}
            {meds}
            {content ? (
              <section aria-labelledby="glance-title">
                <SectionLabel>
                  <span id="glance-title">At a glance</span>
                </SectionLabel>
                <AtAGlance content={content} href={summaryHref} />
              </section>
            ) : (
              <p className="text-ink-500">The care summary is not shared with you.</p>
            )}
          </div>
          <div className="space-y-5">
            {people ? (
              <section aria-labelledby="people-title">
                <SectionLabel>
                  <span id="people-title">People</span>
                </SectionLabel>
                <PeopleCard people={people.slice(0, 6)} showSeen={false} href={peopleHref} linkLabel="See everyone" />
              </section>
            ) : null}
            {/* Opened with their link: they may save it to their Google account. Signed in already: nothing to offer. */}
            {actor.kind === "helper" && !actor.userId ? <SaveToAccountCard circleId={id} /> : null}
          </div>
        </div>
      )}
    </>
  );
}
