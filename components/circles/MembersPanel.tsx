"use client";

import { ChevronDown, Link2, Share2, Trash2, UserCheck, UserPlus } from "lucide-react";
import { useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { addMemberAction, changeRoleAction, memberLinkAction, newLinkAction, revokeMemberAction, setVisibilityAction, undoAccountAction } from "@/app/actions/members";
import { useQuickAdd } from "./QuickAdd";
import { CallButton } from "@/components/circles/CallButton";
import { memberUrl } from "@/components/circles/member-link";
import { PeopleList } from "@/components/circles/PeopleList";
import { PhoneField } from "@/components/circles/PhoneField";
import { ShareLink, type ShareableLink } from "@/components/circles/ShareLink";
import { Avatar } from "@/components/ui/Avatar";
import { Badge } from "@/components/ui/Badge";
import { Switch } from "@/components/ui/Switch";
import { LocalTime } from "@/components/ui/LocalTime";
import { dateTime } from "@/lib/format";
import { LINK_IDLE_DAYS, LINK_MAX_DAYS } from "@/lib/link-life";
import { cleanPhone } from "@/lib/phone";
import { AREA_DETAILS, ROLE_DETAILS, SEE_PRESETS, presetFor } from "@/lib/share-message";
import { seenSentence, whatTheySee } from "@/lib/what-you-see";
import { AREA_LABELS, HELPER_ROLES, HELPER_ROLE_LABELS, READY_AREAS, type HelperRole, type PersonView, type VisibilityArea } from "@/lib/schema/circles";

const field = "mt-1.5 w-full min-h-12 rounded-xl border border-border-200 bg-white px-3 text-[16px] text-ink-900 outline-none focus:border-action-500";
const option = "flex min-h-12 cursor-pointer items-start gap-3 rounded-xl border border-border-200 bg-white px-3 py-2.5 has-[:checked]:border-primary-700 has-[:checked]:bg-sky-100/60";
const action = "inline-flex min-h-12 items-center justify-center gap-2 rounded-xl px-4 text-[15px] font-semibold disabled:opacity-50";

type Saved = { ok: boolean; error?: string; token?: string; memberId?: string; name?: string; email?: string | null; hasPin?: boolean };

export function MembersPanel({
  circleId,
  personName,
  people,
  canManage,
  startAdding = false,
}: {
  startAdding?: boolean;
  circleId: string;
  personName: string;
  people: PersonView[];
  canManage: boolean;
}) {
  const router = useRouter();
  const helpers = people.filter((person) => person.kind === "member");
  const [share, setShare] = useState<{ link: ShareableLink; fresh: boolean } | null>(null);
  const [adding, setAdding] = useState(startAdding || helpers.length === 0);
  useQuickAdd("person", "member-name", setAdding);
  const [open, setOpen] = useState<string | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  /** After a new link (a new person, or a replaced link): offer the three ways to send it. */
  async function linkReady(result: Saved, pin: string | null, fresh: boolean) {
    if (!result.ok) {
      setError(result.error ?? "That could not be saved. Try again.");
      return;
    }
    setError(null);
    if (result.token && result.name && result.memberId) {
      setShare({ link: { url: memberUrl(result.token), name: result.name, email: result.email ?? null, pin, hasPin: result.hasPin, personName }, fresh });
      setAdding(false);
    }
    router.refresh();
  }

  /** Tapping a name opens their profile. */
  function tap(person: PersonView) {
    setNote(null);
    setOpen(open === person.id ? null : person.id);
  }

  if (!canManage) return <PeopleList people={people} showSeen={false} showPhones />;

  return (
    <div className="space-y-5">
      {share ? <ShareLink link={share.link} fresh={share.fresh} onDone={() => setShare(null)} /> : null}
      {error ? (
        <p role="alert" className="rounded-xl bg-attn-bg px-3 py-2 text-attn-ink">
          {error}
        </p>
      ) : null}

      {share?.fresh && (
        <Link href={`/circles/${circleId}/updates?compose=1`} className="inline-flex min-h-12 items-center gap-2 rounded-xl bg-sky-100 px-4 font-semibold text-primary-900">
          Share an update with the circle →
        </Link>
      )}
      {adding ? (
        <div className="max-w-xl">
          <AddPerson circleId={circleId} onCancel={helpers.length ? () => setAdding(false) : undefined} onDone={(result, pin) => linkReady(result, pin, true)} />
        </div>
      ) : (
        <button type="button" onClick={() => setAdding(true)} className={`${action} bg-primary-700 text-white hover:bg-primary-900`}>
          <UserPlus className="size-5" aria-hidden="true" /> Add a person
        </button>
      )}

      <p aria-live="polite" className={note ? "rounded-lg bg-ok-bg px-3 py-2 text-[14px] font-medium text-ok-ink" : "sr-only"}>
        {note ?? ""}
      </p>

      <ul className="divide-y divide-border-200 overflow-hidden rounded-2xl border border-border-200 bg-white">
        {people.map((person) => {
          const member = person.kind === "member";
          const expanded = open === person.id;
          return (
            <li key={`${person.kind}-${person.id}`}>
              {member ? (
                <button
                  type="button"
                  onClick={() => tap(person)}
                  aria-expanded={expanded}
                  className="flex min-h-16 w-full items-center gap-3 px-4 py-3 text-left hover:bg-sky-100/40"
                >
                  <PersonLine person={person} />
                  <ChevronDown className={`size-5 shrink-0 text-ink-500 transition-transform ${expanded ? "rotate-180" : ""}`} aria-hidden="true" />
                </button>
              ) : (
                // The caregiver's own row: tap to add or change their own number.
                <button
                  type="button"
                  onClick={() => tap(person)}
                  aria-expanded={expanded}
                  className="flex min-h-16 w-full items-center gap-3 px-4 py-3 text-left hover:bg-sky-100/40"
                >
                  <PersonLine person={person} you />
                  <ChevronDown className={`size-5 shrink-0 text-ink-500 transition-transform ${expanded ? "rotate-180" : ""}`} aria-hidden="true" />
                </button>
              )}
              {!member && expanded ? (
                <div className="border-t border-border-200 bg-surface-50 px-4 py-4">
                  <PhoneField
                    circleId={circleId}
                    initial={person.phone ?? null}
                    label="Your phone number"
                    help="People in the circle see it here and on the Emergency page, so they can tap to call you."
                  />
                </div>
              ) : null}
              {member && expanded ? (
                <Profile
                  circleId={circleId}
                  person={person}
                  onShare={(result) =>
                    setShare({ link: { url: memberUrl(result.token), name: person.name, email: person.email ?? null, phone: person.phone ?? null, hasPin: result.hasPin, personName }, fresh: false })
                  }
                  onNewLink={(result) => linkReady(result, null, false)}
                  onChanged={(result) => {
                    if (!result.ok) setError(result.error ?? "That could not be saved. Try again.");
                    else {
                      setError(null);
                      router.refresh();
                    }
                  }}
                />
              ) : null}
            </li>
          );
        })}
      </ul>
    </div>
  );
}

function PersonLine({ person, you = false }: { person: PersonView; you?: boolean }) {
  return (
    <>
      <Avatar name={person.name} />
      <span className="min-w-0 flex-1">
        <span className="block truncate text-[16px] font-semibold text-ink-900">
          {person.name}
          {you ? <span className="font-normal text-ink-500"> (you)</span> : null}
        </span>
        <span className="block text-[13px] text-ink-500">
          {person.roleLabel}
          {person.phone ? <span className="tabular-nums"> · {person.phone}</span> : you ? " · add your phone number" : null}
          {person.kind === "member" && !person.revokedAt ? (
            person.lastSeenAt ? (
              <>
                {" · opened "}
                <LocalTime iso={person.lastSeenAt} />
              </>
            ) : (
              " · not opened yet"
            )
          ) : null}
        </span>
      </span>
      {person.revokedAt ? <Badge tone="attn">Removed</Badge> : person.locked ? <Badge tone="attn">Locked</Badge> : person.signedIn ? <Badge tone="ok">Signed in</Badge> : null}
    </>
  );
}

/**
 * "What can Sam see?" A preset for most people, switches for anyone who wants to choose. Each choice
 * says what it includes for the role picked, so a home aide on "Everything" reads "their own reminders".
 */
function WhatCanSee({ name, role, hidden, setHidden }: { name: string; role: HelperRole; hidden: VisibilityArea[]; setHidden: (next: VisibilityArea[]) => void }) {
  const preset = presetFor(hidden);
  const [custom, setCustom] = useState(preset === "custom");
  const first = name.trim().split(/\s+/)[0] || "they";
  return (
    <fieldset>
      <legend className="text-[16px] font-semibold text-ink-900">What can {first} see?</legend>
      <div className="mt-2 grid gap-2">
        {SEE_PRESETS.map((item) => (
          <label key={item.key} className={option}>
            <input
              type="radio"
              name={`see-${name}`}
              className="mt-1 size-5 shrink-0 accent-primary-700"
              checked={!custom && preset === item.key}
              onChange={() => {
                setCustom(false);
                setHidden([...item.hidden]);
              }}
            />
            <span>
              <span className="block font-semibold text-ink-900">{item.label}</span>
              <span className="block text-hint text-ink-500" data-includes>
                {seenSentence(whatTheySee(role, { hidden: [...item.hidden] }, "they"))}.{item.goodFor ? ` ${item.goodFor}` : ""}
              </span>
            </span>
          </label>
        ))}
        <label className={option}>
          <input type="radio" name={`see-${name}`} className="mt-1 size-5 shrink-0 accent-primary-700" checked={custom} onChange={() => setCustom(true)} />
          <span>
            <span className="block font-semibold text-ink-900">Let me choose</span>
            <span className="block text-hint text-ink-500">Turn each part on or off.</span>
          </span>
        </label>
      </div>
      {custom ? (
        <div className="mt-3 space-y-4 rounded-xl border border-border-200 bg-surface-50 p-3">
          {READY_AREAS.filter(area => area !== "updates" || role === "family" || role === "care_manager").map((area) => (
            <Switch
              key={area}
              id={`see-${name}-${area}`}
              label={AREA_LABELS[area]}
              helper={area === "updates" && role === "care_manager" ? "Read posts shared with case managers and their replies" : AREA_DETAILS[area]}
              checked={!hidden.includes(area)}
              onChange={(on) => setHidden(on ? hidden.filter((item) => item !== area) : [...hidden, area])}
            />
          ))}
        </div>
      ) : null}
    </fieldset>
  );
}

function AddPerson({ circleId, onDone, onCancel }: { circleId: string; onDone: (result: Saved, pin: string | null) => Promise<void>; onCancel?: () => void }) {
  const [name, setName] = useState("");
  const [role, setRole] = useState<HelperRole>("family");
  const [hidden, setHidden] = useState<VisibilityArea[]>([]);
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [pin, setPin] = useState("");
  const [problem, setProblem] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const first = name.trim().split(/\s+/)[0];

  function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!name.trim()) {
      setProblem("Enter their name.");
      return;
    }
    const checkedPhone = cleanPhone(phone);
    if (!checkedPhone.ok) {
      setProblem(checkedPhone.error);
      return;
    }
    if (pin && !/^\d{4}$/.test(pin)) {
      setProblem("A PIN is 4 numbers, or leave it blank.");
      return;
    }
    setProblem(null);
    start(async () => {
      const result = await addMemberAction({
        circleId,
        name: name.trim(),
        role,
        email: email.trim() || undefined,
        phone: phone.trim() || undefined,
        pin: pin || undefined,
        visibility: hidden.length ? { hidden } : {},
      });
      if (result.ok) {
        setName("");
        setRole("family");
        setHidden([]);
        setEmail("");
        setPhone("");
        setPin("");
      }
      await onDone(result, pin || null);
    });
  }

  return (
    <form onSubmit={onSubmit} className="space-y-6 rounded-2xl border border-border-200 bg-white p-4 sm:p-5" noValidate>
      <h2 className="font-display text-[22px] text-primary-900">Add a person</h2>
      <div>
        <label htmlFor="member-name" className="text-[16px] font-semibold text-ink-900">
          Their name
        </label>
        <input id="member-name" name="name" required className={field} value={name} placeholder="e.g. Sam" autoComplete="off" onChange={(e) => setName(e.target.value)} />
      </div>
      <div>
        <label htmlFor="member-role" className="font-semibold">Who is {first || "this"}?</label>
        <select id="member-role" className={field} value={role} onChange={(e) => setRole(e.target.value as HelperRole)}>
          {HELPER_ROLES.map((item) => <option key={item} value={item}>{HELPER_ROLE_LABELS[item]}</option>)}
        </select>
        <p className="mt-1 text-hint text-ink-500">{ROLE_DETAILS[role]}</p>
      </div>
      <WhatCanSee name={name || "they"} role={role} hidden={hidden} setHidden={setHidden} />
      <details className="rounded-xl bg-paper-100 px-3">
        <summary className="cursor-pointer py-3 text-note font-semibold text-primary-700">Optional phone, email and PIN</summary>
        <div className="grid gap-4 pb-4 sm:grid-cols-2">
          <div>
            <label htmlFor="member-phone" className="text-[15px] font-semibold text-ink-900">
              Phone <span className="font-normal text-ink-500">(optional)</span>
            </label>
            <input
              id="member-phone"
              name="phone"
              type="tel"
              inputMode="tel"
              autoComplete="off"
              maxLength={30}
              className={`${field} tabular-nums`}
              value={phone}
              placeholder="e.g. 555-010-0142"
              onChange={(e) => setPhone(e.target.value)}
            />
            <p className="mt-1 text-[13px] text-ink-500">For tap to call on the Emergency page.</p>
          </div>
          <div>
            <label htmlFor="member-email" className="text-[15px] font-semibold text-ink-900">
              Email <span className="font-normal text-ink-500">(optional)</span>
            </label>
            <input id="member-email" name="email" type="email" autoComplete="off" className={field} value={email} placeholder="e.g. sam@example.com" onChange={(e) => setEmail(e.target.value)} />
          </div>
          <div>
            <label htmlFor="member-pin" className="text-[15px] font-semibold text-ink-900">
              4-digit PIN <span className="font-normal text-ink-500">(optional)</span>
            </label>
            <input
              id="member-pin"
              name="pin"
              inputMode="numeric"
              autoComplete="off"
              maxLength={4}
              className={`${field} tracking-[0.3em]`}
              value={pin}
              placeholder="1234"
              onChange={(e) => setPin(e.target.value.replace(/\D/g, "").slice(0, 4))}
            />
            <p className="mt-1 text-[13px] text-ink-500">They type it when they open the link. It goes in the message with the link.</p>
          </div>
        </div>
      </details>
      {problem ? (
        <p role="alert" className="rounded-xl bg-attn-bg px-3 py-2 text-attn-ink">
          {problem}
        </p>
      ) : null}
      <div className="flex flex-col gap-2 sm:flex-row">
        <button type="submit" disabled={pending} className={`${action} bg-primary-700 text-white hover:bg-primary-900 sm:min-w-56`}>
          {pending ? "Adding" : first ? `Add ${first}` : "Add"}
        </button>
        {onCancel ? (
          <button type="button" onClick={onCancel} className={`${action} text-ink-500 hover:bg-paper-100`}>
            Cancel
          </button>
        ) : null}
      </div>
    </form>
  );
}

