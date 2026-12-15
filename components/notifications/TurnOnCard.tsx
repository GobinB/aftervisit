"use client";

import { Bell, BellRing } from "lucide-react";
import Link from "next/link";
import { useEffect, useState } from "react";
import { turnOn, useDeviceStatus } from "@/components/notifications/device";
import { InstallSteps, useInstallPlatform } from "@/components/pwa/InstallApp";
import { Button } from "@/components/ui/Button";
import { isIosPlatform } from "@/lib/install-platform";

const LATER = (circleId: string) => `ahc-notify-later:${circleId}`;

/**
 * "Turn on reminders" on Today. Asks the browser only when the button is tapped. On iPhone and iPad in
 * a browser tab, notifications come only from the Home Screen app, so the steps to add it are shown
 * instead. Once on (or put off with Not now), it shrinks to one line with a link to the choices.
 */
export function TurnOnCard({ circleId, publicKey, personName, settingsHref, helper, showFeed }: { circleId: string; publicKey: string; personName: string; settingsHref: string; helper: boolean; showFeed: boolean }) {
  const [status, setStatus] = useDeviceStatus(circleId, publicKey);
  const platform = useInstallPlatform();
  const [later, setLater] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [justOn, setJustOn] = useState(false);

  useEffect(() => {
    try {
      setLater(localStorage.getItem(LATER(circleId)) === "1");
    } catch {
      setLater(false);
    }
  }, [circleId]);

  function putOff() {
    try {
      localStorage.setItem(LATER(circleId), "1");
    } catch {}
    setLater(true);
  }

  function onTap() {
    setError(null);
    setBusy(true);
    // No await before this call: the browser's question must come straight from the tap.
    turnOn(circleId, publicKey)
      .then((result) => {
        if (result.ok) {
          setStatus("on");
          setJustOn(true);
        } else {
          if (result.status) setStatus(result.status);
          setError(result.error);
        }
      })
      .catch(() => setError("That did not work. Check your connection and try again."))
      .finally(() => setBusy(false));
  }

  if (status === "checking" || status === "unsupported") return null;

  const line = (text: string, link: string) => (
    <p data-notify-line className="flex items-center gap-2 rounded-lg border border-border-200 bg-white px-3 py-2 text-note text-ink-500">
      <Bell className="size-4 shrink-0 text-primary-700" aria-hidden="true" />
      <span>
        {text}{" "}
        <Link href={settingsHref} className="font-semibold text-primary-700 underline-offset-2 hover:underline">
          {link}
        </Link>
      </span>
    </p>
  );

  if (status === "on") {
    return justOn ? (
      <section aria-labelledby="notify-title" className="rounded-2xl border border-border-200 bg-white p-4">
        <h2 id="notify-title" className="flex items-center gap-2 text-[15px] font-semibold text-ink-900">
          <BellRing className="size-5 shrink-0 text-ok-ink" aria-hidden="true" />
          Reminders are on for this {isIosPlatform(platform ?? "other") || platform === "android" ? "phone" : "device"}
        </h2>
        <p className="mt-1.5 text-[14px] text-ink-500">You can choose which ones you get, and set quiet hours.</p>
        <Link href={settingsHref} className="mt-2 inline-block text-[14px] font-semibold text-primary-700 hover:underline">
          Choose which ones
        </Link>
      </section>
    ) : (
      line("Notifications are on for this device.", "Change")
    );
  }
  // Said no before: only the browser's settings can undo it. Settings and Account say how; Today stays quiet.
  if (status === "blocked") return null;
  if (later) return line("Notifications are off.", "Turn them on");

  if (status === "home-screen") {
    return (
      <section aria-labelledby="notify-title" className="rounded-2xl border border-border-200 bg-white p-4">
        <h2 id="notify-title" className="flex items-center gap-2 text-[15px] font-semibold text-ink-900">
          <Bell className="size-5 shrink-0 text-primary-700" aria-hidden="true" />
          Get reminders on your iPhone
        </h2>
        <p className="mt-1.5 mb-3 text-[14px] text-ink-500">
          On iPhone and iPad, reminders come only from the app on your Home Screen. Add it, open it from the Home Screen,
          {helper ? " open your link in it once more," : " sign in,"} then tap Turn on reminders.
        </p>
        {platform && <details>
          <summary className="min-h-11 cursor-pointer py-2 font-semibold text-primary-700">How to add to Home Screen</summary>
          <InstallSteps platform={platform} signedIn={!helper} />
        </details>}
        <button type="button" onClick={putOff} className="mt-3 min-h-11 text-[14px] font-semibold text-ink-500 hover:text-ink-900">
          Not now
        </button>
      </section>
    );
  }

  return (
    <section aria-labelledby="notify-title" className="rounded-2xl border border-border-200 bg-white p-4">
      <h2 id="notify-title" className="flex items-center gap-2 text-[15px] font-semibold text-ink-900">
        <Bell className="size-5 shrink-0 text-primary-700" aria-hidden="true" />
        Turn on reminders
      </h2>
      <p className="mt-1.5 text-[14px] text-ink-500">
        Get messages about {personName}&apos;s appointments and reminders{helper ? " and changes in the circle" : ""}.
        {showFeed ? " You can also get alerts for new Family feed posts." : ""} You choose which ones.
      </p>
      {error ? (
        <p role="alert" className="mt-2 rounded-xl bg-attn-bg px-3 py-2 text-[14px] text-attn-ink">
          {error}
        </p>
      ) : null}
      <div className="mt-3 flex flex-wrap items-center gap-3">
        <Button onClick={onTap} disabled={busy} className="min-h-11">
          {busy ? "Turning on" : "Turn on reminders"}
        </Button>
        <button type="button" onClick={putOff} className="min-h-11 px-1 text-[14px] font-semibold text-ink-500 hover:text-ink-900">
          Not now
        </button>
      </div>
    </section>
  );
}

/** Asks once each time the app opens whether this device is still on (in the circle's frame, so every page counts). */
export function NotifyCheck({ circleId, publicKey }: { circleId: string; publicKey: string }) {
  useDeviceStatus(circleId, publicKey);
  return null;
}
