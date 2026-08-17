import { BookOpenCheck, CreditCard } from "lucide-react";
import { trpc } from "@/lib/trpc";
import { Button } from "@/components/ui/button";

export function TrialStatusBanner() {
  const statusQuery = trpc.auth.trialStatus.useQuery();
  const status = statusQuery.data;
  if (!status || status.entriesRemaining === null) return null;
  const exhausted = status.upgradeRequired;
  return <div className={`mx-4 mt-4 md:mx-8 rounded-xl border px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-sm ${exhausted ? "border-primary/40 bg-primary/10" : "border-primary/25 bg-primary/5"}`}><div className="flex items-center gap-3"><BookOpenCheck className="w-4 h-4 text-primary shrink-0" /><p><strong className="text-foreground">{exhausted ? "Your free entries are complete." : "Free story allowance:"}</strong> <span className="text-muted-foreground">{status.entriesUsed} of {status.entryAllowance} entries used{exhausted ? ". Activate the 50-entry Legacy Book plan to continue." : ` — ${status.entriesRemaining} remaining.`}</span></p></div>{exhausted && <Button size="sm" onClick={() => { window.location.href = "/upgrade"; }}><CreditCard className="w-4 h-4 mr-1.5" />View activation</Button>}</div>;
}
