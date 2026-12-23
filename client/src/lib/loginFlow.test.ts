import * as React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  confirmLoginSession,
  initialLoginMode,
  isExistingEmailError,
  loginErrorMessage,
  LoginSessionError,
} from "./loginFlow";
import Login from "@/pages/Login";
import Pricing from "@/pages/Pricing";

const mocks = vi.hoisted(() => ({
  user: null as { id: number } | null,
  loading: false,
  fetchSession: vi.fn(),
  mutate: vi.fn(),
}));
vi.mock("@/_core/hooks/useAuth", () => ({
  useAuth: () => ({ user: mocks.user, loading: mocks.loading }),
}));
vi.mock("@/lib/trpc", () => ({
  trpc: {
    useUtils: () => ({
      auth: { me: { fetch: mocks.fetchSession, cancel: vi.fn() } },
    }),
    auth: Object.fromEntries(
      ["register", "passwordLogin", "adminLogin"].map(name => [
        name,
        { useMutation: () => ({ mutateAsync: mocks.mutate }) },
      ])
    ),
  },
}));
vi.mock("sonner", () => ({ toast: { success: vi.fn() } }));
vi.mock("@/components/PublicLayout", () => ({
  PublicLayout: ({ children }: { children: React.ReactNode }) =>
    React.createElement("main", {}, children),
}));
vi.mock("wouter", () => ({
  Link: ({ children, ...props }: { children: React.ReactNode; href: string }) =>
    React.createElement("a", props, children),
}));

beforeEach(() => {
  vi.stubGlobal("React", React);
  vi.stubGlobal("window", {
    location: { search: "?start=photo", replace: vi.fn() },
  });
  mocks.user = null;
  mocks.loading = false;
  mocks.fetchSession.mockReset();
  mocks.mutate.mockReset();
});
afterEach(() => vi.unstubAllGlobals());

function html(search = "?start=photo") {
  window.location.search = search;
  return renderToStaticMarkup(React.createElement(Login));
}

describe("intentional sign-in and account creation", () => {
  it.each([
    "",
    "?start=photo",
    "?mode=admin",
    "?mode=SIGNUP",
    "?next=https://example.org",
  ])("defaults to returning-user sign-in: %s", search => {
    expect(initialLoginMode(search)).toBe("signin");
  });
  it("opens signup only for the supported intentional signup value", () => {
    expect(initialLoginMode("?mode=signup&start=photo")).toBe("signup");
  });
  it("renders the right password label and autofill for sign-in, including short existing passwords", () => {
    const page = html();
    expect(page).toContain("Welcome back");
    expect(page).toContain('for="password">Password</label>');
    expect(page).not.toContain("Create a password");
    expect(page).toContain('autoComplete="current-password"');
    expect(page).toContain('minLength="1"');
    expect(page).toContain('name="email"');
    expect(page).toContain('inputMode="email"');
    expect(page).toContain('autoComplete="username"');
    expect(page).toContain('autoCapitalize="none"');
    expect(page).toContain('aria-label="Show password"');
    expect(page).toContain('aria-pressed="false"');
    expect(page).toContain("Then upload your photo");
    expect(mocks.mutate).not.toHaveBeenCalled();
  });
  it("creates the account with the holder's names, age and three family members", () => {
    const page = html("?mode=signup&start=photo");
    expect(page).toContain("Create My Account");
    expect(page).toContain("Create a password");
    expect(page).toContain('autoComplete="new-password"');
    expect(page).toContain('minLength="8"');
    expect(page).toContain("Who in your family shares the subscription?");
    expect(page).toContain("Who in your family shares the subscription?");
    for (const prefix of ["owner", "family-0", "family-1", "family-2"]) {
      expect(page).toContain(`id="${prefix}-firstName"`);
      expect(page).toContain(`id="${prefix}-lastName"`);
      expect(page).toContain(`id="${prefix}-secondLastName"`);
      expect(page).toContain(`id="${prefix}-age"`);
    }
    expect(page).not.toContain('id="owner-email"');
    expect(page).toContain('id="family-2-email"');
  });
  it("waits for initial authentication rather than showing the wrong form", () => {
    mocks.loading = true;
    const page = html();
    expect(page).toContain("Checking your sign-in…");
    expect(page).not.toContain("<form");
    expect(mocks.mutate).not.toHaveBeenCalled();
  });
  it("shows existing users a continuation state without asking for credentials again", () => {
    mocks.user = { id: 42 };
    const page = html();
    expect(page).toContain("Opening your photos…");
    expect(page).not.toContain("<form");
  });
  it("routes pricing links to deliberate email signup, not another provider", () => {
    const page = renderToStaticMarkup(React.createElement(Pricing));
    expect(page.match(/href="\/login\?mode=signup"/g)).toHaveLength(3);
    expect(page).toContain("Start My Account");
    expect(page).toContain("Paid for by your family");
    expect(page).not.toContain("$50");
    expect(page).not.toContain("$299");
  });
  it("keeps authenticated pricing visitors in their existing dashboard", () => {
    mocks.user = { id: 42 };
    const page = renderToStaticMarkup(React.createElement(Pricing));
    expect(page).not.toContain("/login?mode=signup");
    expect(page.match(/href="\/dashboard"/g)).toHaveLength(3);
  });
});

