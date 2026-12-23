import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { COOKIE_NAME } from "@shared/const";
import { getLoginPath } from "./const";

let getAuthHeaders: typeof import("./const").getAuthHeaders;
let storage: {
  getItem: ReturnType<typeof vi.fn>;
  removeItem: ReturnType<typeof vi.fn>;
};

beforeEach(async () => {
  vi.resetModules();
  storage = {
    getItem: vi
      .fn()
      .mockReturnValue(`other=value; ${COOKIE_NAME}=preview-session; Path=/`),
    removeItem: vi.fn(),
  };
  vi.stubGlobal("sessionStorage", storage);
  ({ getAuthHeaders } = await import("./const"));
});
afterEach(() => vi.unstubAllGlobals());

describe("email login destinations", () => {
  it("retains only the existing photo-entry destination", () => {
    expect(getLoginPath("?start=photo&redirect=https://example.org")).toBe(
      "/login?start=photo"
    );
    expect(getLoginPath("?next=//example.org")).toBe("/login");
    expect(getLoginPath("?start=PHOTO")).toBe("/login");
    expect(getLoginPath()).toBe("/login");
  });
});

describe("Preview session continuity", () => {
  it("preserves header-based Preview auto-login before an explicit account choice", () => {
    expect(getAuthHeaders([{ path: "auth.me" }])).toEqual({
      Authorization: "Bearer preview-session",
    });
    expect(storage.removeItem).not.toHaveBeenCalled();
  });
  it.each(["auth.register", "auth.passwordLogin", "auth.adminLogin"])(
    "retires the Preview identity before %s and the subsequent session check",
    path => {
      expect(getAuthHeaders([{ path }])).toEqual({});
      expect(storage.removeItem).toHaveBeenCalledWith("manus-cookie");
      // Even a stale value re-injected by the Preview runtime cannot mask a
      // missing credential cookie during session verification in this page.
      expect(getAuthHeaders([{ path: "auth.me" }])).toEqual({});
      expect(storage.getItem).not.toHaveBeenCalled();
    }
  );
  it("fails gracefully if storage is unavailable", () => {
    storage.getItem.mockImplementation(() => {
      throw new Error("Storage denied");
    });
    expect(getAuthHeaders([{ path: "auth.me" }])).toEqual({});
    storage.removeItem.mockImplementation(() => {
      throw new Error("Storage denied");
    });
    expect(getAuthHeaders([{ path: "auth.passwordLogin" }])).toEqual({});
    expect(getAuthHeaders([{ path: "auth.me" }])).toEqual({});
  });
  it("does not manufacture an authorization header for missing or unrelated cookies", () => {
    storage.getItem.mockReturnValue(`not_${COOKIE_NAME}=unrelated`);
    expect(getAuthHeaders([{ path: "auth.me" }])).toEqual({});
    storage.getItem.mockReturnValue(null);
    expect(getAuthHeaders([{ path: "auth.me" }])).toEqual({});
  });
});
