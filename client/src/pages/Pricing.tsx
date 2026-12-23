import { useState } from "react";
import { PublicLayout } from "@/components/PublicLayout";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import {
  Check,
  BookHeart,
  Mic,
  QrCode,
  Printer,
  Cloud,
  ArrowRight,
  Shield,
  Sparkles,
  UsersRound,
  ChevronDown,
  Eye,
} from "lucide-react";
import { Link } from "wouter";
import { useAuth } from "@/_core/hooks/useAuth";
import {
  FAMILY_SPONSOR_COUNT,
  FAMILY_SPONSOR_SHARE_CENTS,
  FAMILY_SUBSCRIPTION_MONTHLY_CENTS,
  FAMILY_SUPPORT_ENTRY_ALLOWANCE,
  formatShareCents,
} from "@shared/familySupport";

const bundleFeatures = [
  { icon: Mic, text: "Access to the simplified Recording Web App (1 Year)" },
  { icon: QrCode, text: "Up to 50 Custom Audio/Video Chapters mapped to QR codes" },
  { icon: BookHeart, text: "Premium Hardcover Printed Photo Album" },
  { icon: Printer, text: "Programmatic Global Drop-Shipping Included" },
  { icon: Cloud, text: "1 Year of High-Fidelity Cloud Hosting Included" },
];

/** Prices stay hidden until a family taps the plan name. */
function PriceReveal({
  name,
  reveal,
  hiddenLabel = "Tap to see the price",
}: {
  name: React.ReactNode;
  reveal: React.ReactNode;
  hiddenLabel?: string;
}) {
  const [open, setOpen] = useState(false);
  return (
    <div className="mt-5">
      <button
        type="button"
        onClick={() => setOpen(value => !value)}
        aria-expanded={open}
        className="w-full min-h-11 flex items-center justify-between gap-3 text-left rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
      >
        <span className="font-display text-3xl font-semibold">{name}</span>
        <span className="flex items-center gap-2 text-sm text-primary shrink-0">
          {open ? "Hide price" : hiddenLabel}
          {open ? <Eye className="w-4 h-4" aria-hidden="true" /> : <ChevronDown className="w-4 h-4" aria-hidden="true" />}
        </span>
      </button>
      {open && <div className="mt-2">{reveal}</div>}
    </div>
  );
}

