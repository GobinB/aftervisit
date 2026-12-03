import "server-only";
import { sendNotification, WebPushError } from "web-push";
import { env, notificationsReady } from "@/lib/env";
import { isPushEndpoint } from "@/lib/notify/kinds";
import type { Message } from "@/lib/notify/plan";

export type PushTarget = { endpoint: string; p256dh: string; auth: string };

/**
 * "sent": the push service took it. "gone": the device is no longer there (404 or 410), so its row
 * is deleted. "failed": anything else; nothing is retried, the next moment comes on its own.
 */
export type PushResult = "sent" | "gone" | "failed";

/**
 * Sends one notification straight to the browser's own push service (Apple, Google, Mozilla or
 * Microsoft), encrypted for that device. No other service is in between.
 */
export async function pushTo(target: PushTarget, message: Message, ttl: number): Promise<PushResult> {
  if (!notificationsReady() || !isPushEndpoint(target.endpoint)) return "failed";
  try {
    await sendNotification({ endpoint: target.endpoint, keys: { p256dh: target.p256dh, auth: target.auth } }, JSON.stringify(message), {
      vapidDetails: { subject: env.vapidSubject, publicKey: env.vapidPublicKey, privateKey: env.vapidPrivateKey },
      TTL: Math.max(60, Math.min(ttl, 24 * 60 * 60)),
      urgency: "high",
      timeout: 10_000,
    });
    return "sent";
  } catch (error) {
    const status = error instanceof WebPushError ? error.statusCode : (error as { statusCode?: number }).statusCode;
    return status === 404 || status === 410 ? "gone" : "failed";
  }
}