describe("truthful session confirmation", () => {
  it("continues only when a fresh session resolves to the user who just signed in", async () => {
    const user = { id: 42, name: "Family" };
    const fetchSession = vi.fn().mockResolvedValue(user);
    await expect(confirmLoginSession(42, fetchSession)).resolves.toBe(user);
    expect(fetchSession).toHaveBeenCalledOnce();
  });
  it.each([undefined, 0, -1, 1.2, NaN])(
    "does not claim success without a valid returned user: %s",
    async id => {
      const fetchSession = vi.fn();
      await expect(
        confirmLoginSession(id, fetchSession)
      ).rejects.toBeInstanceOf(LoginSessionError);
      expect(fetchSession).not.toHaveBeenCalled();
    }
  );
  it("rejects lost/blocked session cookies rather than creating a redirect loop", async () => {
    await expect(
      confirmLoginSession(42, async () => null)
    ).rejects.toBeInstanceOf(LoginSessionError);
  });
  it("rejects an obsolete preview/other-account session", async () => {
    await expect(
      confirmLoginSession(42, async () => ({ id: 7 }))
    ).rejects.toBeInstanceOf(LoginSessionError);
  });
  it("offers retryable feedback on session lookup failure, not false login success", async () => {
    await expect(
      confirmLoginSession(42, async () => {
        throw new Error("network unavailable");
      })
    ).rejects.toThrow("couldn't confirm your sign-in");
  });
  it("allows a session retry without repeating account creation", async () => {
    const fetchSession = vi
      .fn()
      .mockResolvedValueOnce(null)
      .mockResolvedValueOnce({ id: 42 });
    await expect(confirmLoginSession(42, fetchSession)).rejects.toBeInstanceOf(
      LoginSessionError
    );
    await expect(confirmLoginSession(42, fetchSession)).resolves.toEqual({
      id: 42,
    });
    expect(fetchSession).toHaveBeenCalledTimes(2);
  });
});

describe("helpful private login feedback", () => {
  it("explains mismatched credentials without clearing the family's input", () => {
    expect(
      loginErrorMessage(new Error("Invalid email or password"), "signin")
    ).toContain("Check both and try again");
    expect(
      loginErrorMessage(new Error("Invalid credentials"), "admin")
    ).toContain("username and password");
  });
  it("directs duplicate signup to sign-in with the existing email", () => {
    const error = new Error(
      "An account already uses this email. Please sign in instead."
    );
    expect(isExistingEmailError(error)).toBe(true);
    expect(loginErrorMessage(error, "signup")).toContain("existing password");
  });
  it("distinguishes connectivity from credentials and does not leak raw server errors", () => {
    expect(loginErrorMessage(new Error("Failed to fetch"), "signin")).toContain(
      "Check your connection"
    );
    expect(
      loginErrorMessage(new Error("SQL connection secret details"), "signup")
    ).not.toContain("SQL");
    expect(loginErrorMessage(new Error("database internals"), "signin")).toBe(
      "We couldn't sign you in. Please try again."
    );
  });
  it("retains meaningful inactive-account guidance", () => {
    const text = "This account is no longer active. Please contact support.";
    expect(loginErrorMessage(new Error(text), "signin")).toBe(text);
  });
});
