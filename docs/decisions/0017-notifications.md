# 0017. Notifications from the Home Screen app, sent straight to the browsers' push services

## Decision

Anyone in a circle can turn on notifications on their phone or computer. They are Web Push notifications: the browser gives the site an address at its own push service (Apple, Google, Mozilla or Microsoft), and the server sends each one there, encrypted for that device. There is no other provider in between, nothing paid, and the app still sends no email or text.

**Turning it on.** Only from a tap: "Turn on reminders" on Today, or the switches on Settings (the caregiver) and Account (people with a link). The browser is asked for permission inside that tap and never on page load. On iPhone and iPad, Web Push works only in the app added to the Home Screen (iOS 16.4 or later), so in a browser tab the card shows the Add to Home Screen steps instead. Each time the app opens, the device's subscription is checked against the server, its keys and time zone are brought up to date, and a subscription the browser dropped is renewed without asking again.

**What is stored** (migration `0026`). `notify_devices`: one row per device per circle, with the push address, its two keys, the device's time zone, and how that device opened the circle (the person's link, as the first characters of its hash, or the account the link is saved to; the caregiver's account). `notify_settings`: per person per circle, everything on or off, each kind on or off, quiet hours, and when they turned it on. `notify_sent`: what was sent to whom, keyed so the same thing can be claimed only once. Row security lets a caregiver reach only their own devices and settings, in circles they run; people with a link go through the server after `can(actor, "notifications:own")`; only the server reads or writes `notify_sent` (decision 0004).

**What is sent.** One moment is one notification, grouped, never one per item:

| Kind | To | When | Default |
| --- | --- | --- | --- |
| Family feed | Other people who can read the new post | Next five-minute run outside quiet hours, for up to a day | On for new subscribers who can read the feed. Existing subscribers can opt in. |
| Something changed | People who can see that area and have not opened the circle since | Once the caregiver has stopped making changes for 10 minutes; at most one a day per circle | On |
| Appointment tomorrow | Whoever is going, and the caregiver | From 6 PM the evening before until the first one starts | On |
| Reminders due today | Its owner | One message from 8 AM | On |
| Something needs someone | Everyone who can take it on, except whoever added it: family for reminders and appointments, the caregiver for appointments someone else added | 5 minutes after it is added, until it is a day old | On |
| Medicine times | Each person who switches it on | Within 20 minutes after each time of day, active medicines with times only | Off |

Times are where the person lives (the circle's time zone). Quiet hours (9 PM to 7 AM unless changed) are where each device is; what falls in them waits until they end, except medicine times, which the switch says. Nothing is sent from before someone turned notifications on.

**Family feed.** Migration `0028` adds `notify_settings.feed_since`. A blank value means off. The time of the most recent opt-in prevents a backlog when someone turns feed alerts on again. The feed links to Notifications on Settings or Account. The job reads only post IDs, author member IDs, audiences and creation times. It groups new posts under one alert per circle per run and claims each post ID once per recipient. The alert opens the circle’s feed and contains no names, text from posts or photos. Replies do not send alerts. A case manager can only get an alert for a post shared with case managers.

**Wording.** A notification shows on the lock screen. It says the person's name, a time and how many things are due: "Time for Rosa's 8 AM medicines", "Rosa has an appointment tomorrow at 10:30 AM", "You have 2 reminders due today for Rosa". It never names a medicine, a dose, or what a reminder or appointment is for, since those titles are free text and can hold a diagnosis. There is no record of doses, so nothing says a dose was given or missed.

**Who.** The member row is read again at every send and checked with `helperFromRow`, as `getActor` does on every page: a link turned off, ended or replaced, or a link saved to an account or that undone, stops the devices that used the old way in. Each kind follows what the person can see (`lib/notify/kinds.ts`, `lib/permissions.ts`).

**Timing.** `/api/cron/notify` runs every 5 minutes on Vercel (Pro), guarded by `CRON_SECRET` like the purge. `lib/notify/plan.ts` works out what is due from the circle and the clock alone, and is unit tested for every medicine schedule, start and stop dates, time zones and clock changes, grouping, the daily limit, quiet hours and visibility. Each send is claimed in `notify_sent` first, so a run that happens twice sends nothing twice.

**Rows go** when someone turns notifications off, when a person's link is turned off or its way in changes, when the circle is deleted (at once, not 30 days later), when the push service answers 404 or 410, or after 180 days without the app being opened there. Sent records go after 60 days.

**The service worker** shows every push at once, even one it cannot read, because iPhone takes permission away from a site that receives a push and shows nothing. A tap opens the page the notification names, on this site only. Care details are still never cached.

## Considered

- A paid push provider (OneSignal, Firebase Cloud Messaging directly): another company holding every device and every message, for nothing Web Push does not already do.
- Email or text: the app sends neither (decision 0003), and both would carry care details further.
- A scheduled job in the database (pg_cron): Vercel Pro already runs the purge, and keeping the schedule in `lib/notify/plan.ts` keeps it testable.
- Medicine names in the notification: clearer, but anyone holding the phone can read the lock screen.

## Why

Families were not opening the app between visits. A nudge at the right moment brings them back to the page that has the details, without putting those details on a lock screen or in another company's hands. It is a reminder, not an alarm: phones can be off, silenced or in Do Not Disturb, and the terms say so.
