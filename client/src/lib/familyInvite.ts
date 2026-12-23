import { dashboardAfterLogin, PHOTO_ENTRY_PATH } from "./photoEntryNavigation";
import { formatShareCents } from "@shared/familySupport";

/** Invite links are built from the browser origin so Preview and live match. */
export function absoluteInviteUrl(invitePath: string): string {
  return `${window.location.origin}${invitePath}`;
}

export type InviteDraftInput = {
  inviteeFirstName: string;
  inviteeEmail: string;
  sponsorFirstName: string;
  shareCents: number;
  invitePath: string;
};

export function inviteEmailDraft(input: InviteDraftInput) {
  const url = absoluteInviteUrl(input.invitePath);
  const share = formatShareCents(input.shareCents);
  const subject = `${input.sponsorFirstName} is asking you to help share their family album`;
  const body = [
    `Hi ${input.inviteeFirstName},`,
    "",
    `${input.sponsorFirstName} is preserving family photos and voice stories in Living Voice Album and has asked you to be one of three family members who share the monthly subscription (${share} a month each).`,
    "",
    `Open this private link to say yes or no: ${url}`,
    "",
    "No card details are needed to answer. You'll see the full details when you open the link.",
    "",
    "Thank you for helping keep these stories together.",
    "— Living Voice Album",
  ].join("\n");
  return {
    subject,
    body,
    url,
    mailto: `mailto:${encodeURIComponent(input.inviteeEmail)}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`,
  };
}

export async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    return false;
  }
}

/** Only the allowlisted photo destination survives into the dashboard. */
export function familySupportContinuePath(search: string): string {
  return search ? dashboardAfterLogin(search) : PHOTO_ENTRY_PATH;
}
