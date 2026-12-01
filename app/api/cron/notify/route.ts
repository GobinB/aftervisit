import { json } from "@/lib/access";
import { env } from "@/lib/env";
import { safeEqual } from "@/lib/tokens";
import { runNotifications } from "@/services/notifications";

export const runtime = "nodejs";
export const maxDuration = 60;

/**
 * Notifications (vercel.json, every 5 minutes). Vercel Cron sends CRON_SECRET as a bearer token,
 * as for the purge. Works out what is due in each circle's own time zone and sends it. Each send is
 * claimed in notify_sent first, so a run that happens twice, or overlaps the next, sends nothing twice.
 */
export async function GET(req: Request) {
  const auth = req.headers.get("authorization") ?? "";
  if (!env.cronSecret || !safeEqual(auth, `Bearer ${env.cronSecret}`)) return json({ error: "unauthorized" }, 401);
  try {
    return json(await runNotifications());
  } catch {
    return json({ error: "run_failed" }, 500);
  }
}
