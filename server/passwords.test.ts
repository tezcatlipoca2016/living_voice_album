import { describe, expect, it } from "vitest";
import { hashPassword, verifyPassword } from "./passwords";

describe("password helpers", () => {
  it("stores a salted hash and verifies only the matching password", async () => {
    const hash = await hashPassword("family-story-2026");
    expect(hash).not.toContain("family-story-2026");
    await expect(verifyPassword("family-story-2026", hash)).resolves.toBe(true);
    await expect(verifyPassword("wrong-password", hash)).resolves.toBe(false);
  });
});
