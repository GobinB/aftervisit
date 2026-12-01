"use client";

import { useTransition } from "react";
import { signOut } from "@/app/(auth)/login/actions";
import { forgetDeviceAction } from "@/app/actions/notifications";
import { currentEndpoint } from "@/components/notifications/device";
import { clearCircleKeys } from "@/lib/crypto/idb";

/**
 * Removes this device's circle keys and stops its notifications for this account, then ends the
 * session. Signing in again hands the keys back; nothing has to be typed.
 */
export function SignOut() {
  const [pending, start] = useTransition();
  return (
    <button
      type="button"
      disabled={pending}
      className="rounded-lg px-2 py-2 font-medium whitespace-nowrap text-primary-700 disabled:opacity-50"
      onClick={() =>
        start(async () => {
          await clearCircleKeys().catch(() => undefined);
          const endpoint = await currentEndpoint().catch(() => null);
          if (endpoint) await forgetDeviceAction(endpoint).catch(() => undefined);
          await signOut();
        })
      }
    >
      {pending ? "Signing out" : "Sign out"}
    </button>
  );
}
