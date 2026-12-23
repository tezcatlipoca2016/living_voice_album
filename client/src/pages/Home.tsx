import { PublicLayout } from "@/components/PublicLayout";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import {
  BookHeart,
  Mic,
  Camera,
  Printer,
  ArrowRight,
  Quote,
  QrCode,
  Heart,
  Clock,
} from "lucide-react";
import { Link } from "wouter";
import { useState, useEffect, useCallback } from "react";
import { PHOTO_ENTRY_PATH } from "@/lib/photoEntryNavigation";

const heroSlides = [
  {
    image: "/manus-storage/hero-book-open_686fe705.jpg",
    caption:
      "A premium hardcover book — each page a memory, each QR code a voice.",
  },
  {
    image: "/manus-storage/hero-qr-scan_6d799491.jpg",
    caption:
      "Scan the page with any phone and hear the story behind the photo.",
  },
  {
    image: "/manus-storage/hero-book-stack_e907e9ce.jpg",
    caption:
      "Beautifully crafted, gold-foil stamped, and shipped to your door.",
  },
];

function HeroSlideshow() {
  const [current, setCurrent] = useState(0);
  const [isPaused, setIsPaused] = useState(false);

  const next = useCallback(() => {
    setCurrent(prev => (prev + 1) % heroSlides.length);
  }, []);

  const prev = useCallback(() => {
    setCurrent(prev => (prev - 1 + heroSlides.length) % heroSlides.length);
  }, []);

  useEffect(() => {
    if (isPaused) return;
    const timer = setInterval(next, 5000);
    return () => clearInterval(timer);
  }, [next, isPaused]);

  return (
    <div
      className="relative w-full aspect-[16/10] md:aspect-[16/9] rounded-2xl overflow-hidden shadow-2xl"
      onMouseEnter={() => setIsPaused(true)}
      onMouseLeave={() => setIsPaused(false)}
    >
      {heroSlides.map((slide, idx) => (
        <div
          key={idx}
          className="absolute inset-0 transition-opacity duration-700 ease-out"
          style={{ opacity: idx === current ? 1 : 0 }}
        >
          <img
            src={slide.image}
            alt={slide.caption}
            className="w-full h-full object-cover"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-black/50 via-transparent to-transparent" />
          <div className="absolute bottom-0 left-0 right-0 p-6 md:p-8">
            <p className="text-white text-sm md:text-lg font-medium leading-snug max-w-lg drop-shadow-lg">
              {slide.caption}
            </p>
          </div>
        </div>
      ))}

      {/* Navigation arrows */}
      <button
        onClick={prev}
        className="absolute left-3 top-1/2 -translate-y-1/2 w-10 h-10 rounded-full bg-white/20 backdrop-blur-sm hover:bg-white/30 transition-all flex items-center justify-center text-white"
        aria-label="Previous slide"
      >
        <svg
          width="16"
          height="16"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
        >
          <path d="M15 18l-6-6 6-6" />
        </svg>
      </button>
      <button
        onClick={next}
        className="absolute right-3 top-1/2 -translate-y-1/2 w-10 h-10 rounded-full bg-white/20 backdrop-blur-sm hover:bg-white/30 transition-all flex items-center justify-center text-white"
        aria-label="Next slide"
      >
        <svg
          width="16"
          height="16"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
        >
          <path d="M9 18l6-6-6-6" />
        </svg>
      </button>

      {/* Navigation dots */}
      <div className="absolute bottom-3 right-4 flex gap-2">
        {heroSlides.map((_, idx) => (
          <button
            key={idx}
            onClick={() => setCurrent(idx)}
            className={`h-2 rounded-full transition-all duration-300 ${
              idx === current
                ? "w-8 bg-white"
                : "w-2 bg-white/50 hover:bg-white/70"
            }`}
            aria-label={`Go to slide ${idx + 1}`}
          />
        ))}
      </div>
    </div>
  );
}

