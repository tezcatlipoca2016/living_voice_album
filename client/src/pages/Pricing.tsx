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
} from "lucide-react";
import { Link } from "wouter";
import { useAuth } from "@/_core/hooks/useAuth";

const bundleFeatures = [
  {
    icon: Mic,
    text: "Access to the simplified Recording Web App (1 Year)",
  },
  {
    icon: QrCode,
    text: "Up to 50 Custom Audio/Video Chapters mapped to QR codes",
  },
  {
    icon: BookHeart,
    text: "Premium Hardcover Printed Photo Album",
  },
  {
    icon: Printer,
    text: "Programmatic Global Drop-Shipping Included",
  },
  {
    icon: Cloud,
    text: "1 Year of High-Fidelity Cloud Hosting Included",
  },
];

export default function Pricing() {
  const { user } = useAuth();

  const entryPath = user ? "/dashboard" : "/login?mode=signup";

  return (
    <PublicLayout>
      {/* Hero */}
      <section className="py-20 md:py-28 bg-secondary/20">
        <div className="container max-w-4xl text-center">
          <div className="flex items-center justify-center gap-4 mb-6">
            <div className="h-px w-12 bg-primary/30" />
            <Sparkles className="w-5 h-5 text-primary/60" />
            <div className="h-px w-12 bg-primary/30" />
          </div>
          <h1 className="font-display text-4xl md:text-5xl lg:text-6xl font-semibold text-foreground leading-tight">
            Pricing & Packages
          </h1>
          <p className="mt-6 text-lg md:text-xl text-muted-foreground leading-relaxed font-light">
            Begin with ten free story entries, grow your family archive with a
            flexible 50-entry plan, and print when your legacy book is ready.
          </p>
        </div>
      </section>

      {/* Entry-based starting plans */}
      <section className="py-16 bg-secondary/10">
        <div className="container max-w-5xl">
          <div className="grid md:grid-cols-2 gap-6">
            <Card className="p-8 rounded-3xl border-border/70">
              <p className="text-xs uppercase tracking-[0.15em] text-primary font-semibold">
                Test the experience
              </p>
              <h2 className="font-display text-3xl font-semibold mt-3">
                10 Free Story Entries
              </h2>
              <p className="font-display text-5xl mt-5">$0</p>
              <p className="text-sm text-muted-foreground mt-4 leading-relaxed">
                Record ten audio or video stories, or add ten written memories.
                There is no time limit and no payment detail during testing.
              </p>
              <Button asChild variant="outline" className="mt-7 w-full">
                <Link href={entryPath}>Start Free Access</Link>
              </Button>
            </Card>
            <Card className="p-8 rounded-3xl border-primary/30 shadow-lg relative overflow-hidden">
              <div className="absolute top-0 right-0 bg-primary text-primary-foreground text-xs font-semibold px-4 py-2 rounded-bl-xl">
                Best for building your book
              </div>
              <p className="text-xs uppercase tracking-[0.15em] text-primary font-semibold">
                Entry activation
              </p>
              <h2 className="font-display text-3xl font-semibold mt-3">
                50-Entry Legacy Plan
              </h2>
              <p className="font-display text-5xl mt-5">$50</p>
              <p className="text-sm text-muted-foreground mt-4 leading-relaxed">
                Includes 50 total story entries for a single family book, plus
                transcripts, AI story tools, layouts, private sharing, and
                export.
              </p>
              <Button
                className="mt-7 w-full"
                onClick={() => {
                  window.location.href = user ? "/upgrade" : "/login";
                }}
              >
                Activate 50 Entries <ArrowRight className="ml-2 w-4 h-4" />
              </Button>
            </Card>
          </div>
        </div>
      </section>

      {/* Heritage Bundle */}
      <section className="py-20 md:py-28">
        <div className="container max-w-3xl">
          <Card className="relative overflow-hidden border-primary/20 shadow-xl rounded-3xl">
            {/* Top accent bar */}
            <div className="h-1.5 bg-gradient-to-r from-primary/60 via-primary to-primary/60" />

            <div className="p-8 md:p-12">
              {/* Header */}
              <div className="text-center mb-10">
                <div className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full bg-primary/8 border border-primary/15 mb-6">
                  <Sparkles className="w-3.5 h-3.5 text-primary" />
                  <span className="text-xs uppercase tracking-[0.15em] text-primary font-semibold">
                    Complete Package
                  </span>
                </div>
                <h2 className="font-display text-3xl md:text-4xl font-semibold text-foreground">
                  The Heritage Bundle
                </h2>
                <div className="mt-6 flex items-baseline justify-center gap-2">
                  <span className="font-display text-6xl md:text-7xl font-semibold text-foreground">
                    $299
                  </span>
                  <span className="text-lg text-muted-foreground font-light">
                    .00
                  </span>
                </div>
                <p className="mt-3 text-sm text-muted-foreground">
                  One-time payment. Everything included.
                </p>
              </div>

              {/* Divider */}
              <div className="heritage-divider my-8">
                <BookHeart className="w-5 h-5 text-primary/30" />
              </div>

              {/* Features */}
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

              {/* CTA */}
              <div className="mt-10">
                <Button
                  asChild
                  size="lg"
                  className="w-full text-base py-6 h-auto rounded-2xl shadow-lg hover:shadow-xl transition-all"
                >
                  <Link href={entryPath}>
                    Select This Package & Start Recording
                    <ArrowRight className="ml-2 w-4 h-4" />
                  </Link>
                </Button>
              </div>
            </div>
          </Card>

          {/* Hosting Note */}
          <div className="mt-10 max-w-2xl mx-auto">
            <div className="rounded-2xl border border-border/50 bg-secondary/20 p-6 md:p-8">
              <div className="flex items-start gap-4">
                <div className="flex items-center justify-center w-10 h-10 rounded-xl bg-muted/60 shrink-0">
                  <Shield className="w-5 h-5 text-muted-foreground" />
                </div>
                <div>
                  <p className="text-sm text-muted-foreground leading-relaxed">
                    <strong className="text-foreground font-semibold">
                      After Year 1:
                    </strong>{" "}
                    a micro-hosting subscription of{" "}
                    <strong className="text-foreground font-semibold">
                      $1.99/month
                    </strong>{" "}
                    ensures that the QR codes inside your physical family book
                    remain active and functional forever.
                  </p>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* FAQ-style reassurance */}
      <section className="py-16 md:py-20 bg-secondary/20">
        <div className="container max-w-3xl">
          <div className="grid md:grid-cols-3 gap-8">
            {[
              {
                title: "No Hidden Fees",
                text: "The Heritage Bundle includes everything upfront. The only ongoing cost is the optional $1.99/month hosting after year one.",
              },
              {
                title: "Private & Secure",
                text: "Each family has private, secure access to their own recording portal and all uploaded media.",
              },
              {
                title: "Built to Last",
                text: "Premium hardcover binding, high-resolution printing, and permanent cloud hosting for every recording.",
              },
            ].map((item, idx) => (
              <div key={idx} className="flex flex-col gap-3">
                <h3 className="font-display text-xl font-semibold text-foreground">
                  {item.title}
                </h3>
                <p className="text-sm text-muted-foreground leading-relaxed">
                  {item.text}
                </p>
              </div>
            ))}
          </div>
        </div>
      </section>
    </PublicLayout>
  );
}
