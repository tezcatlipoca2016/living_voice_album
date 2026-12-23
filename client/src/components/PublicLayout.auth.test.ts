import * as React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { PublicLayout } from "./PublicLayout";

const mocks = vi.hoisted(() => ({
  mobileOpen: false,
  search: "",
  user: null as any,
}));
vi.mock("react", async original => ({
  ...(await original<typeof import("react")>()),
  useState: () => [mocks.mobileOpen, vi.fn()],
}));
vi.mock("@/_core/hooks/useAuth", () => ({
  useAuth: () => ({ user: mocks.user, logout: vi.fn() }),
}));
vi.mock("wouter", () => ({
  useLocation: () => ["/"],
  useSearch: () => mocks.search,
  Link: ({ children, ...props }: any) =>
    React.createElement("a", props, children),
}));

beforeEach(() => {
  vi.stubGlobal("React", React);
  mocks.mobileOpen = false;
  mocks.search = "";
  mocks.user = null;
});
afterEach(() => vi.unstubAllGlobals());

describe("public email-sign-in entry", () => {
  it("offers an ordinary link to the existing email login, without starting OAuth", () => {
    const html = renderToStaticMarkup(
      React.createElement(PublicLayout, { children: "content" })
    );
    expect(html).toMatch(/<a[^>]*href="\/login"[^>]*>Sign In<\/a>/);
    expect(html).not.toContain("app-auth");
  });
  it("retains only the allowlisted photo destination in desktop and open mobile menus", () => {
    mocks.mobileOpen = true;
    mocks.search = "start=photo&next=https://example.org";
    const html = renderToStaticMarkup(
      React.createElement(PublicLayout, { children: "content" })
    );
    expect(html.match(/href="\/login\?start=photo"/g)).toHaveLength(2);
    expect(html).not.toContain("example.org");
  });
  it("keeps authenticated dashboard access instead of showing a second login", () => {
    mocks.user = { id: 7 };
    const html = renderToStaticMarkup(
      React.createElement(PublicLayout, { children: "content" })
    );
    expect(html).toContain("My Dashboard");
    expect(html).not.toContain("Sign In");
  });
});
