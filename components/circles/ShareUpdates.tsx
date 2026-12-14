"use client";

import { Link2, Loader2, Send } from "lucide-react";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState, useTransition } from "react";
import { currentMemberLinkAction, markToldAction, memberLinkAction, pendingUpdatesAction } from "@/app/actions/members";
import { memberUrl } from "@/components/circles/member-link";
import { ShareLink, type ShareableLink } from "@/components/circles/ShareLink";
import { changedWords, type UpdateArea } from "@/lib/link-life";

type Pending = { memberId: string; name: string; areas: UpdateArea[] };

const firstName = (name: string) => name.trim().split(/\s+/)[0] || name.trim();

function names(people: readonly Pending[]): string {
  const firsts = people.map((person) => firstName(person.name));
  if (firsts.length <= 2) return firsts.join(" and ");
  return `${firsts.slice(0, -1).join(", ")} and ${firsts.at(-1)}`;
}

/**
 * Shown to the caregiver after they change medicines, the calendar, reminders or the care summary
 * (by hand or from a visit summary) while someone who can see that has not heard about it. Each
 * name sends that person their same link with a message saying what changed. Opening it never
 * replaces an older link; "Make a new link" does, on a tap, since that stops the old one working. It goes away once
 * everyone is told, or opens their link, or the caregiver skips it.
 *
 * `pending` comes from the server (the circle's pages). Without it, the list is fetched here (the
 * end of a visit, which is not inside the circle's pages). `skip` leaves out people told some other way
 * on the same screen (at the end of a visit, the people it put down for something).
 */
export function ShareUpdates({ circleId, personName, pending: initial, skip }: { circleId: string; personName: string; pending?: Pending[]; skip?: readonly string[] }) {
  const router = useRouter();
  const pathname = usePathname();
  const [expanded, setExpanded] = useState(false);
  const [pending, setPending] = useState<Pending[] | null>(initial ?? null);
  const [share, setShare] = useState<{ link: ShareableLink; memberId: string } | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  // Someone whose older link only a tap may replace (it stops the one they have working).
  const [old, setOld] = useState<{ person: Pending; message: string } | null>(null);
  const [, start] = useTransition();

  useEffect(() => {
    if (initial) setPending(initial);
  }, [initial]);

  useEffect(() => {
    if (initial) return;
    let cancel = false;
    pendingUpdatesAction(circleId)
      .then((list) => {
        if (!cancel) setPending(list);
      })
      .catch(() => undefined);
    return () => {
      cancel = true;
    };
  }, [circleId, initial]);

  const list = (pending ?? []).filter((person) => !skip?.includes(person.memberId));
  // A separate reminder about care records can crowd the feed and look like a way to forward a post.
  if (pathname === `/circles/${circleId}/updates` || (!list.length && !share)) return null;
  const large = list.length > 5;
  const areas = [...new Set(list.flatMap((person) => person.areas))];

  function told(memberIds: string[]) {
    setPending((all) => (all ?? []).filter((person) => !memberIds.includes(person.memberId)));
    start(async () => {
      await markToldAction({ circleId, memberIds }).catch(() => undefined);
      if (initial) router.refresh();
    });
  }

  /** Their current link, never replaced by opening it. `replace` only after "Make a new link". */
  async function open(person: Pending, replace = false) {
    setError(null);
    setOld(null);
    setBusy(person.memberId);
    try {
      const result = replace ? await memberLinkAction({ circleId, memberId: person.memberId }) : await currentMemberLinkAction({ circleId, memberId: person.memberId });
      if (!result.ok) {
        if ("oldLink" in result) setOld({ person, message: result.error });
        else setError(result.error);
        return;
      }
      setShare({
        memberId: person.memberId,
        link: { url: memberUrl(result.token), name: result.name, email: result.email, phone: result.phone, hasPin: result.hasPin, personName, changed: changedWords(person.areas), newLink: replace },
      });
    } catch {
      setError("The link could not be opened. Try again.");
    } finally {
      setBusy(null);
    }
  }

  if (share) {
    return (
      <div className="mb-5 max-w-xl">
        <ShareLink
          link={share.link}
          fresh={false}
          // Only "Yes, sent" counts. Done without it keeps them on the list, to tell later.
          onSent={() => told([share.memberId])}
          onDone={() => setShare(null)}
        />
      </div>
    );
  }

  return (
    <section aria-labelledby="share-updates-title" className="mb-5 rounded-lg border border-primary-700/25 bg-sky-100/60 p-4">
      <h2 id="share-updates-title" className="text-label font-semibold text-primary-900">
        Let people know what changed
      </h2>
      <p className="mt-0.5 text-note text-ink-900">
        {large ? `${list.length} people` : names(list)} {list.length === 1 ? "has" : "have"} not seen changes to {changedWords(areas)}.
      </p>
      {error ? (
        <p role="alert" className="mt-2 rounded-md bg-attn-bg px-3 py-2 text-hint text-attn-ink">
          {error}
        </p>
      ) : null}
      {old ? (
        <div className="mt-2 rounded-md bg-white px-3 py-2">
          <p className="text-note text-ink-900">{old.message}</p>
          <button
            type="button"
            disabled={busy !== null}
            onClick={() => open(old.person, true)}
            className="mt-2 inline-flex min-h-11 items-center gap-2 rounded-lg border border-border-200 bg-white px-4 text-note font-semibold text-primary-700 hover:bg-sky-100 disabled:opacity-50"
          >
            <Link2 className="size-4" aria-hidden="true" /> Make a new link
          </button>
        </div>
      ) : null}
      <div className="mt-3 flex flex-wrap items-center gap-2">
        {large && (
          <button type="button" aria-expanded={expanded} onClick={() => setExpanded(!expanded)}
            className="inline-flex min-h-11 items-center rounded-lg bg-white px-3 text-note font-semibold text-primary-700 hover:underline">
            {expanded ? "Hide people" : "Choose who to tell"}
          </button>
        )}
        {(!large || expanded) && list.map((person) => (
          <button
            key={person.memberId}
            type="button"
            disabled={busy !== null}
            onClick={() => open(person)}
            className="inline-flex min-h-11 items-center gap-2 rounded-lg bg-primary-700 px-4 text-note font-semibold text-white hover:bg-primary-900 disabled:opacity-50"
          >
            {busy === person.memberId ? <Loader2 className="size-4 animate-spin" aria-hidden="true" /> : <Send className="size-4" aria-hidden="true" />}
            Tell {firstName(person.name)}
          </button>
        ))}
        <button
          type="button"
          disabled={busy !== null}
          onClick={() => told(list.map((person) => person.memberId))}
          className="inline-flex min-h-11 items-center rounded-lg px-3 text-note font-medium text-ink-500 hover:bg-white hover:text-ink-900 disabled:opacity-50"
        >
          Skip this time
        </button>
      </div>
    </section>
  );
}
