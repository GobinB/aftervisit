import type { Actor, CaregiverRole } from "@/lib/auth";
import type { HelperRole, VisibilityArea } from "@/lib/schema/circles";

/**
 * Default deny. Every role has one cell per action. Add a role or an action in
 * both lists or `tests/unit/permissions.test.ts` fails.
 * Cell meanings:
 * - allow: the role can do it
 * - deny: the role cannot
 * - not-owner: can, except when the subject is the circle owner
 * - own: a helper can, only when subject.assigneeId is their member id
 * - sections: a helper can read a handoff section only when it was chosen for them
 *
 * Visit notes: "visits:read" is what to watch for and good to know; "visits:read:summary" adds the
 * short summary, the reason and the questions for the next visit.
 *
 * Emergency page: "emergency:read" opens it. What is on it follows the actions it shows: emergency
 * contacts and allergies need "summary:read", people's numbers "members:read" (the caregiver's own
 * number "members:read:caregivers"). "phone:edit:own" is setting your own phone number.
 *
 * "account:save:own" is a person saving their own link to their Google account, so their circles
 * are in one place and the link opens only for them. The caregiver's "Undo" is "members:manage".
 *
 * "welcome:done:own" is a person in the circle tapping Got it on the welcome they see the first time
 * they open it. The caregiver gets no welcome.
 *
 * "notifications:own" is turning notifications on or off for yourself, on your own devices. What each
 * notification may be about still follows the read actions above (lib/notify/kinds.ts).
 *
 * "calendar:share" is the circle's calendar link: turning it on, making a new one, putting medicines
 * in or leaving them out, and turning it off. "documents:manage" is the saved photos and PDFs of visit
 * summaries: listing, opening, keeping and deleting them. Both are the caregiver's alone, on purpose
 * apart from "calendar:edit" and "documents:read", which people in the circle can have.
 */
export const ACTIONS = [
  "members:manage",
  "members:remove",
  "members:read",
  "members:read:caregivers",
  "updates:read",
  "updates:read:family",
  "updates:post",
  "medications:read",
  "medications:edit",
  "medications:print",
  "tasks:read",
  "tasks:read:own",
  "tasks:claim",
  "tasks:update",
  "tasks:update:own",
  "tasks:manage",
  "calendar:read",
  "calendar:edit",
  "documents:read",
  "documents:read:legal",
  "documents:read:care",
  "handoff:create",
  "handoff:confirm",
  "handoff:read",
  "summary:read",
  "summary:print",
  "summary:edit",
  "export:download",
  "circle:delete",
  "circle:rotate_key",
  "visits:read",
  "visits:read:summary",
  "visits:edit",
  "emergency:read",
  "phone:edit:own",
  "account:save:own",
  "welcome:done:own",
  "notifications:own",
  "calendar:share",
  "documents:manage",
] as const;

export type Action = (typeof ACTIONS)[number];
export type Cell = "allow" | "deny" | "not-owner" | "own" | "sections";
export type Role = CaregiverRole | HelperRole;

export const ROLES = ["owner", "family", "care_manager", "home_aide", "day_program"] as const satisfies readonly Role[];

export type Subject = {
  circleId?: string;
  /** Set when the action targets a person, for "not-owner" cells. */
  targetRole?: Role;
  /** Task assignee. Required for "own" cells. */
  assigneeId?: string;
  /** Handoff section id. Required for "sections" cells. */
  section?: string;
};

function row(cells: readonly Cell[]): Record<Action, Cell> {
  if (cells.length !== ACTIONS.length) {
    throw new Error(`permissions grid has ${cells.length} cells, expected ${ACTIONS.length}`);
  }
  return Object.fromEntries(ACTIONS.map((action, index) => [action, cells[index]])) as Record<Action, Cell>;
}

// Column order is ACTIONS. Do not sort.
const OWNER: Cell[] = [
  "allow", "allow", "allow", "allow",
  "allow", "allow", "allow",
  "allow", "allow", "deny",
  "allow", "allow", "allow", "allow", "allow", "allow",
  "allow", "allow",
  "allow", "allow", "allow",
  "allow", "allow", "allow",
  "allow", "allow", "allow",
  "allow",
  "allow",
  "allow",
  "allow", "allow", "allow",
  "allow", "allow",
  "deny",
  "deny",
  "allow",
  "allow", "allow",
];

