import { describe, expect, test } from "vitest";
import { HELPER_ROLE_LABELS, HELPER_ROLES } from "@/lib/schema/circles";
import { ROLE_LABELS, ROLES } from "@/lib/schema";

describe("circle role labels", () => {
  test("Case manager is the label; the stored value stays care_manager", () => {
    expect(HELPER_ROLES).toContain("care_manager");
    expect(ROLES).toContain("care_manager");
    expect(HELPER_ROLE_LABELS.care_manager).toBe("Case manager");
    expect(ROLE_LABELS.care_manager).toBe("Case manager");
  });
});
