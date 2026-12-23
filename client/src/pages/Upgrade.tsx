import { useEffect } from "react";
import { Loader2 } from "lucide-react";

/**
 * There are no charged packages right now. Older links to /upgrade lead to the
 * family-support page where three family members share the subscription.
 */
export default function Upgrade() {
  useEffect(() => {
    const search = window.location.search;
    window.location.replace(`/family-support${search ? `?${search.slice(1)}` : ""}`);
  }, []);
  return (
    <div className="min-h-screen grid place-items-center">
      <Loader2 className="w-6 h-6 text-primary animate-spin" />
    </div>
  );
}