const FAMILY: Cell[] = [
  "deny", "deny", "allow", "allow",
  "allow", "allow", "allow",
  "allow", "deny", "deny",
  "allow", "allow", "allow", "deny", "own", "deny",
  "allow", "allow",
  "allow", "allow", "allow",
  "deny", "deny", "sections",
  "allow", "allow", "deny",
  "deny",
  "deny",
  "deny",
  "allow", "allow", "deny",
  "allow", "allow",
  "allow",
  "allow",
  "allow",
  "deny", "deny",
];

const CARE_MANAGER: Cell[] = [
  "deny", "deny", "allow", "allow",
  "allow", "deny", "deny",
  "allow", "deny", "deny",
  "allow", "allow", "deny", "deny", "own", "deny",
  "allow", "deny",
  "allow", "allow", "allow",
  "deny", "deny", "sections",
  "allow", "allow", "deny",
  "deny",
  "deny",
  "deny",
  "allow", "allow", "deny",
  "allow", "allow",
  "allow",
  "allow",
  "allow",
  "deny", "deny",
];

const AIDE: Cell[] = [
  "deny", "deny", "deny", "allow",
  "deny", "deny", "deny",
  "allow", "deny", "allow",
  "deny", "own", "deny", "deny", "own", "deny",
  "allow", "deny",
  "deny", "deny", "allow",
  "deny", "deny", "sections",
  "allow", "allow", "deny",
  "deny",
  "deny",
  "deny",
  "allow", "deny", "deny",
  "allow", "allow",
  "allow",
  "allow",
  "allow",
  "deny", "deny",
];

export const GRID: Record<Role, Record<Action, Cell>> = {
  owner: row(OWNER),
  family: row(FAMILY),
  care_manager: row(CARE_MANAGER),
  home_aide: row(AIDE),
  day_program: row(AIDE),
};

const AREA_OF: Partial<Record<Action, VisibilityArea>> = {
  "updates:read": "updates",
  "updates:read:family": "updates",
  "updates:post": "updates",
  "medications:read": "medications",
  "medications:edit": "medications",
  "medications:print": "medications",
  "tasks:read": "tasks",
  "tasks:read:own": "tasks",
  "tasks:claim": "tasks",
  "tasks:update": "tasks",
  "tasks:update:own": "tasks",
  "tasks:manage": "tasks",
  "calendar:read": "calendar",
  "calendar:edit": "calendar",
  "documents:read": "documents",
  "documents:read:legal": "documents",
  "documents:read:care": "documents",
  "handoff:create": "handoff",
  "handoff:confirm": "handoff",
  "handoff:read": "handoff",
  "summary:read": "summary",
  "summary:print": "summary",
  "summary:edit": "summary",
  "visits:read": "handoff",
  "visits:read:summary": "handoff",
  "visits:edit": "handoff",
};

function inCircle(actor: Actor, circleId: string): boolean {
  return actor.kind === "helper" ? actor.circleId === circleId : actor.circleIds.includes(circleId);
}

function narrowed(actor: Actor, action: Action): boolean {
  if (actor.kind !== "helper") return false;
  const area = AREA_OF[action];
  if (area && actor.visibility.hidden?.includes(area)) return true;
  if (actor.visibility.members === "off" && (action === "members:read" || action === "members:read:caregivers")) return true;
  if (actor.visibility.members === "caregivers" && action === "members:read") return true;
  return false;
}

/** Unknown actions and missing roles are denied. Visibility can only remove access. */
export function can(actor: Actor, action: Action, subject?: Subject): boolean {
  if (!actor.role) return false;
  const cell = GRID[actor.role]?.[action];
  if (!cell) return false;
  if (subject?.circleId && !inCircle(actor, subject.circleId)) return false;
  if (narrowed(actor, action)) return false;
  if (cell === "allow") return true;
  if (cell === "deny") return false;
  if (cell === "not-owner") return subject?.targetRole !== "owner";
  if (cell === "own") {
    return actor.kind === "helper" && !!subject?.assigneeId && subject.assigneeId === actor.memberId;
  }
  if (cell === "sections") {
    return (
      actor.kind === "helper" &&
      !!subject?.section &&
      (actor.visibility.handoffSections ?? []).some((section) => section === subject.section)
    );
  }
  return false;
}
