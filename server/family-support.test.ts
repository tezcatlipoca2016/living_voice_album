import { beforeEach, describe, expect, it, vi } from "vitest";
import type { TrpcContext } from "./_core/context";
import * as db from "./db";
import { appRouter } from "./routers";
import {
  FAMILY_SUPPORT_ENTRY_ALLOWANCE,
  validateFamilyMember,
  validateFamilySponsors,
  summarizeFamilySupport,
} from "../shared/familySupport";
import { buildInviteEmailContent } from "./familyInviteEmail";
import { respondToSponsorInvite, requestOrigin } from "./familySupportService";

// Every persistence operation is mocked. No test touches the shared database.
vi.mock("./db", async original =>
  Object.fromEntries(
    Object.keys(await original<typeof import("./db")>()).map(key => [key, vi.fn()])
  )
);
vi.mock("./passwords", () => ({
  hashPassword: vi.fn(async () => "mock-hash"),
  verifyPassword: vi.fn(async () => true),
}));

const accountEmail = "rosa@example.com";
const account = {
  id: 21,
  openId: "trial_rosa",
  name: "Rosa Lopez Diaz",
  email: accountEmail,
  firstName: "Rosa",
  lastName: "Lopez",
  secondLastName: "Diaz",
  age: 44,
  loginMethod: "password_trial",
  role: "user" as const,
  passwordHash: "mock-hash",
  trialStartedAt: new Date(),
  trialEndsAt: null,
  accountStatus: "trial" as const,
  entryAllowance: 10,
  createdAt: new Date(),
  updatedAt: new Date(),
  lastSignedIn: new Date(),
};

function sponsorRow(index: number, status: "invited" | "confirmed" | "declined" = "invited") {
  return {
    id: 100 + index,
    userId: account.id,
    firstName: ["Luis", "Ana", "Pedro"][index],
    lastName: ["Lopez", "Garcia", "Lopez"][index],
    secondLastName: ["Ramos", "Silva", null][index],
    age: 30 + index,
    email: `sponsor${index}@example.com`,
    shareCents: 199,
    status,
    token: `token-${index}-${"x".repeat(32)}`,
    inviteEmailSentAt: null,
    confirmedAt: status === "confirmed" ? new Date() : null,
    declinedAt: status === "declined" ? new Date() : null,
    createdAt: new Date(),
    updatedAt: new Date(),
  };
}

function familyMember(overrides: Record<string, unknown> = {}) {
  return {
    firstName: "Luis",
    lastName: "Lopez",
    secondLastName: "Ramos",
    age: 31,
    email: "luis@example.com",
    ...overrides,
  };
}

function registerInput(overrides: Record<string, unknown> = {}) {
  return {
    email: accountEmail,
    password: "family-story-2026",
    firstName: "Rosa",
    lastName: "Lopez",
    secondLastName: "Diaz",
    age: 44,
    familyMembers: [
      familyMember(),
      familyMember({ firstName: "Ana", lastName: "Garcia", secondLastName: "Silva", age: 29, email: "Ana@Example.com " }),
      familyMember({ firstName: "Pedro", secondLastName: "", age: 52, email: "pedro@example.com" }),
    ],
    ...overrides,
  };
}

function caller(user: TrpcContext["user"] = null) {
  const cookie = vi.fn();
  const ctx = {
    user,
    req: { protocol: "https", headers: { host: "livingvoice.example" } },
    res: { cookie, clearCookie: vi.fn() },
  } as unknown as TrpcContext;
  return { api: appRouter.createCaller(ctx), cookie };
}

beforeEach(() => {
  vi.resetAllMocks();
  vi.mocked(db.getUserByEmail).mockResolvedValue(undefined);
  vi.mocked(db.createTrialUser).mockResolvedValue(account);
  vi.mocked(db.createFamilySponsors).mockResolvedValue(undefined);
  vi.mocked(db.getFamilySponsorsByUserId).mockResolvedValue([]);
  delete process.env.RESEND_API_KEY;
  delete process.env.RESEND_FROM_EMAIL;
});