export default function Pricing() {
  const { user } = useAuth();
  const entryPath = user ? "/dashboard" : "/login?mode=signup";
  const share = formatShareCents(FAMILY_SPONSOR_SHARE_CENTS);
  const monthly = formatShareCents(FAMILY_SUBSCRIPTION_MONTHLY_CENTS);

  return (
    <PublicLayout>
      <section className="py-20 md:py-28 bg-secondary/20">
        <div className="container max-w-4xl text-center">
          <div className="flex items-center justify-center gap-4 mb-6">
            <div className="h-px w-12 bg-primary/30" />
            <Sparkles className="w-5 h-5 text-primary/60" />
            <div className="h-px w-12 bg-primary/30" />
          </div>
          <h1 className="font-display text-4xl md:text-5xl lg:text-6xl font-semibold text-foreground leading-tight">
            Paid for by your family
          </h1>
          <p className="mt-6 text-lg md:text-xl text-muted-foreground leading-relaxed font-light">
            Living Voice Album has no charged packages. Create your account, then
            invite three family members who share your monthly subscription. You can
            start saving stories right away.
          </p>
        </div>
      </section>

      <section className="py-16 bg-secondary/10">
        <div className="container max-w-5xl">
          <div className="grid md:grid-cols-2 gap-6">
            <Card className="p-8 rounded-3xl border-border/70">
              <p className="text-xs uppercase tracking-[0.15em] text-primary font-semibold">
                Start today
              </p>
              <PriceReveal
                name="First 10 Stories"
                reveal={
                  <p className="text-muted-foreground text-sm">
                    No charge. These stories are available while your family members
                    confirm their shares.
                  </p>
                }
              />
              <p className="text-sm text-muted-foreground mt-4 leading-relaxed">
                Upload photos, record voices, or write memories right after you
                create your account. There is no time limit.
              </p>
              <Button asChild variant="outline" className="mt-7 w-full">
                <Link href={entryPath}>Start My Account</Link>
              </Button>
            </Card>

            <Card className="p-8 rounded-3xl border-primary/30 shadow-lg relative overflow-hidden">
              <div className="absolute top-0 right-0 bg-primary text-primary-foreground text-xs font-semibold px-4 py-2 rounded-bl-xl">
                Shared by {FAMILY_SPONSOR_COUNT} family members
              </div>
              <p className="text-xs uppercase tracking-[0.15em] text-primary font-semibold">
                Subscription
              </p>
              <PriceReveal
                name="Family Shared Plan"
                reveal={
                  <div className="text-sm text-muted-foreground space-y-1">
                    <p className="font-display text-4xl text-foreground">
                      {monthly}
                      <span className="text-base font-normal text-muted-foreground"> / month total</span>
                    </p>
                    <p>
                      {share} per family member, each month. No card is charged on this
                      site yet; each family member confirms their share through a
                      private link.
                    </p>
                  </div>
                }
              />
              <p className="text-sm text-muted-foreground mt-4 leading-relaxed">
                When all {FAMILY_SPONSOR_COUNT} family members say yes, you unlock{" "}
                {FAMILY_SUPPORT_ENTRY_ALLOWANCE} total story entries for a single family
                book, plus transcripts, AI story tools, layouts, private sharing, and
                export.
              </p>
              <Button asChild className="mt-7 w-full">
                <Link href={entryPath}>
                  Invite My Family <ArrowRight className="ml-2 w-4 h-4" />
                </Link>
              </Button>
            </Card>
          </div>
        </div>
      </section>

      <section className="py-20 md:py-28">
        <div className="container max-w-3xl">
          <Card className="relative overflow-hidden border-primary/20 shadow-xl rounded-3xl">
            <div className="h-1.5 bg-gradient-to-r from-primary/60 via-primary to-primary/60" />
            <div className="p-8 md:p-12">
              <div className="text-center mb-10">
                <div className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full bg-primary/8 border border-primary/15 mb-6">
                  <Sparkles className="w-3.5 h-3.5 text-primary" />
                  <span className="text-xs uppercase tracking-[0.15em] text-primary font-semibold">
                    Complete Package
                  </span>
                </div>
                <PriceReveal
                  name="The Heritage Bundle"
                  reveal={
                    <p className="text-sm text-muted-foreground max-w-md mx-auto">
                      The printed hardcover album is ordered from inside your book, and
                      its price is shown at that step.
                    </p>
                  }
                />
                <p className="mt-3 text-sm text-muted-foreground">
                  One-time purchase, printed when your book is ready.
                </p>
              </div>
              <div className="heritage-divider my-8">
                <BookHeart className="w-5 h-5 text-primary/30" />
              </div>
              <div className="flex flex-col gap-5">
                {bundleFeatures.map((feature, idx) => (
                  <div key={idx} className="flex items-start gap-4">
                    <div className="flex items-center justify-center w-10 h-10 rounded-xl bg-primary/8 border border-primary/12 shrink-0">
                      <feature.icon className="w-5 h-5 text-primary" />
                    </div>
                    <div className="flex items-center gap-3 pt-1.5">
                      <Check className="w-5 h-5 text-primary shrink-0" />
                      <span className="text-base text-foreground leading-snug">
                        {feature.text}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
              <div className="mt-10">
                <Button
                  asChild
                  size="lg"
                  className="w-full text-base py-6 h-auto rounded-2xl shadow-lg hover:shadow-xl transition-all"
                >
                  <Link href={entryPath}>
                    Start Recording
                    <ArrowRight className="ml-2 w-4 h-4" />
                  </Link>
                </Button>
              </div>
            </div>
          </Card>

          <div className="mt-10 max-w-2xl mx-auto">
            <div className="rounded-2xl border border-border/50 bg-secondary/20 p-6 md:p-8">
              <div className="flex items-start gap-4">
                <div className="flex items-center justify-center w-10 h-10 rounded-xl bg-muted/60 shrink-0">
                  <Shield className="w-5 h-5 text-muted-foreground" />
                </div>
                <div>
                  <p className="text-sm text-muted-foreground leading-relaxed">
                    <strong className="text-foreground font-semibold">Hosting:</strong>{" "}
                    QR codes inside your printed family book stay active while your
                    family-supported subscription is active.
                  </p>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      <section className="py-16 md:py-20 bg-secondary/20">
        <div className="container max-w-3xl">
          <div className="grid md:grid-cols-3 gap-8">
            {[
              {
                title: "No Paid Packages",
                text: "There's nothing to buy up front. Your account is supported by three family members who each share the monthly subscription.",
              },
              {
                title: "Private & Secure",
                text: "Each family has private, secure access to its own recording portal. Sponsor links only show a first name and the share.",
              },
              {
                title: "Built to Last",
                text: "Premium hardcover binding, high-resolution printing, and cloud hosting for every recording.",
              },
            ].map((item, idx) => (
              <div key={idx} className="flex flex-col gap-3">
                <h3 className="font-display text-xl font-semibold text-foreground flex items-center gap-2">
                  {idx === 0 && <UsersRound className="w-5 h-5 text-primary" />}
                  {item.title}
                </h3>
                <p className="text-sm text-muted-foreground leading-relaxed">{item.text}</p>
              </div>
            ))}
          </div>
        </div>
      </section>
    </PublicLayout>
  );
}
