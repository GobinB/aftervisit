"use client";

import { useEffect, useState } from "react";
import { checkDeviceAction, turnOffDeviceAction, turnOnAction } from "@/app/actions/notifications";
import { runningAsApp } from "@/components/pwa/install-state";
import { installPlatform, isIosPlatform } from "@/lib/install-platform";
import type { NotifySettings } from "@/lib/notify/kinds";

/**
 * This device and notifications.
 * - "on": turned on here for this person in this circle.
 * - "off": can be turned on with a tap.
 * - "home-screen": iPhone or iPad in a browser tab. Notifications come only from the Home Screen app.
 * - "blocked": the person said no before; only the browser's own settings can undo it.
 * - "unsupported": this browser cannot show them.
 */
export type DeviceStatus = "checking" | "on" | "off" | "home-screen" | "blocked" | "unsupported";

const REMEMBER = (circleId: string) => `ahc-notify:${circleId}`;

function remember(circleId: string, on: boolean) {
  try {
    if (on) localStorage.setItem(REMEMBER(circleId), "1");
    else localStorage.removeItem(REMEMBER(circleId));
  } catch {}
}

function remembered(circleId: string): boolean {
  try {
    return localStorage.getItem(REMEMBER(circleId)) === "1";
  } catch {
    return false;
  }
}

function canPush(): boolean {
  return typeof window !== "undefined" && "serviceWorker" in navigator && "PushManager" in window && "Notification" in window;
}

/** What this device can do, before asking the server anything. */
export function deviceSupport(): Exclude<DeviceStatus, "checking" | "on" | "off"> | "ok" {
  const ios = isIosPlatform(installPlatform(navigator.userAgent, navigator.maxTouchPoints));
  if (ios && !runningAsApp()) return "home-screen";
  if (!canPush()) return "unsupported";
  if (Notification.permission === "denied") return "blocked";
  return "ok";
}

function zone(): string | undefined {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || undefined;
  } catch {
    return undefined;
  }
}

function keyBytes(base64url: string): Uint8Array<ArrayBuffer> {
  const padded = (base64url + "=".repeat((4 - (base64url.length % 4)) % 4)).replace(/-/g, "+").replace(/_/g, "/");
  const raw = atob(padded);
  const bytes = new Uint8Array(new ArrayBuffer(raw.length));
  for (let i = 0; i < raw.length; i++) bytes[i] = raw.charCodeAt(i);
  return bytes;
}

async function registration(): Promise<ServiceWorkerRegistration> {
  const existing = await navigator.serviceWorker.getRegistration("/");
  if (existing) return existing;
  // Development builds do not register the worker on load (components/pwa/RegisterServiceWorker.tsx).
  await navigator.serviceWorker.register("/sw.js", { scope: "/" });
  return navigator.serviceWorker.ready;
}

async function currentSubscription(): Promise<PushSubscription | null> {
  if (!canPush()) return null;
  const reg = await navigator.serviceWorker.getRegistration("/");
  return reg ? reg.pushManager.getSubscription() : null;
}

function asInput(subscription: PushSubscription) {
  const json = subscription.toJSON();
  return { endpoint: json.endpoint ?? subscription.endpoint, keys: { p256dh: json.keys?.p256dh ?? "", auth: json.keys?.auth ?? "" } };
}

/** The same key as the site's, or a fresh subscription when the site's key changed. */
async function subscribe(publicKey: string): Promise<PushSubscription> {
  const reg = await registration();
  const key = keyBytes(publicKey);
  const existing = await reg.pushManager.getSubscription();
  if (existing) {
    const had = existing.options.applicationServerKey ? new Uint8Array(existing.options.applicationServerKey) : null;
    if (had && had.length === key.length && had.every((byte, index) => byte === key[index])) return existing;
    await existing.unsubscribe().catch(() => undefined);
  }
  return reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: key });
}

/**
 * Turns notifications on, from a tap. The browser's question has to come straight from the tap, so
 * it is asked before anything else waits.
 */
export async function turnOn(circleId: string, publicKey: string): Promise<{ ok: true; settings: NotifySettings } | { ok: false; error: string; status?: DeviceStatus }> {
  if (!canPush()) return { ok: false, error: "This browser cannot show notifications.", status: "unsupported" };
  const permission = await Notification.requestPermission();
  if (permission === "denied") return { ok: false, error: "Notifications are blocked for this site.", status: "blocked" };
  if (permission !== "granted") return { ok: false, error: "Notifications were not turned on. Tap the button again and choose Allow." };
  let subscription: PushSubscription;
  try {
    subscription = await subscribe(publicKey);
  } catch {
    return { ok: false, error: "This browser could not turn on notifications. Try again in a moment." };
  }
  const result = await turnOnAction({ circleId, subscription: asInput(subscription), timeZone: zone() });
  if (result.ok) remember(circleId, true);
  return result;
}

/** Stops notifications on this device for this circle only. */
export async function turnOffHere(circleId: string): Promise<{ ok: boolean; error?: string }> {
  const subscription = await currentSubscription().catch(() => null);
  remember(circleId, false);
  if (!subscription) return { ok: true };
  const result = await turnOffDeviceAction({ circleId, endpoint: subscription.endpoint });
  return result.ok ? { ok: true } : { ok: false, error: result.error };
}

export function forgetRemembered(circleId: string) {
  remember(circleId, false);
}

/** This device's push address, for signing out. */
export async function currentEndpoint(): Promise<string | null> {
  return (await currentSubscription().catch(() => null))?.endpoint ?? null;
}

const checks = new Map<string, Promise<DeviceStatus>>();

/**
 * Asked once each time the app opens (not on every page): is this device on here. Brings the
 * device's keys and time zone up to date, and quietly subscribes again when the browser dropped a
 * subscription this device had turned on (permission is already given, so nothing is asked).
 */
function check(circleId: string, publicKey: string): Promise<DeviceStatus> {
  const cached = checks.get(circleId);
  if (cached) return cached;
  const run = (async (): Promise<DeviceStatus> => {
    const support = deviceSupport();
    if (support !== "ok") return support;
    let subscription = await currentSubscription().catch(() => null);
    if (!subscription && Notification.permission === "granted" && remembered(circleId)) {
      subscription = await subscribe(publicKey).catch(() => null);
      if (subscription) {
        const result = await turnOnAction({ circleId, subscription: asInput(subscription), timeZone: zone() }).catch(() => null);
        return result?.ok ? "on" : "off";
      }
    }
    if (!subscription) return "off";
    const status = await checkDeviceAction({ circleId, subscription: asInput(subscription), timeZone: zone() }).catch(() => "off" as const);
    remember(circleId, status === "on");
    return status;
  })();
  checks.set(circleId, run);
  return run;
}

/** Forget the cached answer after the person changes it on this page. */
export function setChecked(circleId: string, status: DeviceStatus) {
  checks.set(circleId, Promise.resolve(status));
}

/** This device's status for a circle. "checking" until the browser and the server have answered. */
export function useDeviceStatus(circleId: string, publicKey: string | null): [DeviceStatus, (status: DeviceStatus) => void] {
  const [status, setStatus] = useState<DeviceStatus>("checking");
  useEffect(() => {
    if (!publicKey) return;
    let live = true;
    check(circleId, publicKey)
      .then((value) => {
        if (live) setStatus(value);
      })
      .catch(() => {
        if (live) setStatus("off");
      });
    return () => {
      live = false;
    };
  }, [circleId, publicKey]);
  const update = (value: DeviceStatus) => {
    setChecked(circleId, value);
    setStatus(value);
  };
  return [publicKey ? status : "unsupported", update];
}