/** A person's small profile: share their link, new link, remove. What they see and their role sit under More. */
function Profile({
  circleId,
  person,
  onShare,
  onNewLink,
  onChanged,
}: {
  circleId: string;
  person: PersonView;
  onShare: (link: { token: string; hasPin: boolean }) => void;
  onNewLink: (result: Saved) => Promise<void>;
  onChanged: (result: Saved) => void;
}) {
  const [role, setRole] = useState<HelperRole>((HELPER_ROLES as readonly string[]).includes(person.role) ? (person.role as HelperRole) : "family");
  const [hidden, setHidden] = useState<VisibilityArea[]>((person.hidden ?? []) as VisibilityArea[]);
  const [confirm, setConfirm] = useState<"link" | "remove" | "undo" | null>(null);
  const [pending, start] = useTransition();
  const [problem, setProblem] = useState<string | null>(null);
  const ended = Boolean(person.expiresAt && new Date(person.expiresAt).getTime() <= Date.now());
  const first = person.name.trim().split(/\s+/)[0] || person.name;
  const removed = Boolean(person.revokedAt);

  const run = (work: () => Promise<Saved>, after?: (result: Saved) => Promise<void> | void) =>
    start(async () => {
      const result = await work();
      setConfirm(null);
      await (after ?? onChanged)(result);
    });

  return (
    <div className="space-y-4 border-t border-border-200 bg-surface-50 px-4 py-4">
      {removed ? (
        <p className="text-[14px] text-ink-500">{first}&apos;s link was turned off. Make a new link to let them back in; the old one stays off.</p>
      ) : ended ? (
        <p className="text-[14px] text-ink-500">{first}&apos;s link has ended. Make a new link and send it to them.</p>
      ) : null}
      {problem ? (
        <p role="alert" className="rounded-xl bg-attn-bg px-3 py-2 text-[14px] text-attn-ink">
          {problem}
        </p>
      ) : null}

      <div className="grid gap-2 sm:grid-cols-3">
        {!removed && !ended ? (
          <button
            type="button"
            disabled={pending}
            onClick={() =>
              start(async () => {
                setProblem(null);
                const result = await memberLinkAction({ circleId, memberId: person.id });
                if (result.ok) onShare({ token: result.token, hasPin: result.hasPin });
                else setProblem(result.error);
              })
            }
            className={`${action} bg-primary-700 text-white hover:bg-primary-900`}
          >
            <Share2 className="size-5" aria-hidden="true" /> Share
          </button>
        ) : null}
        {confirm === "link" ? null : (
          <button type="button" disabled={pending} onClick={() => (!removed && !ended ? setConfirm("link") : run(() => newLinkAction({ circleId, memberId: person.id }), onNewLink))} className={`${action} border border-border-200 bg-white text-primary-700 hover:bg-sky-100`}>
            <Link2 className="size-5" aria-hidden="true" /> New link
          </button>
        )}
        {removed || confirm === "remove" ? null : (
          <button type="button" disabled={pending} onClick={() => setConfirm("remove")} className={`${action} border border-border-200 bg-white text-attn-ink hover:bg-attn-bg`}>
            <Trash2 className="size-5" aria-hidden="true" /> Remove
          </button>
        )}
      </div>

      {person.signedIn ? (
        <div className="space-y-2 rounded-xl border border-border-200 bg-white p-3">
          <p className="flex items-start gap-2 text-[15px] text-ink-900">
            <UserCheck className="mt-0.5 size-5 shrink-0 text-ok-ink" aria-hidden="true" />
            <span>
              {first} signed in with Google{person.accountEmail ? <> as <strong className="break-all">{person.accountEmail}</strong></> : null}. Their link opens only when they are signed in
              with that account.
            </span>
          </p>
          {confirm === "undo" ? (
            <div role="group" aria-label={`Confirm undoing ${first}'s sign-in`} className="space-y-2">
              <p className="text-[15px] text-ink-900">{first}&apos;s link will open on its own again, for anyone who has it. {first} stays in the circle.</p>
              <div className="flex flex-wrap gap-2">
                <button type="button" disabled={pending} onClick={() => run(() => undoAccountAction({ circleId, memberId: person.id }))} className={`${action} bg-primary-700 text-white hover:bg-primary-900`}>
                  Yes, undo
                </button>
                <button type="button" onClick={() => setConfirm(null)} className={`${action} text-ink-500 hover:bg-paper-100`}>
                  Cancel
                </button>
              </div>
            </div>
          ) : (
            <button type="button" disabled={pending} onClick={() => setConfirm("undo")} className={`${action} border border-border-200 bg-white text-primary-700 hover:bg-sky-100`}>
              Undo
            </button>
          )}
        </div>
      ) : null}

      <div className="space-y-3 rounded-xl border border-border-200 bg-white p-3">
        {person.phone && !removed ? <CallButton phone={person.phone} name={person.name} size="small" /> : null}
        <PhoneField circleId={circleId} memberId={person.id} initial={person.phone ?? null} label={`${first}'s phone number`} help="Leave it blank and save to remove it." />
      </div>

      {confirm === "link" ? (
        <div role="group" aria-label={`Confirm a new link for ${first}`} className="space-y-2 rounded-xl border border-border-200 bg-white p-3">
          <p className="text-[15px] text-ink-900">
            The link {first} has now will stop working, on every phone that opened it.{person.signedIn ? ` The new one also opens only when ${first} is signed in.` : ""} Make a new one?
          </p>
          <p className="text-hint text-ink-500">To change what {first} sees, you do not need a new link: use More below, and it works on the same link right away.</p>
          <div className="flex flex-wrap gap-2">
            <button type="button" disabled={pending} onClick={() => run(() => newLinkAction({ circleId, memberId: person.id }), onNewLink)} className={`${action} bg-primary-700 text-white hover:bg-primary-900`}>
              Yes, new link
            </button>
            <button type="button" onClick={() => setConfirm(null)} className={`${action} text-ink-500 hover:bg-paper-100`}>
              Cancel
            </button>
          </div>
        </div>
      ) : null}
      {confirm === "remove" ? (
        <div role="group" aria-label={`Confirm removing ${first}`} className="space-y-2 rounded-xl border border-attn/30 bg-white p-3">
          <p className="text-[15px] text-ink-900">{first} will no longer be able to open the circle.</p>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              disabled={pending}
              onClick={() =>
                run(
                  () => revokeMemberAction({ circleId, memberId: person.id }),
                  (result) => onChanged(result),
                )
              }
              className={`${action} border-2 border-attn bg-white text-attn-ink hover:bg-attn-bg`}
            >
              Yes, remove {first}
            </button>
            <button type="button" onClick={() => setConfirm(null)} className={`${action} text-ink-500 hover:bg-paper-100`}>
              Cancel
            </button>
          </div>
        </div>
      ) : null}

      {!removed ? (
        <details className="rounded-xl border border-border-200 bg-white p-3">
          <summary className="min-h-8 cursor-pointer text-[15px] font-semibold text-ink-900">More: what {first} sees, role, when the link ends</summary>
          <div className="mt-4 space-y-5">
            <WhatCanSee name={person.name} role={role} hidden={hidden} setHidden={setHidden} />
            <div>
              <button
                type="button"
                disabled={pending}
                onClick={() => run(() => setVisibilityAction({ circleId, memberId: person.id, visibility: { hidden } }))}
                className={`${action} w-full border border-primary-700 bg-white text-primary-700 hover:bg-sky-100`}
              >
                Save what {first} sees
              </button>
              <p className="mt-2 text-hint text-ink-500" data-same-link>
                A change works on {first}&apos;s same link right away. No new link needed.
              </p>
            </div>
            <div>
              <label className="text-[15px] font-semibold text-ink-900" htmlFor={`role-${person.id}`}>
                Role
              </label>
              <div className="mt-1.5 flex flex-col gap-2 sm:flex-row">
                <select id={`role-${person.id}`} value={role} onChange={(event) => setRole(event.target.value as HelperRole)} className={`${field} mt-0`}>
                  {HELPER_ROLES.map((item) => (
                    <option key={item} value={item}>
                      {HELPER_ROLE_LABELS[item]}
                    </option>
                  ))}
                </select>
                <button type="button" disabled={pending} onClick={() => run(() => changeRoleAction({ circleId, memberId: person.id, role }))} className={`${action} border border-border-200 bg-white text-primary-700 hover:bg-sky-100`}>
                  Save role
                </button>
              </div>
            </div>
            {person.expiresAt ? (
              <p className="text-[13px] text-ink-500">
                The link works until {dateTime(person.expiresAt)}. A link stops after {LINK_IDLE_DAYS} days without being opened, and always {LINK_MAX_DAYS} days after it was made. Then
                tap New link and send it.
              </p>
            ) : null}
          </div>
        </details>
      ) : null}
    </div>
  );
}
