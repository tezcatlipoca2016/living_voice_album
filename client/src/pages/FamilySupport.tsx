import { useState } from "react";
import { Link } from "wouter";
import { toast } from "sonner";
import { useAuth } from "@/_core/hooks/useAuth";
import { trpc } from "@/lib/trpc";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import {
  FamilyMemberFields,
  type FamilyMemberDraft,
} from "@/components/FamilyMemberFields";
import {
  absoluteInviteUrl,
  copyText,
  familySupportContinuePath,
  inviteEmailDraft,
} from "@/lib/familyInvite";
import {
  FAMILY_SPONSOR_COUNT,
  FAMILY_SUBSCRIPTION_MONTHLY_CENTS,
  FAMILY_SUPPORT_ENTRY_ALLOWANCE,
  familyMemberDisplayName,
  formatShareCents,
  validateFamilyMember,
} from "@shared/familySupport";
import {
  ArrowRight,
  BookHeart,
  CheckCircle2,
  ChevronDown,
  Copy,
  Eye,
  Loader2,
  Mail,
  PencilLine,
  Send,
  UsersRound,
  XCircle,
} from "lucide-react";

type Sponsor = {
  id: number;
  firstName: string;
  lastName: string;
  secondLastName: string | null;
  age: number;
  email: string;
  status: "invited" | "confirmed" | "declined";
  shareCents: number;
  invitePath: string;
};

const statusStyle: Record<Sponsor["status"], string> = {
  confirmed: "bg-emerald-50 text-emerald-700 border-emerald-200",
  invited: "bg-amber-50 text-amber-700 border-amber-200",
  declined: "bg-rose-50 text-rose-700 border-rose-200",
};

function sponsorDraft(sponsor: Sponsor): FamilyMemberDraft {
  return {
    firstName: sponsor.firstName,
    lastName: sponsor.lastName,
    secondLastName: sponsor.secondLastName ?? "",
    age: String(sponsor.age),
    email: sponsor.email,
  };
}

