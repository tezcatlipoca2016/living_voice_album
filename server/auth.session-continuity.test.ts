import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Request } from "express";
import type { TrpcContext } from "./_core/context";
import { COOKIE_NAME } from "../shared/const";
import * as db from "./db";
import { sdk } from "./_core/sdk";
import { appRouter } from "./routers";
import { hashPassword, verifyPassword } from "./passwords";

// Every exported persistence operation is mocked, including any auth context
// activity. No test can connect to or mutate the shared family database.
vi.mock("./db", async original =>
  Object.fromEntries(
    Object.keys(await original<typeof import("./db")>()).map(key => [
      key,
      vi.fn(),
    ])
  )
);
vi.mock("./passwords", () => ({
  hashPassword: vi.fn(),
  verifyPassword: vi.fn(),
}));

const family = {
  id: 7,
  openId: "family-account",
  name: "Family member",
  email: "family@example.org",
  passwordHash: "existing-password-hash",
  loginMethod: "password_trial",
  accountStatus: "active",
  entryAllowance: 10,
  role: "user",
} as NonNullable<TrpcContext["user"]>;
const preview = { ...family, id: 9, openId: "preview-account" };
function request(cookie?: string, bearer?: string): Request {
  return {
    protocol: "http",
    headers: {
      "x-forwarded-proto": "https",
      ...(cookie ? { cookie: `${COOKIE_NAME}=${cookie}` } : {}),
      ...(bearer ? { authorization: `Bearer ${bearer}` } : {}),
    },
  } as Request;
}
function caller() {
  const cookie = vi.fn();
  const ctx = {
    user: null,
    req: request(),
    res: { cookie },
  } as unknown as TrpcContext;
  return { auth: appRouter.createCaller(ctx).auth, cookie };
}

beforeEach(() => {
  vi.resetAllMocks();
  vi.mocked(db.getUserByOpenId).mockImplementation(async openId =>
    openId === preview.openId ? preview : family
  );
  vi.mocked(db.getUserByEmail).mockResolvedValue(family);
  vi.mocked(db.createTrialUser).mockResolvedValue(family);
  vi.mocked(verifyPassword).mockResolvedValue(true);
  vi.mocked(hashPassword).mockResolvedValue("mock-hash");
  vi.spyOn(sdk, "createSessionToken").mockResolvedValue("new-family-session");
  vi.spyOn(sdk, "verifySession").mockImplementation(async token =>
    token
      ? {
          openId: token === "preview-session" ? preview.openId : family.openId,
          appId: "mock-app",
          name: "Family member",
        }
      : null
  );
  vi.spyOn(sdk, "getUserInfoWithJwt").mockRejectedValue(
    new Error("External OAuth must not be called")
  );
});
afterEach(() => vi.restoreAllMocks());

describe("cookie-first session resolution", () => {
  it("uses the newly issued cookie instead of a stale Preview Authorization identity", async () => {
    const user = await sdk.authenticateRequest(
      request("new-family-session", "preview-session")
    );
    expect(user.id).toBe(family.id);
    expect(sdk.verifySession).toHaveBeenCalledWith("new-family-session");
    expect(db.getUserByOpenId).toHaveBeenCalledWith(family.openId);
    expect(sdk.getUserInfoWithJwt).not.toHaveBeenCalled();
  });
  it("preserves Preview Bearer fallback when the browser has no cookie", async () => {
    const user = await sdk.authenticateRequest(
      request(undefined, "preview-session")
    );
    expect(user.id).toBe(preview.id);
    expect(sdk.verifySession).toHaveBeenCalledWith("preview-session");
  });
  it("does not replace an invalid explicit cookie with another account's Preview header", async () => {
    vi.mocked(sdk.verifySession).mockResolvedValueOnce(null);
    await expect(
      sdk.authenticateRequest(request("invalid-cookie", "preview-session"))
    ).rejects.toThrow("Invalid session cookie");
    expect(sdk.verifySession).toHaveBeenCalledTimes(1);
    expect(db.getUserByOpenId).not.toHaveBeenCalled();
  });
});

describe("existing credential login session contract", () => {
  it("issues a cookie that resolves to the same existing family after email sign-in", async () => {
    const { auth, cookie } = caller();
    const result = await auth.passwordLogin({
      email: family.email!,
      password: "existing-family-password",
    });
    expect(verifyPassword).toHaveBeenCalledWith(
      "existing-family-password",
      family.passwordHash
    );
    expect(cookie).toHaveBeenCalledWith(
      COOKIE_NAME,
      "new-family-session",
      expect.objectContaining({
        sameSite: "none",
        secure: true,
        httpOnly: true,
        path: "/",
      })
    );
    const authenticated = await sdk.authenticateRequest(
      request(cookie.mock.calls[0][1], "preview-session")
    );
    expect(authenticated.id).toBe(result.user.id);
    expect(db.createTrialUser).not.toHaveBeenCalled();
    expect(hashPassword).not.toHaveBeenCalled();
  });
  it("preserves invalid-password feedback without issuing a session", async () => {
    vi.mocked(verifyPassword).mockResolvedValue(false);
    const { auth, cookie } = caller();
    await expect(
      auth.passwordLogin({ email: family.email!, password: "incorrect" })
    ).rejects.toThrow("Invalid email or password");
    expect(cookie).not.toHaveBeenCalled();
    expect(db.updateUserLastSignedIn).not.toHaveBeenCalled();
  });
  it("keeps family registration on the same session-cookie contract with mocked persistence", async () => {
    vi.mocked(db.getUserByEmail).mockResolvedValueOnce(undefined);
    const { auth, cookie } = caller();
    const result = await auth.register({
      email: family.email!,
      password: "new-family-password",
      firstName: "Rosa",
      lastName: "Lopez",
      secondLastName: "Diaz",
      age: 44,
      familyMembers: [
        { firstName: "Luis", lastName: "Lopez", secondLastName: "Ramos", age: 31, email: "luis@example.org" },
        { firstName: "Ana", lastName: "Garcia", secondLastName: "Silva", age: 29, email: "ana@example.org" },
        { firstName: "Pedro", lastName: "Lopez", secondLastName: null, age: 52, email: "pedro@example.org" },
      ],
    });
    expect(result.user.id).toBe(family.id);
    expect(db.createTrialUser).toHaveBeenCalledWith(
      expect.objectContaining({
        email: family.email,
        passwordHash: "mock-hash",
      })
    );
    expect(cookie).toHaveBeenCalledWith(
      COOKIE_NAME,
      "new-family-session",
      expect.objectContaining({ httpOnly: true, secure: true })
    );
  });
  it("preserves the existing admin testing credentials and cookie without real account writes", async () => {
    const { auth, cookie } = caller();
    await auth.adminLogin({ username: "admin", password: "admin" });
    expect(db.upsertUser).toHaveBeenCalledWith(
      expect.objectContaining({
        openId: "admin-test-user",
        role: "admin",
        loginMethod: "admin",
      })
    );
    expect(sdk.createSessionToken).toHaveBeenCalledWith(
      "admin-test-user",
      expect.objectContaining({ name: "Admin" })
    );
    expect(cookie).toHaveBeenCalledWith(
      COOKIE_NAME,
      "new-family-session",
      expect.objectContaining({ httpOnly: true, secure: true })
    );
    await expect(
      auth.adminLogin({ username: "admin", password: "incorrect" })
    ).rejects.toThrow("Invalid credentials");
  });
});
