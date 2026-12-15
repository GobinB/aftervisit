import { Eye, HeartHandshake, ShieldCheck, Trash2, type LucideIcon } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { SOURCE_URL } from "@/components/AppBar";
import { PageShell } from "@/components/PageShell";
import { PRIVACY_EMAIL } from "@/lib/contact";
import { ASSEMBLY_CODE, MAKER } from "@/lib/site";
import { env } from "@/lib/env";
import { providerDisclosure } from "@/lib/extract/provider";
import { LINK_IDLE_DAYS, LINK_MAX_DAYS } from "@/lib/link-life";
import { pageSeo } from "@/lib/seo";

export const metadata: Metadata = pageSeo("/privacy", {
  title: "Privacy",
  description: "How All Hands Care handles what families share: who can see it, how photos stay locked, and how to delete a circle. Never sold, and no ads.",
});
export const dynamic = "force-dynamic";

const TTL_DAYS = Number(process.env.HANDOFF_TTL_DAYS || 30);
const EFFECTIVE = "November 13, 2026";
/** The policy changed when OpenAI started reading visit summaries. Shown only while it does. */
const READER_EFFECTIVE = "November 14, 2026";
/** The policy changed when a visit's notes started being kept with the circle and shown to people by role. */
const NOTES_EFFECTIVE = "November 15, 2026";
/** The policy changed when the calendar link started carrying medicine times. */
const MEDS_CALENDAR_EFFECTIVE = "November 15, 2026";
/** The policy changed when phone numbers could be added for the caregiver and the people they add. */
const PHONES_EFFECTIVE = "November 15, 2026";
/** The policy changed when each circle started keeping the time zone where the person lives. */
const TIME_ZONE_EFFECTIVE = "November 16, 2026";
/** People in a circle may sign in with Google. */
const ACCOUNTS_EFFECTIVE = "November 20, 2026";
/** A cookie remembers the welcome was read, and what home aides and day programs see is said in full. */
const WELCOME_EFFECTIVE = "November 24, 2026";
/** Notifications on phones and computers, delivered by Apple, Google, Mozilla and Microsoft. */
const NOTIFICATIONS_EFFECTIVE = "December 1, 2026";

const PROMISES: { icon: LucideIcon; title: string; body: string }[] = [
  { icon: Eye, title: "You decide who sees what", body: "Each person gets their own link to only the parts you choose. Turn off any link at any time." },
  { icon: HeartHandshake, title: "Never sold, no ads", body: "We don't sell information, show ads, or use tracking cookies." },
  { icon: ShieldCheck, title: "Your photos stay locked", body: "Saved visit-summary photos are locked on your phone before they are sent, and we do not open them. They are kept only if you choose." },
  { icon: Trash2, title: "Delete it any time", body: "Deleting a circle closes it for everyone at once, and erases it for good after 30 days." },
];

const SECTIONS = [
  { id: "who", title: "Who we are" },
  { id: "collect", title: "Information we collect" },
  { id: "read", title: "How your saved photos are protected" },
  { id: "use", title: "How we use it" },
  { id: "see", title: "Who can see it" },
  { id: "share", title: "When we share information" },
  { id: "services", title: "Services we use" },
  { id: "where", title: "Where information is kept" },
  { id: "keep", title: "How long we keep it" },
  { id: "cookies", title: "Cookies" },
  { id: "choices", title: "Your choices" },
  { id: "rights", title: "Your rights" },
  { id: "others", title: "Information about other people" },
  { id: "security", title: "Security" },
  { id: "breach", title: "If something goes wrong" },
  { id: "children", title: "Children" },
  { id: "changes", title: "Changes" },
  { id: "contact", title: "Contact us" },
];

