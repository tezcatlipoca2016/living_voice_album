import { nanoid } from "nanoid";
import {
  FAMILY_SPONSOR_SHARE_CENTS,
  FAMILY_SUPPORT_ENTRY_ALLOWANCE,
  familyMemberDisplayName,
  summarizeFamilySupport,
  type FamilyMember,
} from "@shared/familySupport";
import type { FamilySponsor, InsertFamilySponsor, User } from "../drizzle/schema";
import {
  activateUserEntryPlan,
  getFamilySponsorById,
  getFamilySponsorByToken,
  getFamilySponsorsByUserId,
  updateFamilySponsor,
} from "./db";
import { sendFamilyInviteEmail, type InviteSendResult } from "./familyInviteEmail";

export type SponsorResponse = "confirmed" | "declined";

/** Browser-visible origin for invite links, preferring proxy headers. */
export function requestOrigin(req: {
  protocol: string;
  headers: Record<string, string | string[] | undefined>;
}): string {
  const header = (name: string) => {
    const value = req.headers[name];
    return Array.isArray(value) ? value[0] : value;
  };
  const proto = header("x-forwarded-proto")?.split(",")[0]?.trim() || req.protocol || "https";
  const host = header("x-forwarded-host")?.split(",")[0]?.trim() || header("host");
  return host ? `${proto}://${host}` : "";
}

export function sponsorInvitePath(token: string) {
  return `/sponsor/${token}`;
}

export function buildSponsorInviteRows(
  userId: number,
  members: (FamilyMember & { email: string })[]
): InsertFamilySponsor[] {
  return members.map(member => ({
    userId,
    firstName: member.firstName,
    lastName: member.lastName,
    secondLastName: member.secondLastName,
    age: member.age,
    email: member.email,
    shareCents: FAMILY_SPONSOR_SHARE_CENTS,
    status: "invited" as const,
    token: nanoid(40),
  }));
}

export function accountDisplayName(user: Pick<User, "firstName" | "lastName" | "secondLastName" | "name" | "email"> | undefined) {
  if (!user) return "A family member";
  if (user.firstName) {
    return familyMemberDisplayName({
      firstName: user.firstName,
      lastName: user.lastName ?? "",
      secondLastName: user.secondLastName,
    });
  }
  return user.name || user.email?.split("@")[0] || "A family member";
}

export function accountFirstName(user: Pick<User, "firstName" | "name" | "email"> | undefined) {
  if (!user) return "A family member";
  return user.firstName || (user.name ? user.name.split(" ")[0] : undefined) || user.email?.split("@")[0] || "A family member";
}

/** What the signed-in family sees about their three sponsors. */
export function familySupportView(sponsors: FamilySponsor[]) {
  const summary = summarizeFamilySupport(sponsors);
  return {
    sponsors: sponsors.map(sponsor => ({
      id: sponsor.id,
      firstName: sponsor.firstName,
      lastName: sponsor.lastName,
      secondLastName: sponsor.secondLastName,
      age: sponsor.age,
      email: sponsor.email,
      status: sponsor.status,
      shareCents: sponsor.shareCents,
      invitePath: sponsorInvitePath(sponsor.token),
      confirmedAt: sponsor.confirmedAt,
      declinedAt: sponsor.declinedAt,
      inviteEmailSentAt: sponsor.inviteEmailSentAt,
    })),
    summary,
  };
}

/** Public sponsor page: no account emails, names or other private data. */
export function publicInviteView(sponsor: FamilySponsor, owner: User | undefined) {
  return {
    inviteeFirstName: sponsor.firstName,
    sponsorFirstName: accountFirstName(owner),
    shareCents: sponsor.shareCents,
    status: sponsor.status,
    confirmedAt: sponsor.confirmedAt,
    declinedAt: sponsor.declinedAt,
  };
}

export async function deliverSponsorInvite(
  sponsor: Pick<FamilySponsor, "id" | "firstName" | "email" | "token">,
  ownerName: string,
  origin: string
): Promise<InviteSendResult> {
  if (!origin) return "failed";
  const result = await sendFamilyInviteEmail({
    to: sponsor.email,
    inviteeFirstName: sponsor.firstName,
    sponsorFirstName: ownerName,
    shareCents: FAMILY_SPONSOR_SHARE_CENTS,
    inviteUrl: `${origin}${sponsorInvitePath(sponsor.token)}`,
  });
  if (result === "sent") {
    try {
      await updateFamilySponsor(sponsor.id, { inviteEmailSentAt: new Date() });
    } catch (error) {
      console.warn("[Family invite email] Could not record delivery", error instanceof Error ? error.message : error);
    }
  }
  return result;
}

export type InviteResponseOutcome = {
  sponsor: FamilySponsor;
  accountActivated: boolean;
  summary: ReturnType<typeof summarizeFamilySupport>;
};

/**
 * Records a sponsor's answer. Confirming is idempotent. Once all three family
 * members have confirmed, the family's subscription allowance is unlocked.
 */
export async function respondToSponsorInvite(
  token: string,
  response: SponsorResponse
): Promise<InviteResponseOutcome | null> {
  const sponsor = await getFamilySponsorByToken(token);
  if (!sponsor) return null;
  if (sponsor.status === "confirmed") {
    return {
      sponsor,
      accountActivated: false,
      summary: summarizeFamilySupport(await getFamilySponsorsByUserId(sponsor.userId)),
    };
  }
  const updated = (await updateFamilySponsor(
    sponsor.id,
    response === "confirmed"
      ? { status: "confirmed", confirmedAt: new Date(), declinedAt: null }
      : { status: "declined", declinedAt: new Date() }
  )) ?? sponsor;
  const sponsors = await getFamilySponsorsByUserId(sponsor.userId);
  const summary = summarizeFamilySupport(sponsors);
  let accountActivated = false;
  if (response === "confirmed" && summary.ready) {
    await activateUserEntryPlan(sponsor.userId, FAMILY_SUPPORT_ENTRY_ALLOWANCE);
    accountActivated = true;
  }
  return { sponsor: updated, accountActivated, summary };
}

/** Re-check activation after the family edits or replaces a sponsor. */
export async function recheckFamilySupportActivation(userId: number) {
  const sponsors = await getFamilySponsorsByUserId(userId);
  const summary = summarizeFamilySupport(sponsors);
  if (summary.ready) await activateUserEntryPlan(userId, FAMILY_SUPPORT_ENTRY_ALLOWANCE);
  return summary;
}

export async function getSponsorForFamily(sponsorId: number, userId: number) {
  const sponsor = await getFamilySponsorById(sponsorId);
  if (!sponsor || sponsor.userId !== userId) return undefined;
  return sponsor;
}
