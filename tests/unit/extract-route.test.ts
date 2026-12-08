import { readFileSync } from "node:fs";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { ExtractionProvider } from "@/lib/extract/provider";
import { parse } from "@/lib/parse";
import { SAMPLE_SOURCE_TEXT } from "@/lib/sample";

vi.mock("server-only", () => ({}));
const limits = { signedIn: true as boolean | "helper", underDailyLimit: true, dailyCalls: [] as unknown[][], rateCalls: 0 };
vi.mock("@/lib/ratelimit", () => ({
  checkRateLimit: async () => (limits.rateCalls++, true),
  checkDailyLimit: async (...args: unknown[]) => {
    limits.dailyCalls.push(args);
    return limits.underDailyLimit;
  },
}));
vi.mock("@/lib/auth", () => ({
  getActor: async () =>
    limits.signedIn === "helper"
      ? { kind: "helper", memberId: "member-1", circleId: "circle-1", role: "family", visibility: {} }
      : limits.signedIn
        ? { kind: "caregiver", userId: "user-1" }
        : null,
}));
vi.mock("@/lib/access", () => ({ json: (data: unknown, status = 200) => Response.json(data, { status }) }));

const provider: { current: ExtractionProvider } = { current: null as unknown as ExtractionProvider };
vi.mock("@/lib/extract/provider", () => ({ getProvider: async () => provider.current, fellBack: new WeakSet<object>() }));

const { POST } = await import("@/app/api/extract/route");

const modelDraft = { ...parse({ text: SAMPLE_SOURCE_TEXT }), sourceText: "from the model" };

function fakeModel(read: "works" | "fails") {
  const extract = vi.fn(async () => modelDraft);
  const readPages = vi.fn(async () => (read === "works" ? modelDraft : null));
  provider.current = { name: "openai", extract, readPages };
  return { extract, readPages };
}

const JPEG = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0, 0, 0, 0]);
const post = (body: FormData | object) =>
  POST(
    new Request("http://localhost/api/extract", {
      method: "POST",
      ...(body instanceof FormData ? { body } : { body: JSON.stringify(body), headers: { "Content-Type": "application/json" } }),
    }),
  );
function photos(n: number, bytes = JPEG) {
  const form = new FormData();
  for (let i = 0; i < n; i++) form.append("page", new Blob([bytes], { type: "image/jpeg" }), `page-${i + 1}.jpg`);
  form.append("firstPage", "1");
  return form;
}
function pdfForm(bytes: Uint8Array) {
  const form = new FormData();
  form.append("file", new Blob([bytes as BlobPart], { type: "application/pdf" }), "summary.pdf");
  return form;
}

beforeEach(() => {
  vi.spyOn(console, "warn").mockImplementation(() => undefined);
  Object.assign(limits, { signedIn: true, underDailyLimit: true, dailyCalls: [], rateCalls: 0 });
});