export default function PrivacyPage() {
  const provider = providerDisclosure();
  // OpenAI reads the photos, PDF or text of a visit summary itself; otherwise photos are read on the phone.
  const reads = provider.readsPages;
  const effective = "December 14, 2026";
  return (
    <PageShell>
      <main id="main" className="flex-1 overflow-x-clip">
        <section className="bg-primary-900 text-white">
          <div className="mx-auto max-w-[1000px] px-4 py-12 sm:px-6 sm:py-16">
            <p className="text-[12px] font-semibold tracking-[0.14em] text-[#F6B7AA] uppercase">Privacy</p>
            <h1 className="font-display mt-3 text-[2.2rem] leading-tight sm:text-[2.8rem]">You control the information. We protect it.</h1>
            <p className="mt-3 max-w-2xl text-white/80">How All Hands Care handles what families share, in plain language.</p>
          </div>
        </section>

        <section aria-label="Our promises" className="bg-paper-100">
          <div className="mx-auto max-w-[1000px] px-4 py-10 sm:px-6">
            <ul className="grid gap-4 sm:grid-cols-2">
              {PROMISES.map(({ icon: Icon, title, body }) => (
                <li key={title} className="rounded-xl bg-white p-5">
                  <Icon className="size-6 text-primary-700" aria-hidden="true" />
                  <h2 className="mt-3 font-semibold text-ink-900">{title}</h2>
                  <p className="mt-1 text-ink-500">{body}</p>
                </li>
              ))}
            </ul>
            <div className="mt-4 rounded-xl border border-[#F6CFC6] bg-[#FCEDEA] p-5">
              <h2 className="font-semibold text-ink-900">About HIPAA</h2>
              <p className="mt-1 text-ink-900">
                HIPAA covers doctors, hospitals, health plans and the companies that work for them. All Hands Care is a free tool that families
                use on their own, so HIPAA generally does not apply to what you keep here. We still treat it as sensitive health information:
                it is encrypted on its way to and from the site, every circle is walled off from every other, and saved photos are locked on
                your device before they are stored, and we do not open them. Some states have their own health-data laws; see our{" "}
                <Link className="underline" href="/privacy/health-data">
                  health data notice
                </Link>
                . All Hands Care has not yet completed a formal privacy and security review.
              </p>
            </div>
          </div>
        </section>

        <section aria-labelledby="policy-title" className="bg-white">
          <div className="mx-auto grid max-w-[1000px] gap-10 px-4 py-12 sm:px-6 lg:grid-cols-[200px_minmax(0,1fr)]">
            <nav aria-label="On this page" className="hidden lg:block">
              <p className="text-[12px] font-semibold tracking-[0.12em] text-ink-500 uppercase">On this page</p>
              <ul className="sticky top-24 mt-3 space-y-2 text-[14px]">
                {SECTIONS.map((section) => (
                  <li key={section.id}>
                    <a href={`#${section.id}`} className="text-ink-500 hover:text-primary-900">
                      {section.title}
                    </a>
                  </li>
                ))}
              </ul>
            </nav>
            <div className="min-w-0 [&_h3]:font-display [&_h3]:text-[1.4rem] [&_h3]:text-primary-900 [&_li]:mt-1.5 [&_p]:mt-2 [&_section]:scroll-mt-24 [&_ul]:mt-2 [&_ul]:list-disc [&_ul]:pl-5">
              <h2 id="policy-title" className="font-display text-[1.9rem] leading-tight text-primary-900">
                Privacy policy
              </h2>
              <p className="text-[14px] text-ink-500">Effective {effective}</p>

              <div className="mt-8 space-y-9">
                <section id="who">
                  <h3>Who we are</h3>
                  <p>
                    All Hands Care is a free, open-source care page for families, made by {MAKER.name} in {MAKER.place} with support from the {ASSEMBLY_CODE.program}. &ldquo;We&rdquo; means the people who run it. Write
                    to us any time at{" "}
                    <a className="text-primary-700 underline" href={`mailto:${PRIVACY_EMAIL}`}>
                      {PRIVACY_EMAIL}
                    </a>
                    .
                  </p>
                </section>

                <section id="collect">
                  <h3>Information we collect</h3>
                  <ul>
                    <li>
                      <strong>Your account.</strong> Caregivers sign in with Google. Google shares your name, email address and profile photo
                      with our sign-in service. We never see your Google password. If you add your phone number, we keep it so people in your
                      circle can call you.
                    </li>
                    <li>
                      <strong>If you are in someone&apos;s circle and sign in.</strong> Signing in is optional; your link works without it. If
                      you save your link to your Google account, we keep your Google name and email, the same way as for caregivers, so you
                      can open all your circles in one place. The caregiver who runs each circle sees that email on their People page.
                    </li>
                    <li>
                      <strong>What you enter for the person you look after:</strong> the care summary (allergies, doctors, pharmacy, emergency
                      contacts), the calendar, reminders and medication list, with each medication change and when it was made, and the notes
                      of each visit you add (a short summary, what to watch for, good to know, and questions for the next visit). Also the
                      time zone where the person lives (such as Eastern Time), taken from your phone or computer, so dates and medicine times
                      are right in the calendar link.
                    </li>
                    <li>
                      <strong>Family feed.</strong> We store what you post, including notes, mood, symptoms, a photo if you add one,
                      replies, who posted and when. A photo is resized and encrypted on your device. Our server holds its key in
                      protected form and provides it to readers who have access to that post.
                    </li>
                    <li>
                      <strong>If you turn on notifications.</strong> For each phone or computer you turn them on for: the address its
                      browser gives for delivering them, two keys that lock each one so only that device can read it, and that device&apos;s
                      time zone, for quiet hours. Also which notifications you chose, your quiet hours, and a record of what was sent and
                      when, so nothing is sent twice.
                    </li>
                    <li>
                      <strong>The people you add:</strong> their name, role, which parts they can see, an optional phone number (added by you, or
                      by them from their link), an optional email for your own mail app,
                      and when they last opened their link. On our server, links and PINs are stored only as one-way hashes. Your own browser
                      remembers each person&apos;s link (never the PIN) so you can share it again; signing out removes them.
                    </li>
                    <li>
                      <strong>What people do on their link:</strong> who took or finished a reminder and who said they would go to an event.
                    </li>
                    <li>
                      {reads ? (
                        <>
                          <strong>Visit summaries.</strong> To build a draft, the photos, PDF or pasted text of a visit summary are sent
                          through our server to {provider.label}, which reads them. We do not store them or the text on the way, and we keep
                          only what you confirm: medicine changes, reminders, appointments and the visit&apos;s notes. This is for caregivers who are signed in, for up to {env.extractionDailyLimit} summaries a
                          day each. Beyond that, when you are not signed in, or if {provider.label} cannot read them, the photos are read in
                          your browser instead and only the text is sent to our server.
                        </>
                      ) : (
                        <>
                          <strong>Visit summaries.</strong> Photos are read in your browser; only the text is sent to our server. Pasted text
                          and PDFs are read on our server. Either way the text is used to build a draft and is not saved: we keep only what
                          you confirm: medicine changes, reminders, appointments and the visit&apos;s notes.
                        </>
                      )}{" "}
                      The photos (or PDF) are kept only if you leave &ldquo;Keep the photos&rdquo; on. They are encrypted on your device before
                      they are sent, and we keep the key so you can open them on any device after you sign in.
                    </li>
                    <li>
                      <strong>Feedback</strong> you send, stored without your name, IP address or any link to your circle.
                    </li>
                    <li>
                      <strong>Technical data.</strong> Page visits are counted without cookies. To prevent abuse, a salted one-way hash of
                      your IP address is kept for one day.
                    </li>
                  </ul>
                </section>

                <section id="read">
                  <h3>How your saved photos are protected</h3>
                  <p>Family feed photos have their own keys and follow the audience of the post. The protections below describe saved visit summaries.</p>
                  <ul>
                    <li>
                      <strong>Locked on your phone first.</strong> When you keep the photos or PDF of a visit summary, your phone or computer
                      locks (encrypts) them before they are sent. Our file storage and our database only ever hold the locked version.
                    </li>
                    <li>
                      <strong>The key is kept apart.</strong> The key that unlocks them is itself locked with a secret that is kept in a
                      different system from the files and the database. Someone who got hold of the files, or of the database, would still
                      have nothing they could open.
                    </li>
                    <li>
                      <strong>We do not open them.</strong> Nobody at All Hands Care looks at your saved photos. The only exceptions are if you
                      ask us to, for example to help with a problem, or if a valid legal order requires it. In that case we tell you first,
                      unless the law forbids it.
                    </li>
                    <li>
                      <strong>Why we keep the key.</strong> So you are never locked out: your saved photos open on any phone or computer once you
                      sign in, with nothing to remember. Keeping the key does mean we are able to open them, which is why we make the promise
                      above in writing, and why our code is open for anyone to check.
                    </li>
                    <li>
                      <strong>Only you see saved visit photos.</strong> Sign in as the caregiver to open them. The
                      people you add cannot see them from their links.
                    </li>
                    <li>
                      <strong>The rest of a circle</strong> (the care summary, medications, reminders, calendar, visit notes, and the names, roles and phone
                      numbers of the people you add) is read by our server to show each person their part. We do not look through it either, except to fix a
                      problem you ask us about or when the law requires it.
                    </li>
                    {reads ? (
                      <li>
                        <strong>Reading a new scan is a different step.</strong> When you scan a visit summary, the photos (or PDF) go
                        through our server to {provider.label} once, to be read, before anything is saved. No person looks at them, and our
                        server does not store them or the text. The promise above is about the photos you choose to keep.
                      </li>
                    ) : (
                      <li>
                        <strong>Passing through.</strong> The text of a visit summary reaches our server while the draft is built. It is not
                        saved.
                      </li>
                    )}
                  </ul>
                </section>

                <section id="use">
                  <h3>How we use it</h3>
                  <p>Only to run All Hands Care for you and the people you choose. We do not sell it, rent it, or use it for advertising.</p>
                </section>

                <section id="see">
                  <h3>Who can see it</h3>
                  <ul>
                    <li>
                      You, the caregiver who signed in. Saved photos of visit summaries are shown only to you, after you sign in. The people
                      you add cannot see them from their links.
                    </li>
                    <li>
                      The people you add, through their own link, and only the parts their role and your choices allow. Home aides and day
                      programs see the reminders given to them, not everyone&apos;s; the calendar, medicines and the care summary unless
                      you hide them; and not updates or the list of people. From a visit&apos;s notes, family and case managers see all of it; home
                      aides and day programs see what to watch for and good to know, not the summary or the questions. You can hide visit
                      notes from any one person.
                    </li>
                    <li>
                      The caregiver and family with feed access can post, reply and read past entries. The author can include case
                      managers as readers. Photos and replies follow the post’s audience, including people added later. Authors can
                      delete their own entries. The caregiver can remove any entry and download a text copy without photos.
                      Deleting an entry cannot erase copies already downloaded.
                    </li>
                    <li>
                      Anyone who has a person&apos;s link can open it, because a link can be forwarded. Add a PIN for a second step. Every link
                      stops working {LINK_IDLE_DAYS} days after it was last opened, and always {LINK_MAX_DAYS} days after it was made. If a link is
                      shared by mistake, make a new link or remove the person: every phone that opened the old link is signed out. A person
                      can also save their link to their Google account; after that it opens only when they are signed in with that account,
                      until you undo it on People.
                    </li>
                    <li>The people you add see your name as it appears on your Google account.</li>
                    <li>
                      Phone numbers are never required. If you add yours, the people you add see it on People and on the Emergency page. A
                      person&apos;s number is seen by you and by family and case managers in the circle; home aides and day programs see
                      only yours. Each person can add, change or remove their own number from their link.
                    </li>
                    <li>
                      If you turn on the calendar link, anyone who has that link can see the circle&apos;s appointments, reminders and, unless
                      you leave them out, medicine names, strengths and times. Make a new link, leave medicines out, or turn it off any time from
                      Calendar, Add to my calendar.
                    </li>
                    <li>Pages opened from a link ask search engines not to index them.</li>
                  </ul>
                </section>

                <section id="share">
                  <h3>When we share information</h3>
                  <p>We share information outside All Hands Care only in these cases:</p>
                  <ul>
                    <li>
                      <strong>With the services listed below,</strong> so they can host the site, store the information and sign you in.
                    </li>
                    <li>
                      <strong>When the law requires it,</strong> such as a court order or another valid legal demand. We give only what the
                      demand covers and, where the law allows, we tell the caregiver first. This includes saved photos and PDFs: we would open them
                      only if a valid order covers them.
                    </li>
                    <li>
                      <strong>To protect someone&apos;s safety,</strong> if we believe in good faith that it is needed to prevent serious
                      harm.
                    </li>
                    <li>
                      <strong>If someone else takes over running All Hands Care.</strong> This policy would still apply to your information,
                      and we would tell caregivers before that happens.
                    </li>
                  </ul>
                </section>

                <section id="services">
                  <h3>Services we use</h3>
                  <ul>
                    <li>
                      <strong>Vercel</strong> hosts the site (
                      <a className="text-primary-700 underline" href="https://vercel.com/legal/privacy-policy" target="_blank" rel="noreferrer">
                        privacy policy
                      </a>
                      ).
                    </li>
                    <li>
                      <strong>Supabase</strong> stores the information and saved photos, encrypted at rest, and runs sign-in (
                      <a className="text-primary-700 underline" href="https://supabase.com/privacy" target="_blank" rel="noreferrer">
                        privacy policy
                      </a>
                      ).
                    </li>
                    <li>
                      <strong>Google</strong> provides sign-in for caregivers, and for anyone in a circle who chooses to sign in (
                      <a className="text-primary-700 underline" href="https://policies.google.com/privacy" target="_blank" rel="noreferrer">
                        privacy policy
                      </a>
                      ).
                    </li>
                    <li>
                      Visit summary drafts are built by <strong>{provider.label}</strong>.
                      {provider.thirdParty ? (
                        <>
                          {" "}
                          {reads ? "The photos, PDF or text of your summary are sent to it to be read." : "The text of your summary is sent to that service."}{" "}
                          {provider.name === "openai"
                            ? "Under its terms, OpenAI does not use them to train its models, and may keep them for up to 30 days to check for abuse. "
                            : ""}
                          See its{" "}
                          <a className="text-primary-700 underline" href={provider.termsUrl} target="_blank" rel="noreferrer">
                            terms
                          </a>
                          .
                        </>
                      ) : null}
                    </li>
                    <li>
                      Medication name suggestions come from the U.S. National Library of Medicine&apos;s public list. Our server downloads the
                      whole list and searches it itself, so what you type is not sent to the Library.
                    </li>
                    <li>
                      To read photos in your browser{reads ? ` (when ${provider.label} cannot, and to mark a line on a photo while you check the draft)` : ", and to mark a line on a photo while you check the draft"}, it downloads the reading engine from jsDelivr and Project Naptha. They see that a browser
                      asked for the engine (its IP address), never your photos or their text.
                    </li>
                    <li>
                      If you add the calendar link to Google Calendar, Apple Calendar or Outlook, that company receives the appointments and
                      reminders (titles, times, places and notes) and keeps its own copy under its own privacy terms. With medicines on (they
                      are on unless you turn them off), it also receives each medicine&apos;s name, strength and the times it is taken, and
                      keeps its own copy of those too. Leave medicines out on the same page and they drop out of that calendar at its next
                      update.
                    </li>
                    <li>
                      If you turn on notifications, each one travels through the delivery service of your phone or browser:{" "}
                      <strong>Apple</strong> for iPhone, iPad and Safari, <strong>Google</strong> for Chrome and Android,{" "}
                      <strong>Mozilla</strong> for Firefox, <strong>Microsoft</strong> for Edge on Windows. It is locked so the delivery
                      service cannot read it; the service sees only that a notification went to that device, and when. A notification holds
                      one short line, such as &ldquo;Time for Rosa&apos;s 8 AM medicines&rdquo;: the person&apos;s name, a time, and how many
                      reminders or appointments. A Family feed alert only says there’s a new update. It leaves out names, text and photos.
                      A notification never names a medicine, a dose, or what a reminder or appointment is for. It shows on
                      your lock screen, where anyone holding your phone can read it.
                    </li>
                    <li>Vercel Web Analytics counts page visits without cookies. We also count circles started, invitations opened
                      and circles used again from records we already keep. The report contains totals only. We do not send those records to Vercel Analytics.</li>
                    <li>These companies handle information only to provide their service to us. We do not sell or share it with anyone else.</li>
                    <li>All Hands Care links to a few other sites. What happens there follows their privacy terms, not this policy.</li>
                  </ul>
                </section>

                <section id="where">
                  <h3>Where information is kept</h3>
                  <p>
                    All Hands Care is run from the United States, and the information is stored there. If you use it from another country,
                    your information is sent to and kept in the United States, where privacy laws may differ from those where you live.
                  </p>
                </section>

                <section id="keep">
                  <h3>How long we keep it</h3>
                  <ul>
                    <li>
                      A care circle is kept until you delete it. Nobody can open it after that, and 30 days later it is erased for good, with
                      everything in it, saved photos included.
                    </li>
                    <li>Family updates, replies and attached photos stay until removed or the circle is erased.</li>
                    <li>Saved photos of a visit summary are kept until you delete them, or the circle.</li>
                    <li>Our database provider keeps backup copies for up to 7 days, so erased information leaves the backups within a week.</li>
                    <li>A shared visit summary (handoff) is deleted {TTL_DAYS} days after it is made, with any attached original.</li>
                    <li>
                      A device stops getting notifications, and its details are deleted, when you turn them off, when a person&apos;s link
                      is turned off or replaced, when the circle is deleted, when its delivery service says the device is gone, or after 180
                      days without opening the circle there. The record of what was sent is deleted after 60 days.
                    </li>
                    <li>
                      A helper&apos;s browser stays signed in to a circle while their link works: up to {LINK_IDLE_DAYS} days after they last open it,
                      and never more than {LINK_MAX_DAYS} days after the link was made.
                    </li>
                  </ul>
                </section>

                <section id="cookies">
                  <h3>Cookies</h3>
                  <p>
                    Cookies are used only to run the site: to keep you signed in, to keep a helper&apos;s link open on their phone, to remember
                    that a person tapped Got it on the welcome (it holds only which link, so the welcome is not shown again on that
                    device), to remember which circle you opened last, and for a few minutes while Google sign-in finishes. None are used for ads or tracking,
                    and page visits are counted without cookies. Your browser also remembers, on that device only, whether you turned
                    notifications on there or tapped Not now. To mark new updates, the browser remembers up to 500 short codes for posts
                    and replies you have seen. These codes stay on the device and contain no names or message text.
                  </p>
                </section>

                <section id="choices">
                  <h3>Your choices</h3>
                  <ul>
                    <li>Change what each person sees, or turn off their link, from People.</li>
                    <li>Delete a circle from its Settings. Nobody can open it again, every link stops working, and it is erased after 30 days.</li>
                    <li>Delete saved photos of a visit summary from Care summary, Saved visit summaries.</li>
                    <li>Turn the calendar link on or off, or replace it, from Calendar, Add to my calendar.</li>
                    <li>
                      Turn notifications on or off, choose which ones, and set quiet hours: the caregiver on Settings, people in the circle on
                      Account. &ldquo;Turn off all notifications&rdquo; stops them on every device at once.
                    </li>
                    <li>Only share information you are allowed to share: you confirm this when you start a circle.</li>
                  </ul>
                </section>

                <section id="rights">
                  <h3>Your rights</h3>
                  <p>Wherever you live, you can ask us to:</p>
                  <ul>
                    <li>show you the information we hold about you, or the person you care for, and who it has been shared with;</li>
                    <li>give you a copy of it;</li>
                    <li>correct it;</li>
                    <li>delete it.</li>
                  </ul>
                  <p>
                    Most of this you can do yourself in the app. For anything else, email{" "}
                    <a className="text-primary-700 underline" href={`mailto:${PRIVACY_EMAIL}`}>
                      {PRIVACY_EMAIL}
                    </a>
                    . We will check that the request comes from you, and answer within 45 days. If we say no, you can ask us to look again by
                    replying to that email; we answer that within 45 days too. If you live in Washington and we still say no, you can
                    complain to the Washington State Attorney General. More for Washington, Nevada and Connecticut is in our{" "}
                    <Link className="text-primary-700 underline" href="/privacy/health-data">
                      health data notice
                    </Link>
                    .
                  </p>
                </section>

                <section id="others">
                  <h3>Information about other people</h3>
                  <p>
                    A circle holds information about the person you care for and the people you add. Only enter it if you are allowed to:
                    you are that person, or they (or their legal representative) agreed. Someone you added who wants to be removed can ask
                    you, or email us and we will help.
                  </p>
                </section>

                <section id="security">
                  <h3>Security</h3>
                  <p>
                    Information is encrypted between your device and the site, and stored encrypted by our database provider. For
                    caregivers, the database itself walls each circle off from every other. People with a link reach a circle only through our
                    server, which checks on every request what their role and your choices let them see. Saved photos and PDFs of visit
                    summaries are also locked on your device before they are stored, and the key is kept apart from them, as described under{" "}
                    <a className="text-primary-700 underline" href="#read">
                      How your saved photos are protected
                    </a>
                    ; the rest of a circle is not locked that way. No system is perfectly secure, and All Hands Care has not yet completed a
                    formal review. The code is open source, so anyone can{" "}
                    <a className="text-primary-700 underline" href={SOURCE_URL} target="_blank" rel="noreferrer">
                      read how it works
                    </a>
                    .
                  </p>
                </section>

                <section id="breach">
                  <h3>If something goes wrong</h3>
                  <p>
                    If we learn that someone who should not have seen information in All Hands Care did see it, we will tell the caregivers
                    affected, by email to their Google address, as soon as we can: what happened, what information, and what we are doing
                    about it. We will also tell anyone the law requires us to.
                  </p>
                </section>

                <section id="children">
                  <h3>Children</h3>
                  <p>
                    Caregivers and the people they add must be 18 or older. A circle can be about a child in your care, entered by an adult
                    who is allowed to.
                  </p>
                </section>

                <section id="changes">
                  <h3>Changes</h3>
                  <p>
                    If this policy changes, we will update the date above and say what changed. Before a big change, we will show a notice in
                    the app. All Hands Care organizes what you and the clinician wrote; it does not give medical advice.
                  </p>
                  <p>
                    <strong>Latest change, {effective}.</strong> The family feed lets the caregiver and family share daily updates,
                    mood, symptoms, photos and replies. Authors choose whether to include case managers.
                  </p>
                  <p>
                    <strong>Before that, {NOTIFICATIONS_EFFECTIVE}:</strong> anyone in a circle can turn on notifications on their
                    phone or computer. They travel through Apple&apos;s, Google&apos;s, Mozilla&apos;s or Microsoft&apos;s delivery
                    service, locked so that service cannot read them, and show on the lock screen. They say only the person&apos;s name, a
                    time and how many things are due, never a medicine&apos;s name or what an appointment is for. We keep each device&apos;s
                    delivery address, keys and time zone, your choices, and a record of what was sent. Before, All Hands Care sent no
                    notifications.
                  </p>
                  <p>
                    <strong>Before that, {WELCOME_EFFECTIVE}:</strong> the first time a person opens a circle, a welcome says who
                    added them and what they can see. A cookie remembers that they tapped Got it, so it is not shown again on that phone
                    or computer; it holds only which link it was. We also now say in full what home aides and day programs see: the
                    reminders given to them, not everyone&apos;s, and the calendar, medicines and care summary unless you hide them. What
                    they see has not changed.
                  </p>
                  <p>
                    <strong>Before that, {ACCOUNTS_EFFECTIVE}:</strong> the people a caregiver adds can now sign in with Google if they
                    choose, to keep all their circles in one place. It is never required, and links work as before without it. When a
                    person signs in, we keep their Google name and email, and the caregiver who runs that circle sees the email on People.
                    Their link then opens only when they are signed in with that account; the caregiver can undo that. Before, only
                    caregivers signed in, and we kept no account details for anyone else.
                  </p>
                  <p>
                    <strong>Before that, {TIME_ZONE_EFFECTIVE}:</strong> we now keep the time zone where the person you look after
                    lives (such as Eastern Time), taken from your phone or computer, so dates are right and the calendar link shows each
                    medicine and appointment at the right time. Only the zone is kept, never an address.
                  </p>
                  <p>
                    <strong>Before that, {PHONES_EFFECTIVE}:</strong> you can add a phone number for yourself and for the people you
                    add, and each person can add their own from their link, so a new Emergency page can offer tap to call. A number is
                    never required. Yours is seen by the people you add; a person&apos;s is seen by you and by family and case managers in
                    the circle. Before, no phone numbers were kept, other than the ones you write in the care summary.
                  </p>
                  <p>
                    <strong>Before that, {MEDS_CALENDAR_EFFECTIVE}:</strong> the calendar link now carries medicine times as well as
                    appointments and reminders, unless you leave them out. With medicines on, the calendar company you add the link to
                    (Google, Apple or Microsoft) receives each medicine&apos;s name, strength and times and keeps its own copy. Before,
                    medicines were left out of the calendar link.
                  </p>
                  <p>
                    <strong>Before that, {NOTES_EFFECTIVE}:</strong> the notes of a visit you add are now kept with the circle: a short
                    summary, what to watch for, good to know, and questions for the next visit. They show on Today, and the people you add
                    see them by role (family and case managers all of it; home aides and day programs what to watch for and good to know).
                    Before, only medicine changes, reminders and appointments were kept from a visit.
                  </p>
                  {reads ? (
                    <p>
                      <strong>Before that, {READER_EFFECTIVE}:</strong> visit summaries are now read by {provider.label}. The photos, PDF
                      or pasted text go through our server to {provider.label} to be read, and are not stored by us on the way. Before, photos
                      were read in your browser and only the text was sent.
                    </p>
                  ) : null}
                  <p>
                    <strong>Before that, {EFFECTIVE}:</strong> saved photos and PDFs of visit summaries no longer need 12 recovery words.
                    They are still locked on your device before they are sent. All Hands Care now keeps the key, so they open on any device
                    after you sign in and nobody is locked out. Before, only the 12 words could open them; now we are able to, and we have
                    written down that we do not, under{" "}
                    <a className="text-primary-700 underline" href="#read">
                      How your saved photos are protected
                    </a>
                    .
                  </p>
                </section>

                <section id="contact">
                  <h3>Contact us</h3>
                  <p>
                    Questions, requests or worries about privacy:{" "}
                    <a className="text-primary-700 underline" href={`mailto:${PRIVACY_EMAIL}`}>
                      {PRIVACY_EMAIL}
                    </a>
                    .
                  </p>
                </section>
              </div>
            </div>
          </div>
        </section>
      </main>
    </PageShell>
  );
}
