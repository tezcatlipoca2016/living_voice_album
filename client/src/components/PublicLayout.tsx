import { useAuth } from "@/_core/hooks/useAuth";
import { getLoginPath } from "@/const";
import { Button } from "@/components/ui/button";
import { BookHeart, LogOut, Menu, X } from "lucide-react";
import { useState } from "react";
import { Link, useLocation, useSearch } from "wouter";

const navLinks = [
  { label: "Home", path: "/" },
  { label: "How It Works", path: "/how-it-works" },
  { label: "Pricing", path: "/pricing" },
];

export function PublicLayout({ children }: { children: React.ReactNode }) {
  const [mobileOpen, setMobileOpen] = useState(false);
  const { user, logout } = useAuth();
  const [location] = useLocation();
  const loginPath = getLoginPath(useSearch());

  return (
    <div className="min-h-screen flex flex-col bg-paper-texture">
      {/* Header */}
      <header className="sticky top-0 z-50 bg-background/85 backdrop-blur-md border-b border-border/60">
        <div className="container flex items-center justify-between h-20">
          {/* Logo */}
          <Link href="/" className="flex items-center gap-3 group">
            <div className="flex items-center justify-center w-11 h-11 rounded-full bg-primary/8 border border-primary/15 transition-all group-hover:bg-primary/12">
              <BookHeart className="w-5 h-5 text-primary" />
            </div>
            <div className="flex flex-col">
              <span className="font-display text-xl font-semibold tracking-tight text-foreground leading-none">
                Living Voice
              </span>
              <span className="text-[10px] uppercase tracking-[0.2em] text-muted-foreground mt-0.5">
                Album
              </span>
            </div>
          </Link>

          {/* Desktop Nav */}
          <nav className="hidden md:flex items-center gap-1">
            {navLinks.map(link => (
              <Link
                key={link.path}
                href={link.path}
                className={`px-4 py-2 text-sm font-medium rounded-lg transition-all ${
                  location === link.path
                    ? "text-primary bg-primary/8"
                    : "text-muted-foreground hover:text-foreground hover:bg-accent/50"
                }`}
              >
                {link.label}
              </Link>
            ))}
          </nav>

          {/* Desktop Auth */}
          <div className="hidden md:flex items-center gap-3">
            {user ? (
              <>
                <Button asChild variant="ghost" className="text-sm font-medium">
                  <Link href="/dashboard">My Dashboard</Link>
                </Button>
                <Button
                  variant="ghost"
                  size="icon"
                  onClick={logout}
                  className="text-muted-foreground hover:text-foreground"
                  aria-label="Sign out"
                >
                  <LogOut className="w-4 h-4" />
                </Button>
              </>
            ) : (
              <>
                <Button asChild variant="ghost" className="text-sm font-medium">
                  <Link href={loginPath}>Sign In</Link>
                </Button>
                <Button asChild className="text-sm font-medium">
                  <Link href="/pricing">Start Your Family Legacy</Link>
                </Button>
              </>
            )}
          </div>

          {/* Mobile toggle */}
          <button
            className="md:hidden flex items-center justify-center w-10 h-10 rounded-lg hover:bg-accent/50 transition-colors"
            onClick={() => setMobileOpen(!mobileOpen)}
            aria-label="Toggle menu"
          >
            {mobileOpen ? (
              <X className="w-5 h-5" />
            ) : (
              <Menu className="w-5 h-5" />
            )}
          </button>
        </div>

        {/* Mobile Nav */}
        {mobileOpen && (
          <div className="md:hidden border-t border-border/60 bg-background">
            <div className="container py-4 flex flex-col gap-1">
              {navLinks.map(link => (
                <Link
                  key={link.path}
                  href={link.path}
                  onClick={() => setMobileOpen(false)}
                  className={`px-4 py-3 text-base font-medium rounded-lg transition-all ${
                    location === link.path
                      ? "text-primary bg-primary/8"
                      : "text-foreground hover:bg-accent/50"
                  }`}
                >
                  {link.label}
                </Link>
              ))}
              <div className="h-px bg-border/60 my-2" />
              {user ? (
                <>
                  <Link
                    href="/dashboard"
                    onClick={() => setMobileOpen(false)}
                    className="px-4 py-3 text-base font-medium rounded-lg text-foreground hover:bg-accent/50"
                  >
                    My Dashboard
                  </Link>
                  <Button
                    variant="ghost"
                    onClick={() => {
                      logout();
                      setMobileOpen(false);
                    }}
                    className="justify-start px-4"
                  >
                    <LogOut className="w-4 h-4 mr-2" />
                    Sign Out
                  </Button>
                </>
              ) : (
                <>
                  <Button
                    asChild
                    variant="ghost"
                    className="justify-start px-4"
                  >
                    <Link href={loginPath} onClick={() => setMobileOpen(false)}>
                      Sign In
                    </Link>
                  </Button>
                  <Button asChild className="mt-1">
                    <Link href="/pricing" onClick={() => setMobileOpen(false)}>
                      Start Your Family Legacy
                    </Link>
                  </Button>
                </>
              )}
            </div>
          </div>
        )}
      </header>

      {/* Main content */}
      <main className="flex-1">{children}</main>

      {/* Footer */}
      <footer className="border-t border-border/60 bg-secondary/30">
        <div className="container py-12">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
            <div className="flex flex-col gap-3">
              <div className="flex items-center gap-3">
                <div className="flex items-center justify-center w-10 h-10 rounded-full bg-primary/8 border border-primary/15">
                  <BookHeart className="w-4 h-4 text-primary" />
                </div>
                <span className="font-display text-lg font-semibold text-foreground">
                  Living Voice Album
                </span>
              </div>
              <p className="text-sm text-muted-foreground leading-relaxed max-w-xs">
                A bridge between the tactile magic of a physical photo album and
                permanent, high-fidelity digital audio hosting.
              </p>
            </div>

            <div className="flex flex-col gap-3">
              <h4 className="text-xs uppercase tracking-[0.15em] text-muted-foreground font-semibold">
                Explore
              </h4>
              {navLinks.map(link => (
                <Link
                  key={link.path}
                  href={link.path}
                  className="text-sm text-foreground/80 hover:text-primary transition-colors"
                >
                  {link.label}
                </Link>
              ))}
            </div>

            <div className="flex flex-col gap-3">
              <h4 className="text-xs uppercase tracking-[0.15em] text-muted-foreground font-semibold">
                The Heritage Bundle
              </h4>
              <p className="text-sm text-foreground/80 leading-relaxed">
                Premium hardcover photo album with up to 50 custom audio/video
                chapters, global drop-shipping, and one year of cloud hosting.
              </p>
              <Link
                href="/pricing"
                className="text-sm text-primary font-medium hover:underline"
              >
                View pricing &rarr;
              </Link>
            </div>
          </div>

          <div className="mt-10 pt-6 border-t border-border/40 flex flex-col sm:flex-row items-center justify-between gap-3">
            <p className="text-xs text-muted-foreground">
              &copy; {new Date().getFullYear()} Living Voice Album. Preserving
              family voices, one page at a time.
            </p>
            <p className="text-xs text-muted-foreground">
              Crafted with care for families everywhere.
            </p>
          </div>
        </div>
      </footer>
    </div>
  );
}
