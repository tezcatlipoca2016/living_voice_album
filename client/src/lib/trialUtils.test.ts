import { describe, expect, it } from "vitest";
import { formatTrialRemaining } from "./trialUtils";

describe("trial countdown formatting", () => {
  it("shows the remaining trial duration in a clear family-facing format", () => {
    const now = Date.UTC(2026, 7, 17, 12, 0, 0);
    expect(formatTrialRemaining(now + 2 * 86_400_000 + 3 * 3_600_000, now)).toBe("2 days and 3 hours remaining");
  });

  it("never shows a negative duration after trial expiry", () => {
    const now = Date.UTC(2026, 7, 17, 12, 0, 0);
    expect(formatTrialRemaining(now - 1, now)).toBe("0 hours remaining");
  });
});
