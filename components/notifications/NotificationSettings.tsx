"use client";

import { BellOff } from "lucide-react";
import { useState } from "react";
import { saveSettingsAction, turnOffAllAction } from "@/app/actions/notifications";
import { forgetRemembered, turnOffHere, turnOn, useDeviceStatus } from "@/components/notifications/device";
import { InstallSteps, useInstallPlatform } from "@/components/pwa/InstallApp";
import { Button } from "@/components/ui/Button";
import { Switch } from "@/components/ui/Switch";
import { DEFAULT_SETTINGS, KIND_WORDS, SETTING_OF, type NotifyKind, type NotifySettings } from "@/lib/notify/kinds";
import { clockTime } from "@/lib/schema/medications";

const HOURS = Array.from({ length: 24 }, (_, hour) => `${String(hour).padStart(2, "0")}:00`);

/**
 * Notifications for the person looking, in this circle: this device on or off, each kind on or off,
 * quiet hours, and everything off in one tap. On Settings (the caregiver) and on Account (people
 * with a link). Every change is saved as it is made.
 */
export function NotificationSettings({
  circleId,
  publicKey,
  kinds,
  initial,
  helper,
}: {
  circleId: string;
  publicKey: string;
  kinds: NotifyKind[];
  initial: NotifySettings | null;
  helper: boolean;
}) {
  const [status, setStatus] = useDeviceStatus(circleId, publicKey);
  const platform = useInstallPlatform();
  const [settings, setSettings] = useState<NotifySettings | null>(initial);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const on = Boolean(settings?.enabled);

  function onTurnOn() {
    setError(null);
    setNote(null);
    setBusy(true);
    turnOn(circleId, publicKey)
      .then((result) => {
        if (result.ok) {
          setSettings(result.settings);
          setStatus("on");
          setNote("Notifications are on for this device.");
        } else {
          if (result.status) setStatus(result.status);
          setError(result.error);
        }
      })
      .catch(() => setError("That did not work. Check your connection and try again."))
      .finally(() => setBusy(false));
  }

  async function onTurnOffHere() {
    setError(null);
    setBusy(true);
    const result = await turnOffHere(circleId).catch(() => ({ ok: false, error: "That did not work. Try again." }));
    setBusy(false);
    if (!result.ok) return setError(result.error ?? "That did not work. Try again.");
    setStatus("off");
    setNote("This device will not get notifications from this circle. Your other devices still do.");
  }

  async function onTurnOffAll() {
    setError(null);
    setBusy(true);
    const result = await turnOffAllAction({ circleId }).catch(() => ({ ok: false as const, error: "That did not work. Try again." }));
    setBusy(false);
    if (!result.ok) return setError(result.error);
    forgetRemembered(circleId);
    setSettings((current) => (current ? { ...current, enabled: false } : current));
    setStatus("off");
    setNote("All notifications from this circle are off, on every device.");
  }

  async function save(next: NotifySettings) {
    const previous = settings;
    setSettings(next);
    setError(null);
    setNote(null);
    const result = await saveSettingsAction({
      circleId,
      feed: next.feed,
      changes: next.changes,
      appointments: next.appointments,
      reminders: next.reminders,
      needsSomeone: next.needsSomeone,
      medicines: next.medicines,
      quietStart: next.quietStart,
      quietEnd: next.quietEnd,
    }).catch(() => ({ ok: false as const, error: "That did not save. Check your connection and try again." }));
    if (!result.ok) {
      setSettings(previous);
      setError(result.error);
    }
  }

  const deviceLine = (() => {
    if (status === "checking") return <p className="text-ink-500">Checking this device…</p>;
    if (status === "home-screen")
      return (
        <div>
          <p className="mb-3 text-ink-900">
            On iPhone and iPad, notifications come only from the app on your Home Screen. Add it, open it from the Home Screen,
            {helper ? " open your link in it once more," : " sign in,"} then come back here.
          </p>
          {platform ? <InstallSteps platform={platform} signedIn={!helper} /> : null}
        </div>
      );
    if (status === "unsupported") return <p className="text-ink-500">This browser cannot show notifications. On a phone, use the app on your Home Screen.</p>;
    if (status === "blocked")
      return (
        <p className="text-ink-900">
          Notifications are blocked for this site. To allow them, open your browser&apos;s settings for this site (on a computer, the icon at the left of the address), set
          Notifications to Allow, then come back here.
        </p>
      );
    if (status === "on" && on)
      return (
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="font-medium text-ink-900">On for this device</p>
          <Button variant="secondary" onClick={onTurnOffHere} disabled={busy} className="min-h-11">
            Turn off on this device
          </Button>
        </div>
      );
    return (
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-ink-900">{on ? "Not on for this device yet." : "Notifications are off."}</p>
        <Button onClick={onTurnOn} disabled={busy} className="min-h-11">
          {busy ? "Turning on" : on ? "Turn on for this device" : "Turn on reminders"}
        </Button>
      </div>
    );
  })();

  const current = settings ?? { ...DEFAULT_SETTINGS, enabled: false, turnedOnAt: "" };
  const quiet = current.quietStart !== null;

  return (
    <div className="space-y-4">
      {error ? (
        <p role="alert" className="rounded-xl bg-attn-bg px-3 py-2 text-attn-ink">
          {error}
        </p>
      ) : null}
      {note ? (
        <p role="status" className="rounded-xl bg-ok-bg px-3 py-2 text-ok-ink">
          {note}
        </p>
      ) : null}
      {deviceLine}
      {on ? (
        <>
          <div className="space-y-4 border-t border-border-200 pt-4">
            {kinds.map((kind) => (
              <Switch
                key={kind}
                id={`notify-${kind}`}
                label={KIND_WORDS[kind].label}
                helper={KIND_WORDS[kind].help(!helper)}
                checked={current[SETTING_OF[kind]]}
                onChange={(value) => void save({ ...current, [SETTING_OF[kind]]: value })}
              />
            ))}
          </div>
          <div className="border-t border-border-200 pt-4">
            <Switch
              id="notify-quiet"
              label="Quiet hours"
              helper={quiet ? `Nothing is sent from ${clockTime(current.quietStart ?? "")} to ${clockTime(current.quietEnd ?? "")}, except medicine times. What was held comes after.` : "Off: notifications can come at any hour."}
              checked={quiet}
              onChange={(value) => void save({ ...current, quietStart: value ? (DEFAULT_SETTINGS.quietStart ?? "21:00") : null, quietEnd: value ? (DEFAULT_SETTINGS.quietEnd ?? "07:00") : null })}
            />
            {quiet ? (
              <div className="mt-3 flex flex-wrap items-center gap-2 text-ink-900">
                <label htmlFor="quiet-start">From</label>
                <select
                  id="quiet-start"
                  value={current.quietStart ?? ""}
                  onChange={(event) => void save({ ...current, quietStart: event.target.value })}
                  className="min-h-11 rounded-lg border border-border-200 bg-white px-2"
                >
                  {HOURS.map((hour) => (
                    <option key={hour} value={hour}>
                      {clockTime(hour)}
                    </option>
                  ))}
                </select>
                <label htmlFor="quiet-end">to</label>
                <select
                  id="quiet-end"
                  value={current.quietEnd ?? ""}
                  onChange={(event) => void save({ ...current, quietEnd: event.target.value })}
                  className="min-h-11 rounded-lg border border-border-200 bg-white px-2"
                >
                  {HOURS.map((hour) => (
                    <option key={hour} value={hour}>
                      {clockTime(hour)}
                    </option>
                  ))}
                </select>
              </div>
            ) : null}
          </div>
          <div className="border-t border-border-200 pt-4">
            <Button variant="secondary" onClick={onTurnOffAll} disabled={busy} className="min-h-11">
              <BellOff className="size-4" aria-hidden="true" /> Turn off all notifications
            </Button>
            <p className="mt-1.5 text-sm text-ink-500">Stops every notification from this circle, on all your devices.</p>
          </div>
        </>
      ) : null}
    </div>
  );
}
