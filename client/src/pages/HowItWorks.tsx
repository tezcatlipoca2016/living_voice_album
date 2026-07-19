import { PublicLayout } from "@/components/PublicLayout";
import { Button } from "@/components/ui/button";
import {
  Mic,
  Camera,
  Printer,
  QrCode,
  Cloud,
  BookOpen,
  ArrowRight,
  Monitor,
  Volume2,
  Package,
} from "lucide-react";
import { Link } from "wouter";

export default function HowItWorks() {
  return (
    <PublicLayout>
      {/* Hero */}
      <section className="py-20 md:py-28 bg-secondary/20">
        <div className="container max-w-4xl text-center">
          <div className="flex items-center justify-center gap-4 mb-6">
            <div className="h-px w-12 bg-primary/30" />
            <BookOpen className="w-5 h-5 text-primary/60" />
            <div className="h-px w-12 bg-primary/30" />
          </div>
          <h1 className="font-display text-4xl md:text-5xl lg:text-6xl font-semibold text-foreground leading-tight">
            How It Works
          </h1>
          <p className="mt-6 text-lg md:text-xl text-muted-foreground leading-relaxed font-light">
            From the first recorded story to the finished book on your coffee
            table, the journey is simple, guided, and deeply meaningful.
          </p>
        </div>
      </section>

      {/* Steps */}
      <section className="py-20 md:py-28">
        <div className="container max-w-5xl">
          <div className="flex flex-col gap-20 md:gap-28">
            {/* Step 1: Record */}
            <div className="grid md:grid-cols-2 gap-12 items-center">
              <div className="flex flex-col gap-5">
                <div className="flex items-center gap-4">
                  <div className="flex items-center justify-center w-14 h-14 rounded-2xl bg-primary/8 border border-primary/12">
                    <Mic className="w-6 h-6 text-primary" />
                  </div>
                  <span className="font-display text-5xl font-light text-primary/20">
                    01
                  </span>
                </div>
                <h2 className="font-display text-3xl md:text-4xl font-semibold text-foreground">
                  Record
                </h2>
                <p className="text-base md:text-lg text-muted-foreground leading-relaxed">
                  Grandparents log into our simple, senior-friendly recording
                  portal. The interface is designed with high contrast, massive
                  text, and single-action focus points to prevent confusion.
                </p>
                <p className="text-base md:text-lg text-muted-foreground leading-relaxed">
                  A curated carousel of guided prompt cards helps them share
                  stories naturally — from childhood memories to life lessons.
                  Each prompt features a large, unmistakable button: "Press to
                  Start Talking."
                </p>
                <div className="flex items-center gap-3 mt-2">
                  <Monitor className="w-5 h-5 text-primary/50" />
                  <span className="text-sm text-muted-foreground">
                    Works in any web browser — no app to install
                  </span>
                </div>
              </div>
              <div className="relative">
                <div className="rounded-2xl border border-border/40 bg-card/60 backdrop-blur-sm p-8 shadow-sm">
                  <div className="flex flex-col gap-4">
                    <div className="flex items-center justify-between">
                      <span className="text-xs uppercase tracking-[0.15em] text-muted-foreground font-semibold">
                        Prompt 1 of 20
                      </span>
                      <span className="text-xs text-primary font-medium">
                        Childhood
                      </span>
                    </div>
                    <p className="font-display text-2xl text-foreground leading-snug">
                      "What is your earliest childhood memory?"
                    </p>
                    <div className="mt-4 flex items-center justify-center">
                      <div className="flex items-center justify-center w-24 h-24 rounded-full bg-primary shadow-lg">
                        <Volume2 className="w-10 h-10 text-primary-foreground" />
                      </div>
                    </div>
                    <p className="text-center text-sm font-medium text-primary mt-2">
                      Press to Start Talking
                    </p>
                  </div>
                </div>
              </div>
            </div>

            {/* Step 2: Upload */}
            <div className="grid md:grid-cols-2 gap-12 items-center md:[&>*:first-child]:order-2">
              <div className="relative md:order-2">
                <div className="rounded-2xl border border-border/40 bg-card/60 backdrop-blur-sm p-8 shadow-sm">
                  <div className="grid grid-cols-2 gap-4">
                    {[
                      { label: "Photo Uploaded", status: "complete" },
                      { label: "Audio Recorded", status: "complete" },
                      { label: "Photo Uploaded", status: "complete" },
                      { label: "Audio Missing", status: "incomplete" },
                    ].map((slot, i) => (
                      <div
                        key={i}
                        className={`rounded-xl p-4 border ${
                          slot.status === "complete"
                            ? "border-primary/20 bg-primary/5"
                            : "border-muted-foreground/20 bg-muted/30"
                        }`}
                      >
                        <div className="flex items-center gap-2 mb-2">
                          {slot.status === "complete" ? (
                            <span className="w-5 h-5 rounded-full bg-primary flex items-center justify-center text-primary-foreground text-xs">
                              ✓
                            </span>
                          ) : (
                            <span className="w-5 h-5 rounded-full border-2 border-muted-foreground/40 flex items-center justify-center text-muted-foreground text-xs">
                              !
                            </span>
                          )}
                          <span className="text-xs font-medium text-foreground">
                            Slot {i + 1}
                          </span>
                        </div>
                        <p className="text-xs text-muted-foreground">
                          {slot.label}
                        </p>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
              <div className="flex flex-col gap-5 md:order-1">
                <div className="flex items-center gap-4">
                  <div className="flex items-center justify-center w-14 h-14 rounded-2xl bg-primary/8 border border-primary/12">
                    <Camera className="w-6 h-6 text-primary" />
                  </div>
                  <span className="font-display text-5xl font-light text-primary/20">
                    02
                  </span>
                </div>
                <h2 className="font-display text-3xl md:text-4xl font-semibold text-foreground">
                  Upload
                </h2>
                <p className="text-base md:text-lg text-muted-foreground leading-relaxed">
                  Family members upload corresponding historic or recent photos
                  for each chapter. The media status tracker shows a clean grid
                  of which pages are complete and which still need attention.
                </p>
                <p className="text-base md:text-lg text-muted-foreground leading-relaxed">
                  Each slot displays whether a photo has been uploaded and
                  whether audio has been recorded. Missing elements prompt a
                  clear "Record Now" action — no guesswork, no confusion.
                </p>
              </div>
            </div>

            {/* Step 3: Print & Ship */}
            <div className="grid md:grid-cols-2 gap-12 items-center">
              <div className="flex flex-col gap-5">
                <div className="flex items-center gap-4">
                  <div className="flex items-center justify-center w-14 h-14 rounded-2xl bg-primary/8 border border-primary/12">
                    <Printer className="w-6 h-6 text-primary" />
                  </div>
                  <span className="font-display text-5xl font-light text-primary/20">
                    03
                  </span>
                </div>
                <h2 className="font-display text-3xl md:text-4xl font-semibold text-foreground">
                  Print & Ship
                </h2>
                <p className="text-base md:text-lg text-muted-foreground leading-relaxed">
                  We dynamically generate a premium hardcover book with
                  integrated QR codes and drop-ship it directly to your home.
                  Each QR code is printed alongside the matching photo, creating
                  a seamless bridge between the physical page and the digital
                  recording.
                </p>
                <div className="flex items-center gap-3 mt-2">
                  <Package className="w-5 h-5 text-primary/50" />
                  <span className="text-sm text-muted-foreground">
                    Programmatic global drop-shipping included
                  </span>
                </div>
              </div>
              <div className="relative">
                <div className="rounded-2xl border border-border/40 bg-card/60 backdrop-blur-sm p-8 shadow-sm flex flex-col items-center gap-4">
                  <div className="w-32 h-32 rounded-xl bg-white border-2 border-border/60 p-3 flex items-center justify-center">
                    <QrCode className="w-full h-full text-foreground" />
                  </div>
                  <p className="text-sm text-muted-foreground text-center">
                    Each page carries a unique QR code linking to the recorded story
                  </p>
                  <div className="flex items-center gap-2">
                    <Cloud className="w-4 h-4 text-primary/50" />
                    <span className="text-xs text-muted-foreground">
                      High-fidelity cloud hosting — active forever
                    </span>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* CTA */}
      <section className="py-20 md:py-28 bg-secondary/20">
        <div className="container max-w-3xl text-center">
          <h2 className="font-display text-3xl md:text-4xl font-semibold text-foreground">
            Ready to begin?
          </h2>
          <p className="mt-4 text-lg text-muted-foreground font-light">
            Start preserving your family's voices today.
          </p>
          <div className="mt-8">
            <Button asChild size="lg" className="text-base px-8 py-6 h-auto rounded-full shadow-lg hover:shadow-xl transition-all">
              <Link href="/pricing">
                Start Your Family Legacy
                <ArrowRight className="ml-2 w-4 h-4" />
              </Link>
            </Button>
          </div>
        </div>
      </section>
    </PublicLayout>
  );
}
