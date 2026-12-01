"use server";

import "server-only";
import { z } from "zod";
import { getActor } from "@/lib/auth";
import { DeviceInputSchema, EndpointInputSchema, PushSubscriptionSchema, SettingsInputSchema } from "@/lib/notify/kinds";
import { checkDevice, forgetDeviceOnSignOut, saveSettings, turnOffAll, turnOffDevice, turnOnDevice } from "@/services/notifications";

const again = "Open the circle again to continue.";

/** Turns notifications on for this device, after the person tapped and the browser said yes. */
export async function turnOnAction(input: unknown) {
  const parsed = DeviceInputSchema.safeParse(input);
  if (!parsed.success) return { ok: false as const, error: "This browser gave an address that cannot be used. Try again." };
  const actor = await getActor(parsed.data.circleId);
  if (!actor) return { ok: false as const, error: again };
  return turnOnDevice(actor, parsed.data.circleId, parsed.data.subscription, parsed.data.timeZone);
}

const CheckInput = z
  .object({ circleId: z.string().uuid(), subscription: PushSubscriptionSchema.nullable(), timeZone: z.string().max(64).optional() })
  .strict();

/** Each time the app opens: is this device on here, and are its keys current. */
export async function checkDeviceAction(input: unknown): Promise<"on" | "off"> {
  const parsed = CheckInput.safeParse(input);
  if (!parsed.success) return "off";
  const actor = await getActor(parsed.data.circleId);
  if (!actor) return "off";
  return checkDevice(actor, parsed.data.circleId, parsed.data.subscription, parsed.data.timeZone);
}

export async function turnOffDeviceAction(input: unknown) {
  const parsed = EndpointInputSchema.safeParse(input);
  if (!parsed.success) return { ok: false as const, error: "That could not be changed. Try again." };
  const actor = await getActor(parsed.data.circleId);
  if (!actor) return { ok: false as const, error: again };
  return turnOffDevice(actor, parsed.data.circleId, parsed.data.endpoint);
}

export async function turnOffAllAction(input: unknown) {
  const parsed = z.object({ circleId: z.string().uuid() }).strict().safeParse(input);
  if (!parsed.success) return { ok: false as const, error: "That could not be changed. Try again." };
  const actor = await getActor(parsed.data.circleId);
  if (!actor) return { ok: false as const, error: again };
  return turnOffAll(actor, parsed.data.circleId);
}

export async function saveSettingsAction(input: unknown) {
  const parsed = SettingsInputSchema.safeParse(input);
  if (!parsed.success) return { ok: false as const, error: parsed.error.issues[0]?.message ?? "Check the choices and try again." };
  const actor = await getActor(parsed.data.circleId);
  if (!actor) return { ok: false as const, error: again };
  return saveSettings(actor, parsed.data);
}

/** Before signing out: this device stops getting this account's notifications. */
export async function forgetDeviceAction(endpoint: unknown) {
  const parsed = z.string().max(1000).safeParse(endpoint);
  if (!parsed.success) return;
  await forgetDeviceOnSignOut(await getActor(), parsed.data);
}
