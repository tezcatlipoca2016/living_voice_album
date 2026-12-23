import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useAuth } from "./useAuth";

const mocks = vi.hoisted(() => ({
  effects: [] as Array<() => void>,
  query: {
    data: null as any,
    isLoading: false,
    error: null as any,
    refetch: vi.fn(),
  },
  mutation: { isPending: false, error: null, mutateAsync: vi.fn() },
  utils: { auth: { me: { setData: vi.fn(), invalidate: vi.fn() } } },
}));
vi.mock("react", () => ({
  useCallback: (callback: unknown) => callback,
  useMemo: (calculate: () => unknown) => calculate(),
  useEffect: (effect: () => void) => {
    mocks.effects.push(effect);
  },
}));
vi.mock("@/lib/trpc", () => ({
  trpc: {
    useUtils: () => mocks.utils,
    auth: {
      me: { useQuery: () => mocks.query },
      logout: { useMutation: () => mocks.mutation },
    },
  },
}));

let storage: {
  setItem: ReturnType<typeof vi.fn>;
  removeItem: ReturnType<typeof vi.fn>;
};
let location: { pathname: string; search: string; href: string };
function runEffects() {
  mocks.effects.splice(0).forEach(effect => effect());
}
beforeEach(() => {
  vi.clearAllMocks();
  mocks.effects = [];
  mocks.query.data = null;
  mocks.query.error = null;
  mocks.query.isLoading = false;
  mocks.mutation.isPending = false;
  storage = { setItem: vi.fn(), removeItem: vi.fn() };
  location = {
    pathname: "/dashboard",
    search: "?start=photo&redirect=https://example.org",
    href: "",
  };
  vi.stubGlobal("localStorage", storage);
  vi.stubGlobal("sessionStorage", { removeItem: vi.fn() });
  vi.stubGlobal("window", { location });
});
afterEach(() => vi.unstubAllGlobals());

describe("useAuth continuity", () => {
  it("writes only an account reference after render, never the full database record", () => {
    mocks.query.data = {
      id: 7,
      email: "private@example.org",
      passwordHash: "do-not-persist",
      openId: "private-id",
    };
    const result = useAuth();
    expect(result.user).toBe(mocks.query.data);
    expect(result.isAuthenticated).toBe(true);
    expect(storage.setItem).not.toHaveBeenCalled();
    runEffects();
    expect(storage.setItem).toHaveBeenCalledWith(
      "manus-runtime-user-info",
      JSON.stringify({ id: 7 })
    );
  });
  it("cleans up an old user record when unauthenticated", () => {
    useAuth();
    runEffects();
    expect(storage.removeItem).toHaveBeenCalledWith("manus-runtime-user-info");
  });
  it("does not crash sign-in when localStorage is blocked", () => {
    mocks.query.data = { id: 7 };
    storage.setItem.mockImplementation(() => {
      throw new Error("Storage denied");
    });
    const result = useAuth();
    expect(runEffects).not.toThrow();
    expect(result.user?.id).toBe(7);
    mocks.query.data = null;
    storage.removeItem.mockImplementation(() => {
      throw new Error("Storage denied");
    });
    useAuth();
    expect(runEffects).not.toThrow();
  });
  it.each([undefined, "/login"])(
    "keeps the photo destination on automatic email-login redirect (%s)",
    redirectPath => {
      useAuth({ redirectOnUnauthenticated: true, redirectPath });
      runEffects();
      expect(location.href).toBe("/login?start=photo");
    }
  );
  it("uses only the normal email login path for unsupported destinations", () => {
    location.search = "?next=https://example.org";
    useAuth({ redirectOnUnauthenticated: true });
    runEffects();
    expect(location.href).toBe("/login");
  });
  it.each(["loading", "error", "authenticated", "login-page"])(
    "does not redirect on %s",
    state => {
      if (state === "loading") mocks.query.isLoading = true;
      if (state === "error")
        mocks.query.error = new Error("Network unavailable");
      if (state === "authenticated") mocks.query.data = { id: 7 };
      if (state === "login-page") location.pathname = "/login";
      useAuth({ redirectOnUnauthenticated: true });
      runEffects();
      expect(location.href).toBe("");
    }
  );
  it("keeps refresh and logout session cleanup working", async () => {
    mocks.mutation.mutateAsync.mockResolvedValue({ success: true });
    const result = useAuth();
    result.refresh();
    expect(mocks.query.refetch).toHaveBeenCalled();
    await result.logout();
    expect(sessionStorage.removeItem).toHaveBeenCalledWith("manus-cookie");
    expect(mocks.utils.auth.me.setData).toHaveBeenCalledWith(undefined, null);
    expect(mocks.utils.auth.me.invalidate).toHaveBeenCalled();
  });
});