describe("family member validation", () => {
  it("captures first name, both last names, age and email", () => {
    const result = validateFamilyMember({
      firstName: "  Ana ",
      lastName: "García",
      secondLastName: "Silva",
      age: " 33 ",
      email: " Ana@Example.com ",
    });
    expect(result).toEqual({
      ok: true,
      member: {
        firstName: "Ana",
        lastName: "García",
        secondLastName: "Silva",
        age: 33,
        email: "ana@example.com",
      },
    });
  });

  it("treats the second last name as optional but requires the others", () => {
    expect(validateFamilyMember({ ...familyMember(), secondLastName: "" }).ok).toBe(true);
    expect(validateFamilyMember({ ...familyMember(), firstName: " " }).ok).toBe(false);
    expect(validateFamilyMember({ ...familyMember(), lastName: "" }).ok).toBe(false);
    expect(validateFamilyMember({ ...familyMember(), age: "" }).ok).toBe(false);
    expect(validateFamilyMember({ ...familyMember(), age: "12.5" }).ok).toBe(false);
    expect(validateFamilyMember({ ...familyMember(), age: 121 }).ok).toBe(false);
    expect(validateFamilyMember({ ...familyMember(), email: "not-an-email" }).ok).toBe(false);
  });

  it("requires exactly three different family members who are not the account holder", () => {
    expect(validateFamilySponsors(accountEmail, [familyMember(), familyMember()]).ok).toBe(false);
    const duplicate = validateFamilySponsors(accountEmail, [
      familyMember(),
      familyMember({ email: "LUIS@example.com" }),
      familyMember({ email: "pedro@example.com" }),
    ]);
    expect(duplicate.ok).toBe(false);
    if (!duplicate.ok) expect(duplicate.index).toBe(1);
    const self = validateFamilySponsors(accountEmail, [
      familyMember({ email: accountEmail }),
      familyMember({ email: "ana@example.com" }),
      familyMember({ email: "pedro@example.com" }),
    ]);
    expect(self.ok).toBe(false);
    if (!self.ok) expect(self.error.field).toBe("email");
  });
});

describe("family signup", () => {
  it("stores the account holder's names and age and creates three invited family members", async () => {
    const { api, cookie } = caller();
    const result = await api.auth.register(registerInput());
    expect(result.success).toBe(true);
    expect(db.createTrialUser).toHaveBeenCalledWith(
      expect.objectContaining({
        firstName: "Rosa",
        lastName: "Lopez",
        secondLastName: "Diaz",
        age: 44,
        name: "Rosa Lopez Diaz",
      })
    );
    expect(db.createFamilySponsors).toHaveBeenCalledTimes(1);
    const rows = vi.mocked(db.createFamilySponsors).mock.calls[0][0];
    expect(rows).toHaveLength(3);
    expect(rows.every(row => row.status === "invited" && row.userId === account.id)).toBe(true);
    expect(rows[1].email).toBe("ana@example.com");
    expect(rows[2].secondLastName).toBeNull();
    expect(new Set(rows.map(row => row.token)).size).toBe(3);
    expect(rows.every(row => row.token.length >= 32)).toBe(true);
    expect(cookie).toHaveBeenCalled();
  });

  it("refuses signup without three valid, different family members", async () => {
    const { api } = caller();
    await expect(
      api.auth.register(registerInput({ familyMembers: [familyMember(), familyMember()] }))
    ).rejects.toThrow("Add exactly 3 family members");
    await expect(
      api.auth.register(
        registerInput({
          familyMembers: [familyMember(), familyMember({ email: accountEmail }), familyMember({ email: "p@example.com" })],
        })
      )
    ).rejects.toThrow("Family member 2");
    await expect(api.auth.register(registerInput({ age: 200 }))).rejects.toThrow();
    expect(db.createTrialUser).not.toHaveBeenCalled();
    expect(db.createFamilySponsors).not.toHaveBeenCalled();
  });
});

describe("sponsor answers", () => {
  it("activates the family account with 50 entries only after all three confirm", async () => {
    vi.mocked(db.getFamilySponsorByToken).mockResolvedValueOnce(sponsorRow(0));
    vi.mocked(db.updateFamilySponsor).mockResolvedValueOnce(sponsorRow(0, "confirmed"));
    vi.mocked(db.getFamilySponsorsByUserId).mockResolvedValueOnce([
      sponsorRow(0, "confirmed"),
      sponsorRow(1, "confirmed"),
      sponsorRow(2, "invited"),
    ]);
    const outcome = await respondToSponsorInvite(sponsorRow(0).token, "confirmed");
    expect(outcome?.accountActivated).toBe(false);
    expect(db.activateUserEntryPlan).not.toHaveBeenCalled();

    vi.mocked(db.getFamilySponsorByToken).mockResolvedValueOnce(sponsorRow(2));
    vi.mocked(db.updateFamilySponsor).mockResolvedValueOnce(sponsorRow(2, "confirmed"));
    vi.mocked(db.getFamilySponsorsByUserId).mockResolvedValueOnce([
      sponsorRow(0, "confirmed"),
      sponsorRow(1, "confirmed"),
      sponsorRow(2, "confirmed"),
    ]);
    const last = await respondToSponsorInvite(sponsorRow(2).token, "confirmed");
    expect(last?.accountActivated).toBe(true);
    expect(db.activateUserEntryPlan).toHaveBeenCalledWith(account.id, FAMILY_SUPPORT_ENTRY_ALLOWANCE);
  });

  it("keeps confirming idempotent and a decline from activating", async () => {
    vi.mocked(db.getFamilySponsorByToken).mockResolvedValueOnce(sponsorRow(1, "confirmed"));
    vi.mocked(db.getFamilySponsorsByUserId).mockResolvedValueOnce([sponsorRow(0, "confirmed"), sponsorRow(1, "confirmed")]);
    const again = await respondToSponsorInvite(sponsorRow(1).token, "confirmed");
    expect(db.updateFamilySponsor).not.toHaveBeenCalled();
    expect(again?.accountActivated).toBe(false);

    vi.mocked(db.getFamilySponsorByToken).mockResolvedValueOnce(sponsorRow(2));
    vi.mocked(db.updateFamilySponsor).mockResolvedValueOnce(sponsorRow(2, "declined"));
    vi.mocked(db.getFamilySponsorsByUserId).mockResolvedValueOnce([
      sponsorRow(0, "confirmed"),
      sponsorRow(1, "confirmed"),
      sponsorRow(2, "declined"),
    ]);
    const declined = await respondToSponsorInvite(sponsorRow(2).token, "declined");
    expect(declined?.summary.declined).toBe(1);
    expect(summarizeFamilySupport([sponsorRow(0, "confirmed"), sponsorRow(1, "confirmed"), sponsorRow(2, "declined")]).ready).toBe(false);
    expect(db.activateUserEntryPlan).not.toHaveBeenCalled();
  });

  it("rejects unknown invitation links", async () => {
    vi.mocked(db.getFamilySponsorByToken).mockResolvedValueOnce(undefined);
    expect(await respondToSponsorInvite("missing-token-value", "confirmed")).toBeNull();
  });

  it("shows a sponsor only a first name and the share, never account details", async () => {
    vi.mocked(db.getFamilySponsorByToken).mockResolvedValueOnce(sponsorRow(0));
    vi.mocked(db.getUserById).mockResolvedValueOnce(account);
    const { api } = caller();
    const view = await api.familySupport.publicInvite({ token: sponsorRow(0).token });
    expect(view).toMatchObject({ inviteeFirstName: "Luis", sponsorFirstName: "Rosa", shareCents: 199 });
    const serialized = JSON.stringify(view);
    expect(serialized).not.toContain(accountEmail);
    expect(serialized).not.toContain("sponsor0@example.com");
    expect(serialized).not.toContain("Diaz");
  });
});

