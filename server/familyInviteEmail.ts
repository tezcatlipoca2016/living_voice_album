/**
 * Family sponsor invitations.
 *
 * Customer email is optional. When RESEND_API_KEY (and RESEND_FROM_EMAIL) are
 * configured, invites are delivered by Resend. Otherwise the app falls back to
 * shareable links and ready-to-send email drafts so families can invite each
 * other right away without any email provider.
 */

export type FamilyInviteMessage = {
  to: string;
  inviteeFirstName: string;
  sponsorFirstName: string;
  shareCents: number;
  inviteUrl: string;
};

export type InviteSendResult = "sent" | "not_configured" | "failed";

export function formatCents(cents: number): string {
  return `$${(cents / 100).toFixed(2)}`;
}

export function buildInviteEmailContent(message: FamilyInviteMessage) {
  const share = formatCents(message.shareCents);
  const subject = `${message.sponsorFirstName} is asking you to help share their family album`;
  const text = [
    `Hi ${message.inviteeFirstName},`,
    "",
    `${message.sponsorFirstName} is preserving family photos and voice stories in Living Voice Album and has asked you to be one of three family members who share the monthly subscription (${share} a month each).`,
    "",
    `Open this private link to say yes or no: ${message.inviteUrl}`,
    "",
    `No card details are needed to answer. You'll see the full details when you open the link.`,
    "",
    `Thank you for helping keep these stories together.`,
    `— Living Voice Album`,
  ].join("\n");
  const html = `<!doctype html><html><body style="font-family:Georgia,serif;color:#3a2a20;line-height:1.6;background:#fbf7f0;padding:24px">
<div style="max-width:560px;margin:0 auto;background:#fffdf9;border:1px solid #eadfce;border-radius:16px;padding:28px">
<p>Hi ${escapeHtml(message.inviteeFirstName)},</p>
<p><strong>${escapeHtml(message.sponsorFirstName)}</strong> is preserving family photos and voice stories in Living Voice Album and has asked you to be one of <strong>three family members</strong> who share the monthly subscription (${share} a month each).</p>
<p><a href="${escapeAttr(message.inviteUrl)}" style="display:inline-block;background:#8b2727;color:#fff;text-decoration:none;padding:12px 20px;border-radius:10px">Answer the invitation</a></p>
<p style="font-size:14px;color:#7a6658">Or open this private link: ${escapeHtml(message.inviteUrl)}</p>
<p style="font-size:14px;color:#7a6658">No card details are needed to answer. You'll see the full details when you open the link.</p>
<p>— Living Voice Album</p>
</div></body></html>`;
  return { subject, text, html };
}

function escapeHtml(value: string) {
  return value.replace(/[&<>"']/g, ch =>
    ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[ch] as string
  );
}

function escapeAttr(value: string) {
  return escapeHtml(value);
}

export function isInviteEmailConfigured(): boolean {
  return Boolean(process.env.RESEND_API_KEY && process.env.RESEND_FROM_EMAIL);
}

export async function sendFamilyInviteEmail(
  message: FamilyInviteMessage
): Promise<InviteSendResult> {
  if (!isInviteEmailConfigured()) return "not_configured";
  const content = buildInviteEmailContent(message);
  try {
    const response = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${process.env.RESEND_API_KEY}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        from: process.env.RESEND_FROM_EMAIL,
        to: [message.to],
        subject: content.subject,
        text: content.text,
        html: content.html,
      }),
      signal: AbortSignal.timeout(10_000),
    });
    if (!response.ok) {
      console.warn("[Family invite email] Resend rejected the message", response.status);
      return "failed";
    }
    return "sent";
  } catch (error) {
    console.warn("[Family invite email] Delivery failed", error instanceof Error ? error.message : error);
    return "failed";
  }
}

/** A mailto: draft the family can send from their own inbox. */
export function buildInviteMailto(message: FamilyInviteMessage): string {
  const content = buildInviteEmailContent(message);
  return `mailto:${encodeURIComponent(message.to)}?subject=${encodeURIComponent(content.subject)}&body=${encodeURIComponent(content.text)}`;
}

export function buildInviteShareText(message: FamilyInviteMessage): string {
  const content = buildInviteEmailContent(message);
  return `Hi ${message.inviteeFirstName},\n\n${content.text.split("\n").slice(2).join("\n")}`;
}
