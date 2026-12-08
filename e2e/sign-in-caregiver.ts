import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import { expect, test, type APIRequestContext, type BrowserContext } from "@playwright/test";

/**
 * Reading a visit summary (/api/extract) is only for a signed-in caregiver. This signs a fictional
 * caregiver, with no circle yet, into the browser context: a password user made on the local stack,
 * and the session cookie as the app's Supabase client writes it. Needs SUPABASE_URL and the anon and
 * service role keys in .env.local, with email sign-in on (CI turns it on for its own database).
 */
export async function signInCaregiver(context: BrowserContext, request: APIRequestContext): Promise<void> {
  const env = Object.fromEntries(
    readFileSync(".env.local", "utf8")
      .split("\n")
      .filter((l) => l.includes("="))
      .map((l) => [l.slice(0, l.indexOf("=")), l.slice(l.indexOf("=") + 1).replace(/^"|"$/g, "")]),
  );
  const api = env.SUPABASE_URL;
  const service = env.SUPABASE_SERVICE_ROLE_KEY;
  const email = `scan.${randomUUID().slice(0, 8)}@example.com`;
  const password = randomUUID();
  const user = await request.post(`${api}/auth/v1/admin/users`, {
    headers: { apikey: service, authorization: `Bearer ${service}`, "content-type": "application/json" },
    data: { email, password, email_confirm: true, user_metadata: { name: "Lisa Ward" } },
  });
  expect(user.ok(), await user.text()).toBe(true);
  const token = await request.post(`${api}/auth/v1/token?grant_type=password`, {
    headers: { apikey: env.NEXT_PUBLIC_SUPABASE_ANON_KEY, "content-type": "application/json" },
    data: { email, password },
  });
  test.skip(!token.ok(), "Needs a local stack with email sign-in on, for a test password");
  const session = await token.json();
  // "base64-" and the session as base64url JSON, in pieces of 3180 characters named .0, .1, … when longer.
  const name = `sb-${new URL(api).hostname.split(".")[0]}-auth-token`;
  const value = `base64-${Buffer.from(JSON.stringify(session)).toString("base64url")}`;
  const pieces = value.length <= 3180 ? [[name, value]] : (value.match(/.{1,3180}/g) ?? []).map((part, i) => [`${name}.${i}`, part]);
  await context.addCookies(pieces.map(([n, v]) => ({ name: n, value: v, url: test.info().project.use.baseURL, httpOnly: true, sameSite: "Lax" as const })));
}
