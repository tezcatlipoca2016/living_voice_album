import { useEffect, useState } from "react";
import { Clock3 } from "lucide-react";
import { trpc } from "@/lib/trpc";
import { formatTrialRemaining } from "@/lib/trialUtils";

export function TrialStatusBanner() {
  const statusQuery = trpc.auth.trialStatus.useQuery();
  const [now, setNow] = useState(Date.now());
  useEffect(() => { const timer = window.setInterval(() => setNow(Date.now()), 60_000); return () => window.clearInterval(timer); }, []);
  const status = statusQuery.data;
  if (!status?.isTrial || !status.trialEndsAt) return null;
  const label = formatTrialRemaining(status.trialEndsAt, now);
  return <div className="mx-4 mt-4 md:mx-8 rounded-xl border border-primary/25 bg-primary/5 px-4 py-3 flex items-center gap-3 text-sm"><Clock3 className="w-4 h-4 text-primary shrink-0" /><p><strong className="text-foreground">7-day free trial:</strong> <span className="text-muted-foreground">{label}. Your family content remains private during testing.</span></p></div>;
}
