import { describe, expect, it } from "vitest";
import type { Request } from "express";
import { getSessionCookieOptions } from "./_core/cookies";

describe("session cookie continuity", () => {
  it.each([
    ["https", undefined],
    ["http", "https"],
    ["http", "https, http"],
    ["http", ["https", "http"]],
  ])(
    "keeps HTTPS cookies cross-site eligible: %s / %s",
    (protocol, forwarded) => {
      const options = getSessionCookieOptions({
        protocol,
        headers: { "x-forwarded-proto": forwarded },
      } as Request);
      expect(options).toEqual({
        path: "/",
        httpOnly: true,
        sameSite: "none",
        secure: true,
      });
      expect(options).not.toHaveProperty("domain");
    }
  );
  it("uses a browser-accepted SameSite value for plain-HTTP local login", () => {
    const options = getSessionCookieOptions({
      protocol: "http",
      headers: {},
    } as Request);
    expect(options).toEqual({
      path: "/",
      httpOnly: true,
      sameSite: "lax",
      secure: false,
    });
    expect(options.sameSite === "none" && !options.secure).toBe(false);
  });
});
