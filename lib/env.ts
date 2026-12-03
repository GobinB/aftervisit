import "server-only";
import { dataEnv, deploymentSetting } from "@/lib/data-env";
import { secureCookies } from "@/lib/session-cookie";

function num(v: string | undefined, fallback: number): number {
  const n = Number(v);
  return Number.isFinite(n) && n > 0 ? n : fallback;
}

const data = dataEnv();

// Refuses to start a deployment that has the end-to-end tests' insecure-cookie flag set.
secureCookies();

/**
 * A secret the live site cannot run safely without. Missing on the production deployment, it fails
 * loudly at the first use instead of quietly making PIN and link hashes guessable.
 */
function requiredInProduction(name: string): string {
  const value = process.env[name] ?? "";
  if (!value && process.env.VERCEL_ENV === "production") throw new Error(`${name} is not set on the production deployment.`);
  return value;
}

export const env = {
  /** Production settings on the production deployment only; preview builds get PREVIEW_* or nothing (lib/data-env.ts). */
  supabaseUrl: data.supabaseUrl,
  /** Publishable key. Required for Google sign-in and for a caregiver's own session (RLS). */
  anonKey: data.anonKey,
  serviceRoleKey: deploymentSetting("SUPABASE_SERVICE_ROLE_KEY"),
  appUrl: (process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3000").replace(/\/$/, ""),
  ttlDays: num(process.env.HANDOFF_TTL_DAYS, 30),
  maxUploadMb: num(process.env.MAX_UPLOAD_MB, 10),
  /** How many visit summaries one caregiver can have read by the outside reader (OpenAI) each day. */
  extractionDailyLimit: num(process.env.EXTRACTION_DAILY_LIMIT, 10),
  cronSecret: process.env.CRON_SECRET ?? "",
  // Server salt for IP, PIN, link and manage-key hashes. Refused when missing on the live site (below).
  salt: requiredInProduction("IP_HASH_SALT"),
  /** HMAC key for helper-link cookies. Empty means helper sign-in is off. */
  helperSessionSecret: deploymentSetting("HELPER_SESSION_SECRET"),
  /**
   * Wraps each circle's key for files before it is stored (lib/key-custody.ts). It is never written
   * to the database. If it is lost, saved photos and PDFs cannot be opened by anyone. A preview
   * build reads its own, so it can never open a key made on the live site.
   */
  circleKeySecret: data.preview ? deploymentSetting("CIRCLE_KEY_SECRET") : requiredInProduction("CIRCLE_KEY_SECRET"),
  /**
   * Notifications (lib/notify/send.ts). The key pair identifies this site to the browsers' push
   * services. Both empty means notifications are off: the screens do not offer them and nothing is
   * sent. Make a pair once with `npx web-push generate-vapid-keys`. A preview build reads its own.
   */
  vapidPublicKey: deploymentSetting("VAPID_PUBLIC_KEY"),
  vapidPrivateKey: deploymentSetting("VAPID_PRIVATE_KEY"),
  /** How a push service can reach whoever runs the site: an https address or mailto:. Never localhost (Apple refuses it). */
  vapidSubject: process.env.VAPID_SUBJECT || "https://www.allhandscare.org",
};

/** True when this deployment can send notifications. */
export function notificationsReady(): boolean {
  return Boolean(env.vapidPublicKey && env.vapidPrivateKey);
}

export const RATE_LIMITS = { extract: 10, create: 10, ack: 30, update: 60, manage: 60, feedback: 20, circleKey: 120 } as const;
