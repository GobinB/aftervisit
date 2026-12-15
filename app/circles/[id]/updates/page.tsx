import { ArrowDown, ArrowUp, Bell, Download, HeartHandshake, LockKeyhole, NotebookPen } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { PageHead } from "@/components/circles/PageHead";
import { Composer, RefreshFeed, Thread } from "@/components/journal/Journal";
import { getActor } from "@/lib/auth";
import { notificationsReady } from "@/lib/env";
import { can } from "@/lib/permissions";
import { Cursor } from "@/lib/schema/journal";
import { journalPage } from "@/services/journal";

export const metadata: Metadata = { title: "Family feed", robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

const link =
  "inline-flex min-h-11 items-center gap-2 rounded-xl border border-border-200 bg-white px-4 text-note font-semibold text-primary-700 hover:bg-sky-100";

export default async function UpdatesPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ time?: string; id?: string; compose?: string }>;
}) {
  const { id } = await params;
  const base = `/circles/${id}/updates`;
  const actor = await getActor(id);
  if (!actor) redirect(`/login?next=${base}`);
  const query = await searchParams;
  const cursor = Cursor.safeParse(query).data;
  const page = await journalPage(actor, id, cursor);
  if (!page) notFound();
  const canPost = can(actor, "updates:post", { circleId: id });
  const owner = can(actor, "export:download", { circleId: id });
  return (
    <>
      <PageHead
        title="Family feed"
        subtitle={canPost ? undefined : "Updates the family has shared with case managers."}
        actions={
          cursor ? (
            <Link className={link} href={base}>
              <ArrowUp size={17} />
              Latest updates
            </Link>
          ) : notificationsReady() ? (
            <Link className={link} href={owner ? `/circles/${id}/settings#notifications` : `/circles/${id}/account?show=notifications`}>
              <Bell size={17} aria-hidden="true" />
              Feed notifications
            </Link>
          ) : null
        }
      />
      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_17rem]">
        <div className="min-w-0 space-y-4">
          {!cursor && canPost && !page.error && <Composer key={id} circleId={id} startOpen={!page.posts.length} compose={query.compose === "1"} />}
          <div className="flex flex-wrap items-center justify-between">
            <h2 className="text-name font-semibold text-primary-900">{cursor ? "Earlier updates" : "Latest updates"}</h2>
            {!cursor && <RefreshFeed />}
          </div>
          {page.error ? (
            <p role="alert">
              Updates couldn’t load.{" "}
              <a href={base} className="underline">
                Try again
              </a>
            </p>
          ) : page.posts.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-border-200 bg-white p-6 text-center">
              <NotebookPen className="mx-auto mb-3 text-primary-700" />
              <h3 className="font-semibold">{cursor ? "You’ve reached the beginning." : "No updates yet"}</h3>
              {!cursor && canPost && (
                <p className="mt-1 text-note text-ink-500">Start with a moment from today, like a walk together or how lunch went.</p>
              )}
            </div>
          ) : (
            page.posts.map((post) => <Thread key={post.id} circleId={id} post={post} canPost={canPost} />)
          )}
          {page.next && (
            <Link className={link} href={`${base}?${new URLSearchParams(page.next)}`}>
              Older updates <ArrowDown size={17} />
            </Link>
          )}
        </div>
        <aside className="space-y-5 text-note text-ink-500">
          <div className="rounded-2xl bg-sky-100/70 p-5">
            <h2 className="flex items-center gap-2 font-semibold text-primary-900">
              <LockKeyhole size={18} />
              Who can see this?
            </h2>
            <p className="mt-2">
              {canPost
                ? "The caregiver and family can post and reply. Case managers can read posts that include them. Home aides and day programs don’t see the feed."
                : "You can read posts and replies shared with case managers. Family-only posts stay private."}
            </p>
            {owner && (
              <Link className="mt-2 inline-flex min-h-11 items-center font-semibold text-primary-700 underline" href={`/circles/${id}/members`}>
                Manage access in People
              </Link>
            )}
          </div>
          {can(actor, "tasks:read", { circleId: id }) && (
            <div className="px-2">
              <h2 className="flex items-center gap-2 font-semibold text-primary-900">
                <HeartHandshake size={20} />
                Need a hand?
              </h2>
              <p className="mt-1">
                Use{" "}
                <Link href={`/circles/${id}/todos`} className="font-semibold text-primary-700 underline">
                  Reminders
                </Link>{" "}
                to see what needs doing and who can help.
              </p>
            </div>
          )}
          {owner && (
            <div className="border-t border-border-200 pt-5">
              <a className={link} href={`${base}/export`} download>
                <Download size={17} />
                Download journal
              </a>
              <p className="mt-2 text-hint">All posts and replies in a text file, without photos. Keep this copy private.</p>
            </div>
          )}
        </aside>
      </div>
    </>
  );
}