export default function FamilySupport() {
  const { user, loading } = useAuth();
  const utils = trpc.useUtils();
  const statusQuery = trpc.familySupport.status.useQuery(undefined, {
    enabled: Boolean(user),
  });
  const recheck = trpc.familySupport.recheckActivation.useMutation({
    onSuccess: () => {
      void utils.familySupport.status.invalidate();
      void utils.auth.trialStatus.invalidate();
    },
  });
  const sendEmail = trpc.familySupport.sendInviteEmail.useMutation();
  const updateInvite = trpc.familySupport.updateInvite.useMutation({
    onSuccess: () => {
      void utils.familySupport.status.invalidate();
      void utils.auth.trialStatus.invalidate();
    },
  });
  const [editingId, setEditingId] = useState<number | null>(null);
  const [editDraft, setEditDraft] = useState<FamilyMemberDraft | null>(null);
  const [editError, setEditError] = useState<{ field: any; message: string } | null>(null);
  const [showPrice, setShowPrice] = useState(false);
  const continuePath = familySupportContinuePath(window.location.search);

  if (loading) {
    return (
      <div className="min-h-screen grid place-items-center">
        <Loader2 className="w-6 h-6 text-primary animate-spin" />
      </div>
    );
  }
  if (!user) {
    window.location.replace("/login?mode=signup");
    return null;
  }

  const data = statusQuery.data;
  const summary = data?.summary;
  const ownerName =
    user.firstName || user.name?.split(" ")[0] || "your family member";
  const monthly = formatShareCents(FAMILY_SUBSCRIPTION_MONTHLY_CENTS);

  const handleCopy = async (sponsor: Sponsor) => {
    const ok = await copyText(absoluteInviteUrl(sponsor.invitePath));
    ok
      ? toast.success(`Invite link for ${sponsor.firstName} copied.`)
      : toast.error("Couldn't copy the link. Open your email app instead.");
  };
  const handleSend = async (sponsor: Sponsor) => {
    try {
      const result = await sendEmail.mutateAsync({ sponsorId: sponsor.id });
      if (result.emailResult === "sent") {
        toast.success(`Invitation emailed to ${sponsor.email}.`);
        void utils.familySupport.status.invalidate();
      } else {
        toast.error(
          "Email sending isn't switched on yet. Use Open email or copy the link."
        );
      }
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not send the email.");
    }
  };
  const startEdit = (sponsor: Sponsor) => {
    setEditingId(sponsor.id);
    setEditDraft(sponsorDraft(sponsor));
    setEditError(null);
  };
  const saveEdit = async (sponsor: Sponsor) => {
    if (!editDraft) return;
    const valid = validateFamilyMember(
      { ...editDraft, email: editDraft.email },
      { requireEmail: true }
    );
    if (!valid.ok) {
      setEditError(valid.error);
      return;
    }
    try {
      const result = await updateInvite.mutateAsync({
        sponsorId: sponsor.id,
        ...editDraft,
      });
      setEditingId(null);
      setEditDraft(null);
      toast.success(
        result.emailResult === "sent"
          ? "Family member updated and invited by email."
          : "Family member updated. Share the new link with them."
      );
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not update this family member.");
    }
  };

  return (
    <div className="min-h-screen bg-gradient-to-b from-background via-secondary/15 to-background px-4 py-10">
      <div className="max-w-3xl mx-auto">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <Link href="/" className="flex items-center gap-2">
            <BookHeart className="w-6 h-6 text-primary" />
            <span className="font-display text-lg font-semibold">Living Voice Album</span>
          </Link>
          <Link
            href={continuePath}
            className="text-sm text-muted-foreground hover:text-foreground"
          >
            Skip for now →
          </Link>
        </div>

        <Card className="mt-8 p-6 md:p-9 rounded-3xl border-2 border-border shadow-lg">
          <p className="text-xs uppercase tracking-[0.2em] text-primary font-semibold">
            Family-supported account
          </p>
          <h1 className="font-display text-3xl md:text-4xl font-semibold mt-3">
            {summary?.ready
              ? `Thank you, ${ownerName}. Your family is supporting you.`
              : `Welcome, ${ownerName}. Invite your three family members`}
          </h1>
          <p className="text-muted-foreground leading-7 mt-4">
            Living Voice Album has no paid packages. Instead, three family members
            share your monthly subscription. Send each person their private link.
            When all {FAMILY_SPONSOR_COUNT} say yes, your account is supported and
            unlocks {FAMILY_SUPPORT_ENTRY_ALLOWANCE} story entries. Until then you
            can already save your first 10 stories.
          </p>

          <div className="mt-6 rounded-2xl border border-border/70 bg-secondary/25 p-5">
            <button
              type="button"
              onClick={() => setShowPrice(value => !value)}
              aria-expanded={showPrice}
              className="w-full flex items-center justify-between gap-3 text-left min-h-11"
            >
              <span className="font-medium">Your family shared subscription</span>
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
                {monthly} a month in total, split equally between {FAMILY_SPONSOR_COUNT}{" "}
                family members at {formatShareCents(Math.round(FAMILY_SUBSCRIPTION_MONTHLY_CENTS / FAMILY_SPONSOR_COUNT))}{" "}
                each. No card is charged on this site yet; each family member confirms
                their share through their link.
              </p>
            )}
          </div>

          <div className="mt-6 flex items-center gap-3">
            <UsersRound className="w-5 h-5 text-primary" aria-hidden="true" />
            <div className="flex-1">
              <p className="text-sm font-medium" role="status">
                {summary
                  ? `${summary.confirmed} of ${summary.total} family members confirmed`
                  : "Checking your family members…"}
              </p>
              <div className="mt-2 h-2 rounded-full bg-secondary overflow-hidden">
                <div
                  className="h-full rounded-full bg-primary transition-all"
                  style={{
                    width: `${((summary?.confirmed ?? 0) / FAMILY_SPONSOR_COUNT) * 100}%`,
                  }}
                />
              </div>
            </div>
            <Button
              variant="ghost"
              size="sm"
              onClick={() => recheck.mutate()}
              disabled={recheck.isPending}
            >
              {recheck.isPending ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                "Refresh"
              )}
            </Button>
          </div>

          <div className="mt-6 space-y-4">
            {statusQuery.isLoading && (
              <div className="py-10 text-center text-muted-foreground">
                <Loader2 className="w-5 h-5 animate-spin inline mr-2" />
                Loading your family members…
              </div>
            )}
            {statusQuery.isError && (
              <p className="text-sm text-destructive">
                We couldn't load your family members. Check your connection and try again.
              </p>
            )}
            {data?.sponsors.map(sponsor => {
              const editing = editingId === sponsor.id && editDraft;
              return (
                <div
                  key={sponsor.id}
                  className="rounded-2xl border border-border bg-background/90 p-5"
                >
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <p className="font-medium">
                        {familyMemberDisplayName(sponsor)}
                      </p>
                      <p className="text-sm text-muted-foreground">
                        {sponsor.age} years old · {sponsor.email}
                      </p>
                    </div>
                    <span
                      className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-medium capitalize ${statusStyle[sponsor.status]}`}
                    >
                      {sponsor.status === "confirmed" && <CheckCircle2 className="w-3.5 h-3.5" />}
                      {sponsor.status === "declined" && <XCircle className="w-3.5 h-3.5" />}
                      {sponsor.status === "invited" ? "Waiting for answer" : sponsor.status}
                    </span>
                  </div>

                  {sponsor.status === "declined" && (
                    <p className="mt-3 text-sm text-muted-foreground">
                      {sponsor.firstName} can't share this time. Add another family
                      member so you still have three.
                    </p>
                  )}

                  {!editing ? (
                    <div className="mt-4 flex flex-wrap gap-2">
                      <Button size="sm" onClick={() => handleCopy(sponsor)}>
                        <Copy className="w-4 h-4 mr-1.5" />
                        Copy invite link
                      </Button>
                      <Button size="sm" variant="outline" asChild>
                        <a
                          href={
                            inviteEmailDraft({
                              inviteeFirstName: sponsor.firstName,
                              inviteeEmail: sponsor.email,
                              sponsorFirstName: ownerName,
                              shareCents: sponsor.shareCents,
                              invitePath: sponsor.invitePath,
                            }).mailto
                          }
                        >
                          <Mail className="w-4 h-4 mr-1.5" />
                          Open email
                        </a>
                      </Button>
                      {data.emailDeliveryConfigured && sponsor.status !== "confirmed" && (
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => handleSend(sponsor)}
                          disabled={sendEmail.isPending}
                        >
                          <Send className="w-4 h-4 mr-1.5" />
                          Send by email
                        </Button>
                      )}
                      {sponsor.status !== "confirmed" && (
                        <Button
                          size="sm"
                          variant="ghost"
                          onClick={() => startEdit(sponsor)}
                        >
                          <PencilLine className="w-4 h-4 mr-1.5" />
                          {sponsor.status === "declined" ? "Replace" : "Edit"}
                        </Button>
                      )}
                      {sponsor.inviteEmailSentAt && sponsor.status === "invited" && (
                        <span className="self-center text-xs text-muted-foreground">
                          Invite emailed
                        </span>
                      )}
                    </div>
                  ) : (
                    <div className="mt-4 rounded-xl border border-border/70 bg-secondary/20 p-4">
                      <FamilyMemberFields
                        idPrefix={`edit-${sponsor.id}`}
                        value={editDraft!}
                        onChange={draft => {
                          setEditDraft(draft);
                          setEditError(null);
                        }}
                        error={editError}
                        disabled={updateInvite.isPending}
                      />
                      <div className="mt-3 flex gap-2">
                        <Button
                          size="sm"
                          onClick={() => saveEdit(sponsor)}
                          disabled={updateInvite.isPending}
                        >
                          {updateInvite.isPending ? (
                            <Loader2 className="w-4 h-4 animate-spin mr-1.5" />
                          ) : null}
                          Save and get new link
                        </Button>
                        <Button
                          size="sm"
                          variant="ghost"
                          onClick={() => {
                            setEditingId(null);
                            setEditDraft(null);
                          }}
                        >
                          Cancel
                        </Button>
                      </div>
                      <p className="text-xs text-muted-foreground mt-2">
                        Saving creates a fresh private link. The old link stops working.
                      </p>
                    </div>
                  )}
                </div>
              );
            })}
          </div>

          {summary?.ready && (
            <div className="mt-6 rounded-2xl border border-emerald-200 bg-emerald-50 p-5 text-sm text-emerald-900">
              All three family members have confirmed. Your family-supported account is
              active with {FAMILY_SUPPORT_ENTRY_ALLOWANCE} story entries. Sign out and back
              in if your entry count still shows the old number.
            </div>
          )}

          <Button
            size="lg"
            className="w-full h-12 rounded-xl mt-8"
            onClick={() => {
              window.location.href = continuePath;
            }}
          >
            Continue to upload a photo
            <ArrowRight className="ml-2 w-4 h-4" />
          </Button>
          <p className="text-xs text-muted-foreground text-center mt-3">
            You can come back to this page any time from your dashboard.
          </p>
        </Card>
      </div>
    </div>
  );
}