export default function Home() {
  return (
    <PublicLayout>
      {/* ─── Hero Section with Slideshow ─── */}
      <section className="relative overflow-hidden">
        <div className="absolute inset-0 bg-gradient-to-b from-accent/40 via-background to-background" />
        <div className="absolute inset-0 bg-paper-texture opacity-60" />

        <div className="container relative py-16 md:py-24">
          <div className="grid lg:grid-cols-2 gap-12 lg:gap-16 items-center">
            {/* Left: Text content */}
            <div className="flex flex-col gap-6 text-center lg:text-left">
              {/* Ornamental top accent */}
              <div className="flex items-center justify-center lg:justify-start gap-4 mb-2">
                <div className="h-px w-12 bg-primary/30" />
                <BookHeart className="w-5 h-5 text-primary/60" />
                <div className="h-px w-12 bg-primary/30" />
              </div>

              <h1 className="font-display text-4xl sm:text-5xl md:text-6xl font-semibold leading-[1.1] tracking-tight text-foreground">
                Upload a photo.
                <br />
                <span className="text-gradient-heritage italic">
                  Tell its story.
                </span>
                <br />
                Keep it together.
              </h1>

              <p className="text-lg md:text-xl text-muted-foreground leading-relaxed max-w-xl mx-auto lg:mx-0 font-light">
                Start with one family photo, then speak or type the memory
                behind it. Friendly questions help the stories come back — no
                book title or interview setup needed. Sign in to save your
                photos and stories privately, ready for a family book you can
                read, hear, and share.
              </p>

              <div className="flex flex-col sm:flex-row items-center justify-center lg:justify-start gap-4 mt-2">
                <Button
                  asChild
                  size="lg"
                  className="text-base px-8 py-6 h-auto rounded-full shadow-lg hover:shadow-xl transition-all"
                >
                  <Link href={PHOTO_ENTRY_PATH}>
                    <Camera className="mr-2 w-5 h-5" />
                    Upload a Photo
                    <ArrowRight className="ml-2 w-4 h-4" />
                  </Link>
                </Button>
                <Button
                  asChild
                  variant="ghost"
                  size="lg"
                  className="text-base px-8 py-6 h-auto rounded-full"
                >
                  <Link href="/how-it-works">See How It Works</Link>
                </Button>
              </div>
            </div>

            {/* Right: Visual slideshow */}
            <div className="relative">
              <HeroSlideshow />
            </div>
          </div>
        </div>

        {/* Decorative bottom wave */}
        <div className="relative h-16 bg-gradient-to-b from-transparent to-secondary/20">
          <svg
            className="absolute bottom-0 w-full h-full"
            viewBox="0 0 1440 64"
            preserveAspectRatio="none"
            fill="none"
          >
            <path
              d="M0,32 C360,64 720,0 1080,32 C1260,48 1380,40 1440,32 L1440,64 L0,64 Z"
              fill="currentColor"
              className="text-secondary/20"
            />
          </svg>
        </div>
      </section>

      {/* ─── Problem & Solution ─── */}
      <section className="py-20 md:py-28">
        <div className="container">
          <div className="grid md:grid-cols-2 gap-12 lg:gap-20 items-start">
            {/* Problem */}
            <div className="flex flex-col gap-6">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-full bg-muted/60 flex items-center justify-center">
                  <Clock className="w-5 h-5 text-muted-foreground" />
                </div>
                <span className="text-xs uppercase tracking-[0.2em] text-muted-foreground font-semibold">
                  The Problem
                </span>
              </div>
              <blockquote className="font-display text-2xl md:text-3xl leading-relaxed text-foreground/90 italic font-medium">
                <Quote className="w-8 h-8 text-primary/20 mb-3" />
                We hold onto old photographs, but we lose the sound of the
                voices, the laughter, and the exact stories behind them when our
                elders pass away.
              </blockquote>
            </div>

            {/* Solution */}
            <div className="flex flex-col gap-6">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-full bg-primary/10 flex items-center justify-center">
                  <Heart className="w-5 h-5 text-primary" />
                </div>
                <span className="text-xs uppercase tracking-[0.2em] text-primary font-semibold">
                  The Solution
                </span>
              </div>
              <p className="font-display text-2xl md:text-3xl leading-relaxed text-foreground/90 font-medium">
                A bridge between the tactile magic of a physical photo album and
                permanent, high-fidelity digital audio hosting.
              </p>
              <div className="flex items-center gap-3 mt-2">
                <QrCode className="w-5 h-5 text-primary/60" />
                <p className="text-sm text-muted-foreground">
                  Each page carries a QR code linking to the recorded story
                  behind the photo.
                </p>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* ─── How It Works (3-Step Summary) ─── */}
      <section className="py-20 md:py-28 bg-secondary/20">
        <div className="container">
          <div className="text-center mb-16">
            <span className="text-xs uppercase tracking-[0.2em] text-muted-foreground font-semibold">
              How It Works
            </span>
            <h2 className="font-display text-3xl md:text-4xl lg:text-5xl font-semibold mt-3 text-foreground">
              One photo. A story only you can tell.
            </h2>
          </div>

          <div className="grid md:grid-cols-3 gap-8 lg:gap-12">
            {[
              {
                icon: Camera,
                step: "01",
                title: "Upload a Photo",
                description:
                  "Choose a family photo, old or new. No need to name a book or prepare a question first.",
              },
              {
                icon: Mic,
                step: "02",
                title: "Tell Its Story",
                description:
                  "Keep the photo in view while you speak or type. Optional questions about who, where, and what happened help you remember.",
              },
              {
                icon: Printer,
                step: "03",
                title: "Keep It Together",
                description:
                  "Save the photo and its story in your private family book. Read it together or make a printed keepsake with QR-linked voices.",
              },
            ].map((item, idx) => (
              <Card
                key={idx}
                className="relative p-8 lg:p-10 border-border/40 bg-card/60 backdrop-blur-sm hover:shadow-lg transition-all duration-300 rounded-2xl"
              >
                <div className="absolute top-6 right-6 font-display text-5xl font-light text-primary/15">
                  {item.step}
                </div>
                <div className="flex items-center justify-center w-14 h-14 rounded-2xl bg-primary/8 border border-primary/12 mb-6">
                  <item.icon className="w-6 h-6 text-primary" />
                </div>
                <h3 className="font-display text-2xl font-semibold text-foreground mb-3">
                  {item.title}
                </h3>
                <p className="text-base text-muted-foreground leading-relaxed">
                  {item.description}
                </p>
              </Card>
            ))}
          </div>

          <div className="text-center mt-12">
            <Button
              asChild
              size="lg"
              className="text-base px-8 py-6 h-auto rounded-full shadow-lg hover:shadow-xl transition-all"
            >
              <Link href={PHOTO_ENTRY_PATH}>
                Upload a Photo
                <ArrowRight className="ml-2 w-4 h-4" />
              </Link>
            </Button>
          </div>
        </div>
      </section>

      {/* ─── Emotional Closing Section ─── */}
      <section className="py-24 md:py-32">
        <div className="container">
          <div className="max-w-3xl mx-auto text-center">
            <div className="heritage-divider mb-8">
              <BookHeart className="w-6 h-6 text-primary/40" />
            </div>
            <h2 className="font-display text-3xl md:text-4xl lg:text-5xl font-semibold text-foreground leading-tight">
              Some voices should never fade.
            </h2>
            <p className="mt-6 text-lg text-muted-foreground leading-relaxed font-light">
              Every family has stories worth preserving. The laughter of a
              grandmother, the wisdom of a grandfather, the moments that shaped
              generations. Living Voice Album ensures those voices endure — not
              just in photographs, but in their own words, in their own voice,
              forever.
            </p>
            <div className="mt-10">
              <Button
                asChild
                size="lg"
                className="text-base px-8 py-6 h-auto rounded-full shadow-lg hover:shadow-xl transition-all"
              >
                <Link href={PHOTO_ENTRY_PATH}>
                  Upload a Photo
                  <ArrowRight className="ml-2 w-4 h-4" />
                </Link>
              </Button>
            </div>
          </div>
        </div>
      </section>
    </PublicLayout>
  );
}
