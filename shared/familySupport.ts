/**
 * Family-shared subscription rules for Living Voice Album.
 *
 * There are no charged packages right now. Every new family account is paid for
 * by three family members who each agree to cover an equal share of the monthly
 * subscription. This module owns the shared constants and validation so the
 * signup form, the server and the tests all agree on the same rules.
 */

export const FAMILY_SPONSOR_COUNT = 3;
/** Whole monthly subscription. Displayed only when a family asks to see it. */
export const FAMILY_SUBSCRIPTION_MONTHLY_CENTS = 597;
/** Equal share covered by each of the three family members. */
export const FAMILY_SPONSOR_SHARE_CENTS = 199;
/** Story entries unlocked once all three family members have confirmed. */
export const FAMILY_SUPPORT_ENTRY_ALLOWANCE = 50;

export const MAX_FAMILY_AGE = 120;
const NAME_MAX = 80;
const EMAIL_MAX = 320;

export type FamilyMemberField =
  | "firstName"
  | "lastName"
  | "secondLastName"
  | "age"
  | "email";

export type FamilyMemberInput = {
  firstName?: string | null;
  lastName?: string | null;
  secondLastName?: string | null;
  age?: number | string | null;
  email?: string | null;
};

export type FamilyMember = {
  firstName: string;
  lastName: string;
  secondLastName: string | null;
  age: number;
  email: string | null;
};

export type FamilyMemberError = {
  field: FamilyMemberField | "sponsors";
  message: string;
};

export type FamilyMemberResult =
  | { ok: true; member: FamilyMember }
  | { ok: false; error: FamilyMemberError };

export type SponsorStatus = "invited" | "confirmed" | "declined";

export const FIELD_LABELS: Record<FamilyMemberField, string> = {
  firstName: "First name",
  lastName: "Last name (father's family)",
  secondLastName: "Second last name (mother's family)",
  age: "Age",
  email: "Email address",
};

function cleanName(value: string | null | undefined): string {
  return (value ?? "").replace(/\s+/g, " ").trim();
}

export function isPlausibleEmail(value: string): boolean {
  const email = value.trim();
  return (
    email.length <= EMAIL_MAX &&
    /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)
  );
}

export function normalizeEmail(value: string): string {
  return value.trim().toLowerCase();
}

/**
 * Validates one family member. Second last name is optional because many
 * families use a single last name; every other field is required.
 */
export function validateFamilyMember(
  input: FamilyMemberInput,
  options: { requireEmail?: boolean } = {}
): FamilyMemberResult {
  const requireEmail = options.requireEmail ?? true;
  const firstName = cleanName(input.firstName);
  const lastName = cleanName(input.lastName);
  const secondLastName = cleanName(input.secondLastName) || null;
  const rawAge =
    typeof input.age === "string" ? input.age.trim() : input.age ?? null;
  const email = input.email == null ? "" : cleanName(input.email);

  if (!firstName)
    return { ok: false, error: { field: "firstName", message: "Enter a first name." } };
  if (firstName.length > NAME_MAX)
    return { ok: false, error: { field: "firstName", message: "First name is too long." } };
  if (!lastName)
    return { ok: false, error: { field: "lastName", message: "Enter a last name." } };
  if (lastName.length > NAME_MAX)
    return { ok: false, error: { field: "lastName", message: "Last name is too long." } };
  if (secondLastName && secondLastName.length > NAME_MAX)
    return { ok: false, error: { field: "secondLastName", message: "Second last name is too long." } };

  if (rawAge === null || rawAge === "")
    return { ok: false, error: { field: "age", message: "Enter an age." } };
  const age = Number(rawAge);
  if (!Number.isInteger(age) || age < 0 || age > MAX_FAMILY_AGE)
    return {
      ok: false,
      error: { field: "age", message: `Enter a whole-number age from 0 to ${MAX_FAMILY_AGE}.` },
    };

  if (requireEmail || email) {
    if (!email)
      return { ok: false, error: { field: "email", message: "Enter an email address." } };
    if (!isPlausibleEmail(email))
      return { ok: false, error: { field: "email", message: "Enter a valid email address." } };
  }

  return {
    ok: true,
    member: {
      firstName,
      lastName,
      secondLastName,
      age,
      email: email ? normalizeEmail(email) : null,
    },
  };
}

/**
 * Validates the full set of three family members at signup: each member must be
 * valid, all three emails must be different, and none may be the account
 * holder's own email.
 */
export function validateFamilySponsors(
  accountEmail: string,
  sponsors: FamilyMemberInput[]
):
  | { ok: true; members: (FamilyMember & { email: string })[] }
  | { ok: false; index: number; error: FamilyMemberError } {
  if (sponsors.length !== FAMILY_SPONSOR_COUNT) {
    return {
      ok: false,
      index: -1,
      error: {
        field: "sponsors",
        message: `Add exactly ${FAMILY_SPONSOR_COUNT} family members.`,
      },
    };
  }
  const account = normalizeEmail(accountEmail);
  const seen = new Set<string>();
  const members: (FamilyMember & { email: string })[] = [];
  for (let index = 0; index < sponsors.length; index += 1) {
    const result = validateFamilyMember(sponsors[index], { requireEmail: true });
    if (!result.ok) return { ok: false, index, error: result.error };
    const email = result.member.email as string;
    if (email === account) {
      return {
        ok: false,
        index,
        error: {
          field: "email",
          message: "This is your own account email. Use a family member's email.",
        },
      };
    }
    if (seen.has(email)) {
      return {
        ok: false,
        index,
        error: {
          field: "email",
          message: "Each family member needs a different email address.",
        },
      };
    }
    seen.add(email);
    members.push({ ...result.member, email });
  }
  return { ok: true, members };
}

export function familyMemberDisplayName(member: {
  firstName: string;
  lastName: string;
  secondLastName?: string | null;
}): string {
  return [member.firstName, member.lastName, member.secondLastName]
    .filter(Boolean)
    .join(" ");
}

export function formatShareCents(cents: number): string {
  const dollars = cents / 100;
  return Number.isInteger(dollars)
    ? `$${dollars.toFixed(0)}`
    : `$${dollars.toFixed(2)}`;
}

export type FamilySupportSummary = {
  total: number;
  confirmed: number;
  declined: number;
  invited: number;
  ready: boolean;
};

export function summarizeFamilySupport(
  sponsors: { status: SponsorStatus }[]
): FamilySupportSummary {
  const confirmed = sponsors.filter(s => s.status === "confirmed").length;
  const declined = sponsors.filter(s => s.status === "declined").length;
  const invited = sponsors.filter(s => s.status === "invited").length;
  return {
    total: FAMILY_SPONSOR_COUNT,
    confirmed,
    declined,
    invited,
    ready: confirmed >= FAMILY_SPONSOR_COUNT,
  };
}

/** True once a confirmed sponsor set should unlock the subscription allowance. */
export function shouldActivateFamilyAccount(
  sponsors: { status: SponsorStatus }[]
): boolean {
  return summarizeFamilySupport(sponsors).ready;
}
