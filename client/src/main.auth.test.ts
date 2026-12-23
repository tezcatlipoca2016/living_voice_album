import * as React from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { TRPCClientError } from "@trpc/client";
import { UNAUTHED_ERR_MSG } from "@shared/const";

const mocks = vi.hoisted(() => ({
  querySubscriber: undefined as ((event: any) => void) | undefined,
  mutationSubscriber: undefined as ((event: any) => void) | undefined,
  transport: undefined as any,
}));
vi.mock("@tanstack/react-query", () => ({
  QueryClient: class {
    getQueryCache() {
      return {
        subscribe: (listener: any) => {
          mocks.querySubscriber = listener;
        },
      };
    }
    getMutationCache() {
      return {
        subscribe: (listener: any) => {
          mocks.mutationSubscriber = listener;
        },
      };
    }
  },
  QueryClientProvider: () => null,
}));
vi.mock("@trpc/client", async original => ({
  ...(await original<typeof import("@trpc/client")>()),
  httpBatchLink: (options: unknown) => {
    mocks.transport = options;
    return {};
  },
}));
vi.mock("@/lib/trpc", () => ({
  trpc: { createClient: vi.fn(), Provider: () => null },
}));
vi.mock("react-dom/client", () => ({
  createRoot: () => ({ render: vi.fn() }),
}));
vi.mock("./App", () => ({ default: () => null }));

let location: {
  pathname: string;
  search: string;
  assign: ReturnType<typeof vi.fn>;
};
beforeEach(async () => {
  vi.resetModules();
  mocks.querySubscriber = undefined;
  mocks.mutationSubscriber = undefined;
  mocks.transport = undefined;
  location = {
    pathname: "/dashboard",
    search: "?start=photo&next=https://example.org",
    assign: vi.fn(),
  };
  vi.stubGlobal("React", React);
  vi.stubGlobal("window", { location });
  vi.stubGlobal("document", { getElementById: vi.fn().mockReturnValue({}) });
  vi.stubGlobal("sessionStorage", {
    getItem: vi.fn().mockReturnValue(null),
    removeItem: vi.fn(),
  });
  vi.spyOn(console, "error").mockImplementation(() => {});
  await import("./main");
});
afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});
function emit(source: "query" | "mutation", error: unknown) {
  const event = {
    type: "updated",
    action: { type: "error" },
    [source]: { state: { error } },
  };
  (source === "query" ? mocks.querySubscriber : mocks.mutationSubscriber)!(
    event
  );
}

describe("global expired-session navigation", () => {
  it.each(["query", "mutation"] as const)(
    "preserves photo entry after %s unauthorized errors",
    source => {
      emit(source, new TRPCClientError(UNAUTHED_ERR_MSG));
      expect(location.assign).toHaveBeenCalledWith("/login?start=photo");
    }
  );
  it("uses ordinary email sign-in without arbitrary redirect parameters", () => {
    location.search = "?next=https://example.org";
    emit("query", new TRPCClientError(UNAUTHED_ERR_MSG));
    expect(location.assign).toHaveBeenCalledWith("/login");
  });
  it("leaves errors visible on the login page instead of looping", () => {
    location.pathname = "/login";
    emit("mutation", new TRPCClientError(UNAUTHED_ERR_MSG));
    expect(location.assign).not.toHaveBeenCalled();
  });
  it("does not misclassify network failures or plain errors as expired sessions", () => {
    emit("query", new TRPCClientError("Network unavailable"));
    emit("query", new Error(UNAUTHED_ERR_MSG));
    expect(location.assign).not.toHaveBeenCalled();
  });
  it("keeps cookie credentials included and retires Preview headers at the transport boundary", async () => {
    const fetch = vi.fn().mockResolvedValue({ ok: true });
    vi.stubGlobal("fetch", fetch);
    await mocks.transport.fetch("/api/trpc", { method: "POST" });
    expect(fetch).toHaveBeenCalledWith("/api/trpc", {
      method: "POST",
      credentials: "include",
    });
    expect(
      mocks.transport.headers({ opList: [{ path: "auth.passwordLogin" }] })
    ).toEqual({});
    expect(sessionStorage.removeItem).toHaveBeenCalledWith("manus-cookie");
    expect(mocks.transport.headers({ opList: [{ path: "auth.me" }] })).toEqual(
      {}
    );
  });
});
