# All Hands Care

One shared care page for the person you look after, at [allhandscare.org](https://www.allhandscare.org). One caregiver runs each circle and signs in; everyone else who helps (family, a home aide, the day program) gets their own private link, with no account needed. Anyone in more than one circle can sign in with Google to keep them all in one place. It installs from the browser as a phone app.

The family feed brings daily life into Today. Caregivers and family members can post a note, mood, symptoms or an encrypted photo, and reply to one another. Authors can include case managers. Caregivers can download a text journal. The app is free for up to 10 circles you run, with up to 50 people including you in each. Circles you join do not count toward the 10.

The circle shares a calendar (appointments with time, place and who is going, once or repeating; family can add dates and say "I'll go" when someone is needed), a to-do list (give each to-do to someone, keep it, or ask for a volunteer; family can tap "I'll do it" from their link, and aides see only theirs) and the person's medication list (strength, how much, when, what it is for), and every add, change and stop is saved with its date; helpers whose role allows it see the same list. Medication name suggestions come from the National Library of Medicine's public RxNorm list, searched on our own server. The caregiver can add the circle's calendar to Google Calendar, Apple Calendar or Outlook through one private link: appointments, reminders with a due date and medicine times, each medicine repeating on the days and at the times the Calendar page shows. A switch leaves medicines out, and the page says how soon each calendar app shows a change.

After a visit, the caregiver can start from the circle: upload the summary, check it, then choose which medication changes (add, change, stop) and next steps go into the circle as medications and to-dos, each marked as coming from the visit.

The after-visit handoff also works on its own: a family caregiver uploads (or pastes) an after-visit summary, reviews what changed and assigns the next steps, then gives family members and professional caregivers their own revocable links with individual section visibility. Recipients acknowledge the handoff and update their steps; the caregiver follows progress from a private dashboard. No accounts, and nothing to download from an app store. Nothing is stored until the caregiver chooses to share.

Built for the Assembly Code Incubator (Cohort 02, caregiving). Open source under the [AGPL-3.0](LICENSE). All Hands Care organizes what the clinician wrote; it is not medical advice.

## How it works

1. **Upload**: a PDF, a photo of the printed pages, or pasted text. Or start with the fictional sample visit.
2. **Extract**: a built-in, deterministic parser (`lib/parse`) sorts the text into a visit snapshot, medication changes, next steps, watch-fors, questions, and *Good to know* (instructions that are neither a medicine nor a to-do, such as "avoid caffeine"). Nothing is invented.
3. **Review and confirm**: two confirms, the medicines and then everything else. Every item can be edited, deleted or assigned to a person. Unclear items are flagged *Please check this*, sit first, and must be fixed, accepted or deleted before their confirm is offered; a medicine with no name cannot be accepted. The original sits beside the draft, large (a phone swaps between the two), and "See it in the original" marks the line an item came from: in the text, and on a photographed page when the phone can find it there (`lib/find-line.ts`, read on the device).
4. **Share**: add recipients by name and role, choose each person's visible sections and task scope, and confirm permission to share. A 4-digit PIN is enabled by default; attaching the original document is optional. Each recipient gets a personal link, and the creator gets a private manage link.
5. **Coordinate**: recipients open a mobile-first, printable page, tap *I've read this*, and update permitted steps with a status and optional note. The creator's dashboard shows self-reported acknowledgments, task progress and activity, and can revoke individual links or delete the handoff.

Every handoff expires after 30 days and is deleted automatically.

## Privacy and access (current behavior)

The public demo (`/new`, `/h/...`, `/i/...` handoff links) is unchanged: no account is required to build or open a handoff.

Circles are the signed-in product. A caregiver signs in with Google. A helper opens a personal link (`/i/...`), which can be the same shape as an older handoff invite. The server tells them apart by the stored hash. Helper browsers can stay signed into more than one circle. A helper can also save their link to their Google account (`members.user_id`): then every circle they run or help in is on `/circles`, a switcher at the top moves between them, and their link opens only when they are signed in with that account. The caregiver sees who signed in on People and can undo it. See [docs/Permissions.md](docs/Permissions.md).

Each circle has an Emergency page, for the caregiver and from every person's link: the care summary's emergency contacts, then the people in the circle who have a phone number, then allergies, with large tap-to-call buttons, and it prints. A phone number is optional, on each person (`members.phone`) and on the caregiver (`circle_caregivers.phone`). The caregiver adds or changes anyone's number on People, and their own in Settings or on People; a person can set their own from the Emergency page on their link. A person's number is shown to the caregiver and to family and case managers; the caregiver's to everyone in the circle.

- Handoff demo: no account. Vercel Web Analytics only on marketing pages.
- To build a draft, pasted text and PDFs are sent to All Hands Care's server and processed in memory; photos are read in the browser and only the recognized text is sent. Nothing is saved at this stage.
- When a handoff is created, only the confirmed fields are stored (visit details, medication changes, next steps with assignees, watch-fors, questions, kept notes, each item's source sentence, recipient names and roles, the caregiver's first name). **The full source text is not stored.**
- The original document is stored only if the caregiver turns on *Attach the original summary*, in a private bucket, served through a link that re-checks the handoff on every open, and deleted with the handoff.
- **Access model:** each person gets their own revocable link (`/i/[invite]`, stored only as a hash) and sees only the sections the caregiver chose, filtered on the server. Anyone who has a person's link can open it if there is no PIN; new handoffs are PIN-protected by default. 3 wrong tries lock that one link for 10 minutes, each later lock doubles, and the third stays until the caregiver unlocks it from the manage page; one person's wrong tries never lock anyone else out. Each attempt is decided in one locked database step, so guesses sent at the same time cannot get past the limit. Acknowledgments and step updates are recorded against the personal link used, which shows which link was used, not who held the phone. Handoffs created before personal links used one shared link, where read receipts were a typed name.
- **Next steps** have a status (not started, in progress, completed) with notes and attribution. People can update only their own steps; the caregiver can update any from the manage page, which also shows the handoff at a glance and an activity log.
- **Feedback** from the demo and manage page is stored anonymously (no handoff link, no IP).
- Creating a handoff requires confirming the caregiver is the patient or is authorized to share.
- Every handoff expires after 30 days; the creator can delete it any time from the manage link.
- The privacy page reads the active extraction provider from the same code that selects it, so it always names any outside service in use.
- The terms of use (`/terms`) are linked from the footer, the sign-in page and the "terms" tick when a circle is started; the consent saved with a circle records the version of the wording it agreed to (`CONSENT_VERSION`).
- Security problems go to the address in [SECURITY.md](SECURITY.md), which also sets out what happens if information is exposed.
- All Hands Care has not completed a formal privacy, security or HIPAA compliance review.

## Stack

Next.js 15 (App Router) · TypeScript · React 19 · Tailwind CSS v4 · lucide-react · zod · Supabase Postgres + Storage · unpdf · Tesseract.js · Vercel (hosting, cron, analytics) · Vitest + Playwright.

```
app/                     routes, server actions, Google sign-in
components/ui/           Button, Badge, Switch, Toast, PinInput
services/                circles and members. Each call checks can() before store/
store/                   the only folder that imports @supabase (plus auth routes and proxy.ts, which use @supabase/ssr)
lib/                     actor, permissions, schema, parser
supabase/migrations/     0001 through 0027. Seed data is fictional, in supabase/seed.sql
tests/unit/              Vitest, including the permissions grid
supabase/tests/          pgTAP row-level security
e2e/                     Playwright tests (desktop Chrome, iPhone Safari, Android Chrome)
```

## Run it locally (about 10 minutes)

Requirements: Node 20+ and a free Supabase project.

```bash
git clone https://github.com/GobinB/aftervisit.git
cd aftervisit
npm install
cp .env.example .env.local
```

1. Apply every migration in order, including `supabase/migrations/0004_circles_members.sql`, `supabase/migrations/0005_create_circle.sql`, and `supabase/migrations/0006_circle_key_guard.sql`. With the Supabase CLI: `supabase link` (the project ref stays on your machine, not in git) then `supabase db push`. `supabase/seed.sql` loads a fictional family and is what a preview branch will run. Do not put real family data in it.
2. Fill in `.env.local`. The URL and keys are environment variables only. Vercel preview deployments never read the production settings: on a preview build the app reads only the `PREVIEW_` variables below (a separate test project), and runs without a database when they are unset (`lib/data-env.ts`). See [docs/decisions/0005-code-vs-data.md](docs/decisions/0005-code-vs-data.md).

| Variable | Notes |
| --- | --- |
| `SUPABASE_URL` | Project URL from the Supabase settings page |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Publishable key. Google sign-in and a caregiver's own session (row-level security) |
| `SUPABASE_SERVICE_ROLE_KEY` | Server only. Existing handoff routes, and helper sessions. Bypasses row-level security; helper access is checked in `lib/permissions.ts` |
| `HELPER_SESSION_SECRET` | HMAC key for helper-link cookies (`openssl rand -hex 32`) |
| `CIRCLE_KEY_SECRET` | Server only. Wraps each circle's key for saved photos and PDFs before it is stored (`openssl rand -base64 48`). Keep a copy somewhere safe: if it is lost or changed, saved photos cannot be opened by anyone. Required on the production deployment |
| `PREVIEW_SUPABASE_URL`, `PREVIEW_SUPABASE_ANON_KEY`, `PREVIEW_SUPABASE_SERVICE_ROLE_KEY`, `PREVIEW_HELPER_SESSION_SECRET`, `PREVIEW_CIRCLE_KEY_SECRET` | Optional, Vercel previews only: a separate test project. The five settings above are ignored on preview builds |
| `SUPABASE_AUTH_EXTERNAL_GOOGLE_CLIENT_ID` / `SUPABASE_AUTH_EXTERNAL_GOOGLE_SECRET` | Google client. Read by `supabase/config.toml` for local auth. Hosted Google settings are in the Supabase dashboard |
| `NEXT_PUBLIC_APP_URL` | Base for share links and the Google redirect (`{origin}/callback`). Leave unset locally to use the request origin |
| `HANDOFF_TTL_DAYS` | Default 30 |
| `MAX_UPLOAD_MB` / `NEXT_PUBLIC_MAX_UPLOAD_MB` | Default 10 |
| `CRON_SECRET` | Bearer token Vercel Cron sends to `/api/cron/purge` and `/api/cron/notify` (`openssl rand -hex 24`) |
| `VAPID_PUBLIC_KEY` / `VAPID_PRIVATE_KEY` | Notifications. Make the pair once with `npx web-push generate-vapid-keys`. Both empty: notifications are not offered. Replacing the pair means everyone turns them on again. `PREVIEW_` versions on preview builds |
| `VAPID_SUBJECT` | Optional. How the browsers' push services can reach whoever runs the site, `https://` or `mailto:` (defaults to the site address) |
| `IP_HASH_SALT` | Salt for IP, PIN, invite, and manage-key hashes (`openssl rand -hex 24`) |
| `NEXT_PUBLIC_FEEDBACK_URL` | Optional two-question feedback form shown on the manage page |
| `EXTRACTION_PROVIDER`, `OPENAI_API_KEY`, `ANTHROPIC_API_KEY`, `EXTRACTION_MODEL`, `EXTRACTION_DAILY_LIMIT` | Optional; leave unset for the built-in parser |

3. Start it:

```bash
npm run dev          # http://localhost:3000
npm test             # parser, permissions grid, and invitation unit tests
npm run test:e2e     # full browser suite (builds and starts the app on :3005)
npm run eval         # accuracy run, by hand: built-in parser vs OpenAI on fictional summaries (eval/README.md)
```

## How extraction works

The default `heuristic` provider needs no API key and is fully deterministic:

1. **Normalize**: collapse whitespace, fix OCR digit errors in doses (`5O0 mg` to `500 mg`), strip bullets, join lines that wrap mid-sentence.
2. **Visit header**: date, provider (`Name, MD` or `Provider:`), specialty, reason, clinic name, patient first name.
3. **Sections**: headings (short and ending in a colon, ALL CAPS, Epic's `START taking these medications`, and similar) open a section; inline headings like `Call the clinic if: ...` apply to one line.
4. **Classifiers**: medications (dose patterns, verbs for new/stopped/changed/continue, sig abbreviations expanded to plain words), tasks (imperatives and timing phrases, categorized as appointment/referral/lab/pharmacy/home), watch-fors, questions, and a 60-word visit summary from the Assessment or Plan.
5. **Every other line** is kept by the parser. The draft lists the ones that read like an instruction under *Good to know* (`lib/extract/good-to-know.ts`); the rest stay in the original, which is shown beside the draft.

`tests/unit/parse.test.ts` checks six layouts (Epic MyChart, Cerner, an OCR'd printout, an urgent-care sheet, pasted portal text and the sample) and asserts that every source line lands in exactly one place.

OpenAI can read the summary instead, with `EXTRACTION_PROVIDER=openai` and `OPENAI_API_KEY`. `EXTRACTION_MODEL` names the model (`gpt-6.1-terra` if unset), so switching models is a change of that setting. It reads only for a signed-in caregiver, up to `EXTRACTION_DAILY_LIMIT` summaries a day each (10 if unset, counted in the database by `check_daily_limit`); past that, or when not signed in, the built-in reader is used. Page photos (made small on the phone) and PDFs then go through the server to the Responses API as image or file input, with Structured Outputs checked by zod and `store: false`; nothing is kept or logged on the way. Every item keeps the page and the sentence it came from. A medicine name, dose or instruction the model cannot read is left blank and the item is marked *Please check this*, which the caregiver must clear before the medicines can be confirmed (`lib/review.ts`). If the model fails or takes too long, the phone reads the photos itself and the built-in parser builds the draft; the caregiver never sees the error. `EXTRACTION_PROVIDER=anthropic` with `ANTHROPIC_API_KEY` reads text only. The scan page and the privacy page describe whichever reader is configured.

## Deploying to Vercel

1. Import the GitHub repo in Vercel; the framework is detected automatically.
2. Apply every Supabase migration (above) to the production database before deploying, including `0004_circles_members.sql`, `0005_create_circle.sql`, and `0006_circle_key_guard.sql`. Personal links, task tracking and feedback require `0002_invites_tracking.sql`; PIN checks require `0003_pin_lockout.sql` and fail without it. Circles require `0004`. Creating a circle requires `0005`. File keys require `0006`. Keeping saved photos requires `0015`, `0017` and `0018`. Sharing the same link again requires `0019`, and `CIRCLE_KEY_SECRET` set before the deploy (the production build stops without it). Apply `0027_family_feed.sql` before releasing the family feed. It protects previously restricted links and checks capacity on creation and link reactivation. Keep the same `CIRCLE_KEY_SECRET` to preserve access to encrypted feed photos. Set `HELPER_SESSION_SECRET` and `NEXT_PUBLIC_SUPABASE_ANON_KEY` on the one shared project. Add `{origin}/callback` to the Google redirect allow-list.
3. Add the environment variables for Production and Preview.
4. `vercel.json` schedules `/api/cron/purge` daily at 03:00 UTC and `/api/cron/notify` every 5 minutes (notifications, decision 0017). Notifications require `0026` and the two `VAPID_` keys.
5. Enable Web Analytics. Turn on Deployment Protection for previews only.

## Measuring adoption

An administrator can run the [read-only adoption report](scripts/adoption.sql) in the private Supabase SQL editor. Each row groups active, undeleted circles by their creation week in UTC. It counts invitations, links used to visit a circle and circles with posts. The report uses existing records and returns only totals. It adds no tracking identifiers or third-party events.

Compare `circles_used_again` with `circles_at_least_one_day_old` to estimate continued use. An action, post or reply at least 24 hours after circle creation counts. A helper visit at least 24 hours after the invitation also counts, even if it was their first visit. This measure describes circle activity and cannot tell you how many individual people returned.

## Contributing

See [CONTRIBUTING.md](CONTRIBUTING.md). Please never attach real patient documents to issues.

## License

Copyright (C) 2026 Gobin Bastola. Licensed under the GNU Affero General Public License v3.0. If you run a modified version as a network service, you must offer its source code to its users.
