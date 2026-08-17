export function formatTrialRemaining(trialEndsAt: number, now = Date.now()) {
  const remaining = Math.max(0, trialEndsAt - now);
  const days = Math.floor(remaining / 86_400_000);
  const hours = Math.ceil((remaining % 86_400_000) / 3_600_000);
  if (days > 0) return `${days} day${days === 1 ? "" : "s"} and ${hours} hour${hours === 1 ? "" : "s"} remaining`;
  return `${hours} hour${hours === 1 ? "" : "s"} remaining`;
}