describe("POST /api/extract", () => {
  it("sends photos to the model and returns its draft", async () => {
    const { readPages } = fakeModel("works");
    const res = await post(photos(2));
    expect(res.status).toBe(200);
    expect((await res.json()).draft.sourceText).toBe("from the model");
    expect(readPages.mock.calls[0]).toEqual([expect.objectContaining({ firstPage: 1, pages: [expect.objectContaining({ mime: "image/jpeg" }), expect.anything()] })]);
  });

  it("tells the phone to read the photos itself when the model cannot", async () => {
    fakeModel("fails");
    const res = await post(photos(1));
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ fallback: "read_on_device" });
  });

  it("turns away photos that are not images", async () => {
    fakeModel("works");
    const res = await post(photos(1, new TextEncoder().encode("hello there")));
    expect(res.status).toBe(415);
  });

  it("does not take photos when the reader cannot read pages", async () => {
    provider.current = { name: "heuristic", extract: vi.fn(async () => modelDraft) };
    expect((await post(photos(1))).status).toBe(400);
  });

  it("text the phone read after the model failed goes to the built-in parser, not the model again", async () => {
    const { extract } = fakeModel("works");
    const res = await post({ text: SAMPLE_SOURCE_TEXT, reader: "builtin" });
    const body = await res.json();
    expect(extract).not.toHaveBeenCalled();
    expect(body.provider).toBe("heuristic");
    expect(body.draft.medications.length).toBeGreaterThan(0);
  });

  it("pasted text goes to the model", async () => {
    const { extract } = fakeModel("works");
    const body = await (await post({ text: SAMPLE_SOURCE_TEXT })).json();
    expect(extract).toHaveBeenCalledOnce();
    expect(body.provider).toBe("openai");
  });

  it("a PDF goes to the model, with its own text for the review screen", async () => {
    const { readPages } = fakeModel("works");
    const res = await post(pdfForm(new Uint8Array(readFileSync("public/sample-avs.pdf"))));
    expect(res.status).toBe(200);
    const input = (readPages.mock.calls[0] as unknown[])[0] as { pages: { mime: string }[]; text?: string };
    expect(input.pages[0].mime).toBe("application/pdf");
    expect(input.text).toMatch(/lisinopril/i);
  });

  it("each read by the model counts against the caregiver's daily limit", async () => {
    fakeModel("works");
    await post(photos(1));
    expect(limits.dailyCalls).toEqual([["user-1", "outside_reader", 10]]);
  });

  it("over today's limit, photos are read on the phone and the model is not called", async () => {
    const { readPages } = fakeModel("works");
    limits.underDailyLimit = false;
    expect(await (await post(photos(1))).json()).toEqual({ fallback: "read_on_device" });
    expect(readPages).not.toHaveBeenCalled();
  });

  it("over today's limit, pasted text goes to the built-in parser", async () => {
    const { extract } = fakeModel("works");
    limits.underDailyLimit = false;
    const body = await (await post({ text: SAMPLE_SOURCE_TEXT })).json();
    expect(extract).not.toHaveBeenCalled();
    expect(body.provider).toBe("heuristic");
  });

  it("without signing in, every kind of request gets 401 and nothing is read, parsed or counted", async () => {
    const { readPages, extract } = fakeModel("works");
    limits.signedIn = false;
    const requests = [photos(1), { text: SAMPLE_SOURCE_TEXT }, { text: SAMPLE_SOURCE_TEXT, reader: "builtin" }, pdfForm(new Uint8Array(readFileSync("public/sample-avs.pdf")))];
    for (const body of requests) {
      const res = await post(body);
      expect(res.status).toBe(401);
      const json = await res.json();
      expect(json.error).toBe("unauthorized");
      expect(json.draft).toBeUndefined();
      expect(json.fallback).toBeUndefined();
    }
    expect(readPages).not.toHaveBeenCalled();
    expect(extract).not.toHaveBeenCalled();
    expect(limits.dailyCalls).toEqual([]);
    expect(limits.rateCalls).toBe(0);
  });

  it("someone in the circle through their link is not a caregiver, and gets 401", async () => {
    const { extract } = fakeModel("works");
    limits.signedIn = "helper";
    expect((await post({ text: SAMPLE_SOURCE_TEXT })).status).toBe(401);
    expect(extract).not.toHaveBeenCalled();
  });

  it("a signed-in caregiver still goes through the hourly rate limit", async () => {
    fakeModel("works");
    await post({ text: SAMPLE_SOURCE_TEXT });
    expect(limits.rateCalls).toBe(1);
  });

  it("text the phone read is never counted", async () => {
    fakeModel("works");
    await post({ text: SAMPLE_SOURCE_TEXT, reader: "builtin" });
    expect(limits.dailyCalls).toEqual([]);
  });

  it("a PDF the model cannot read falls back to the built-in parser on its text", async () => {
    const { extract } = fakeModel("fails");
    const body = await (await post(pdfForm(new Uint8Array(readFileSync("public/sample-avs.pdf"))))).json();
    expect(extract).not.toHaveBeenCalled();
    expect(body.provider).toBe("heuristic");
    expect(body.draft.medications.map((m: { name: string }) => m.name)).toContain("Lisinopril");
  });
});
