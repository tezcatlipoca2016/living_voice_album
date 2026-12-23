import { BookOpenCheck, UsersRound } from "lucide-react";
import { trpc } from "@/lib/trpc";
import { Button } from "@/components/ui/button";
import { FAMILY_SPONSOR_COUNT } from "@shared/familySupport";

export function TrialStatusBanner() {
  const statusQuery = trpc.auth.trialStatus.useQuery();
  const status = statusQuery.data;
  if (!status || status.entriesRemaining === null) return null;
  const family = status.familySupport;
  const supported = family ? family.ready : false;
  const exhausted = status.upgradeRequired;
  const needsInvites = Boolean(family && !supported);
  const tone = exhausted
    ? "border-primary/40 bg-primary/10"
    : needsInvites
      ? "border-amber-300/60 bg-amber-50/70"
      : "border-primary/25 bg-primary/5";
  return (
    <div
      className={`mx-4 mt-4 md:mx-8 rounded-xl border px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-sm ${tone}`}
    >
      <div className="flex items-center gap-3">
        {needsInvites ? (
          <UsersRound className="w-4 h-4 text-primary shrink-0" />
        ) : (
          <BookOpenCheck className="w-4 h-4 text-primary shrink-0" />
        )}
        <div>
          <p>
            <strong className="text-foreground">
              {exhausted
                ? "Your included stories are complete."
                : supported
                  ? "Family-supported account:"
                  : "Story allowance:"}
            </strong>{" "}
            <span className="text-muted-foreground">
              {status.entriesUsed} of {status.entryAllowance} entries used
              {exhausted
                ? ". Your three family members can unlock more stories."
                : ` — ${status.entriesRemaining} remaining.`}
            </span>
          </p>
          {family && !supported && (
            <p className="text-xs text-muted-foreground mt-0.5">
              {family.confirmed} of {FAMILY_SPONSOR_COUNT} family members confirmed
              their share
              {family.declined > 0
                ? ` · ${family.declined} said no, invite someone else`
                : ""}
              .
            </p>
          )}
        </div>
      </div>
      {family && !supported && (
        <Button
          size="sm"
          onClick={() => {
            window.location.href = "/family-support";
          }}
        >
          <UsersRound className="w-4 h-4 mr-1.5" />
          Invite family
        </Button>
      )}
    </div>
  );
}
