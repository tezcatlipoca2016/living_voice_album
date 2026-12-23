import { useState } from "react";
import { useRoute } from "wouter";
import { trpc } from "@/lib/trpc";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { formatShareCents } from "@shared/familySupport";
import {
  BookHeart,
  CheckCircle2,
  ChevronDown,
  Eye,
  Heart,
  Loader2,
  LockKeyhole,
  XCircle,
} from "lucide-react";

export default function SponsorInvite() {
  const [, params] = useRoute("/sponsor/:token");
  const token = params?.token || "";
  const inviteQuery = trpc.familySupport.publicInvite.useQuery(
    { token },
    { enabled: token.length >= 10, retry: false }
  );
  const respond = trpc.familySupport.respond.useMutation({
    onSuccess: () => {
      void inviteQuery.refetch();
    },
  });
  const [showPrice, setShowPrice] = useState(false);

  if (inviteQuery.isLoading) {
    return (
      <div className="min-h-screen bg-secondary/20 flex items-center justify-center">
        <Loader2 className="w-8 h-8 animate-spin text-primary" />
      </div>
    );
  }
  if (inviteQuery.isError || !inviteQuery.data) {
    return (
      <div className="min-h-screen bg-secondary/20 flex items-center justify-center p-6">
        <Card className="max-w-md p-8 text-center">
          <LockKeyhole className="w-10 h-10 text-primary/60 mx-auto mb-4" />
          <h1 className="font-display text-2xl font-semibold">
            This invitation link is unavailable
          </h1>
          <p className="mt-3 text-sm text-muted-foreground">
            The link may have been replaced or copied incorrectly. Please ask
            the family member who invited you to send a new one.
          </p>
        </Card>
      </div>
    );
  }

  const invite = inviteQuery.data;
  const share = formatShareCents(invite.shareCents);
  const result = respond.data;

  return (
    <div className="min-h-screen bg-gradient-to-b from-background via-secondary/15 to-background px-4 py-12">
      <div className="max-w-xl mx-auto">
        <div className="flex items-center justify-center gap-2 mb-8">
          <BookHeart className="w-7 h-7 text-primary" />
          <span className="font-display text-xl font-semibold">
            Living Voice Album
          </span>
        </div>
        <Card className="p-7 md:p-10 rounded-3xl border-2 border-border shadow-lg">
          {invite.status === "confirmed" ? (
            <div className="text-center">
              <CheckCircle2 className="w-12 h-12 text-emerald-600 mx-auto" />
              <h1 className="font-display text-3xl font-semibold mt-4">
                Thank you, {invite.inviteeFirstName}!
              </h1>
              <p className="text-muted-foreground leading-7 mt-3">
                You've agreed to share {invite.sponsorFirstName}'s family album
                subscription. Your family member will be in touch when it's time
                to set up payment.
              </p>
            </div>
          ) : invite.status === "declined" ? (
            <div className="text-center">
              <XCircle className="w-12 h-12 text-rose-500 mx-auto" />
              <h1 className="font-display text-3xl font-semibold mt-4">
                Thank you for letting {invite.sponsorFirstName} know
              </h1>
              <p className="text-muted-foreground leading-7 mt-3">
                {invite.sponsorFirstName} will ask another family member instead.
                Changed your mind?
              </p>
              <Button
                className="mt-6 h-11"
                onClick={() => respond.mutate({ token, response: "confirmed" })}
                disabled={respond.isPending}
              >
                {respond.isPending ? <Loader2 className="w-4 h-4 animate-spin mr-2" /> : null}
                Actually, I'll help
              </Button>
            </div>
          ) : (
            <>
              <p className="text-xs uppercase tracking-[0.2em] text-primary font-semibold text-center">
                A family invitation
              </p>
              <h1 className="font-display text-3xl md:text-4xl font-semibold mt-3 text-center leading-tight">
                {invite.inviteeFirstName}, {invite.sponsorFirstName} would like
                your help
              </h1>
              <p className="text-muted-foreground leading-7 mt-5">
                {invite.sponsorFirstName} is preserving family photos and voice
                stories in Living Voice Album. The subscription is shared by three
                family members, and you are one of them. Would you agree to cover
                your equal share of the monthly subscription?
              </p>
              <div className="mt-6 rounded-2xl border border-border/70 bg-secondary/25 p-5">
                <button
                  type="button"
                  onClick={() => setShowPrice(value => !value)}
                  aria-expanded={showPrice}
                  className="w-full flex items-center justify-between gap-3 text-left min-h-11"
                >
                  <span className="font-medium">Your share of the subscription</span>
                  <span className="flex items-center gap-2 text-sm text-primary">
                    {showPrice ? "Hide price" : "Show price"}
                    {showPrice ? (
                      <Eye className="w-4 h-4" aria-hidden="true" />
                    ) : (
                      <ChevronDown className="w-4 h-4" aria-hidden="true" />
                    )}
                  </span>
                </button>
                {showPrice && (
                  <p className="text-sm text-muted-foreground mt-3">
                    {share} a month, your equal share of the family plan. Nothing
                    is charged on this page today; saying yes tells{" "}
                    {invite.sponsorFirstName} you're ready to share.
                  </p>
                )}
              </div>
              {respond.isError && (
                <p role="alert" className="mt-4 text-sm text-destructive">
                  {respond.error.message}. Please try again.
                </p>
              )}
              <div className="mt-7 grid gap-3 sm:grid-cols-2">
                <Button
                  size="lg"
                  className="h-12 rounded-xl"
                  onClick={() => respond.mutate({ token, response: "confirmed" })}
                  disabled={respond.isPending}
                >
                  {respond.isPending && respond.variables?.response === "confirmed" ? (
                    <Loader2 className="w-5 h-5 animate-spin mr-2" />
                  ) : (
                    <Heart className="w-5 h-5 mr-2" />
                  )}
                  Yes, I'll share
                </Button>
                <Button
                  size="lg"
                  variant="outline"
                  className="h-12 rounded-xl"
                  onClick={() => respond.mutate({ token, response: "declined" })}
                  disabled={respond.isPending}
                >
                  I can't right now
                </Button>
              </div>
            </>
          )}
          {result && result.accountActivated && invite.status !== "confirmed" && (
            <p className="mt-4 text-sm text-emerald-700 text-center">
              {invite.sponsorFirstName}'s album is now fully supported.
            </p>
          )}
        </Card>
        <p className="text-xs text-muted-foreground text-center mt-6">
          This is a private family link. Please don't forward it.
        </p>
      </div>
    </div>
  );
}