describe("family support management", () => {
  it("lets the family replace a family member with a new private link", async () => {
    const original = sponsorRow(2, "declined");
    vi.mocked(db.getFamilySponsorById).mockResolvedValue(original);
    vi.mocked(db.updateFamilySponsor).mockResolvedValueOnce({ ...original, status: "invited", token: "new-token".padEnd(40, "y") });
    vi.mocked(db.getFamilySponsorsByUserId).mockResolvedValue([
      sponsorRow(0),
      sponsorRow(1),
      { ...original, status: "invited", token: "new-token".padEnd(40, "y") },
    ]);
    const { api } = caller(account);
    const result = await api.familySupport.updateInvite({
      sponsorId: original.id,
      firstName: "María",
      lastName: "Lopez",
      secondLastName: "",
      age: "26",
      email: "maria@example.com",
    });
    expect(db.updateFamilySponsor).toHaveBeenCalledWith(
      original.id,
      expect.objectContaining({ status: "invited", confirmedAt: null, declinedAt: null, email: "maria@example.com" })
    );
    const token = vi.mocked(db.updateFamilySponsor).mock.calls[0][1].token as string;
    expect(token).not.toBe(original.token);
    expect(token).toHaveLength(40);
    expect(result.sponsors[2].invitePath).toBe("/sponsor/new-tokenyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyy");
  });

  it("will not let another family's account edit a confirmed family member", async () => {
    vi.mocked(db.getFamilySponsorById).mockResolvedValueOnce(sponsorRow(0, "confirmed"));
    const { api } = caller(account);
    await expect(
      api.familySupport.updateInvite({ sponsorId: 100, firstName: "X", lastName: "Y", age: "30", email: "x@example.com" })
    ).rejects.toThrow("already confirmed");

    vi.mocked(db.getFamilySponsorById).mockResolvedValueOnce({ ...sponsorRow(0), userId: 999 });
    await expect(
      api.familySupport.updateInvite({ sponsorId: 100, firstName: "X", lastName: "Y", age: "30", email: "x@example.com" })
    ).rejects.toThrow("not part of your account");
    expect(db.updateFamilySponsor).not.toHaveBeenCalled();
  });
});

describe("invite messages", () => {
  it("include the private link, the sponsor's first name and the share", () => {
    const content = buildInviteEmailContent({
      to: "luis@example.com",
      inviteeFirstName: "Luis",
      sponsorFirstName: "Rosa",
      shareCents: 199,
      inviteUrl: "https://livingvoice.example/sponsor/abc123",
    });
    expect(content.subject).toContain("Rosa");
    expect(content.text).toContain("Hi Luis,");
    expect(content.text).toContain("$1.99 a month each");
    expect(content.text).toContain("https://livingvoice.example/sponsor/abc123");
    expect(content.html).toContain('href="https://livingvoice.example/sponsor/abc123"');
  });

  it("builds invite origins from trusted proxy headers", () => {
    expect(
      requestOrigin({
        protocol: "http",
        headers: { host: "internal:3000", "x-forwarded-proto": "https", "x-forwarded-host": "livingvoice.example" },
      })
    ).toBe("https://livingvoice.example");
  });
});
