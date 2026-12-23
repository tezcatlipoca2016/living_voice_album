import { useState } from "react";
import { trpc } from "@/lib/trpc";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card } from "@/components/ui/card";
import {
  BookHeart,
  Clock3,
  Loader2,
  LogIn,
  Mail,
  ShieldCheck,
  UserPlus,
} from "lucide-react";
import { Link } from "wouter";
import { toast } from "sonner";
import { dashboardAfterLogin } from "@/lib/photoEntryNavigation";

type Mode = "signup" | "signin" | "admin";

export default function Login() {
  const [mode, setMode] = useState<Mode>("signup");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [adminUsername, setAdminUsername] = useState("");
  const [adminPassword, setAdminPassword] = useState("");
  const goToDashboard = (message: string) => {
    const destination = dashboardAfterLogin(window.location.search);
    toast.success(message);
    window.setTimeout(() => {
      window.location.href = destination;
    }, 300);
  };
  const register = trpc.auth.register.useMutation({
    onSuccess: () => goToDashboard("Your 10 free story entries are ready."),
    onError: error => toast.error(error.message),
  });
  const passwordLogin = trpc.auth.passwordLogin.useMutation({
    onSuccess: () => goToDashboard("Welcome back to your family legacy."),
    onError: error => toast.error(error.message),
  });
  const adminLogin = trpc.auth.adminLogin.useMutation({
    onSuccess: () => goToDashboard("Welcome back, Admin."),
    onError: error => toast.error(error.message),
  });
  const pending =
    register.isPending || passwordLogin.isPending || adminLogin.isPending;
  const submitTrial = (event: React.FormEvent) => {
    event.preventDefault();
    if (!email.trim() || !password) {
      toast.error("Enter your email and password.");
      return;
    }
    if (mode === "signup") register.mutate({ email: email.trim(), password });
    else passwordLogin.mutate({ email: email.trim(), password });
  };
  const submitAdmin = (event: React.FormEvent) => {
    event.preventDefault();
    adminLogin.mutate({ username: adminUsername, password: adminPassword });
  };

  return (
    <div className="min-h-screen flex items-center justify-center bg-gradient-to-br from-background via-secondary/20 to-background px-4 py-10">
      <div className="w-full max-w-md">
        <div className="flex flex-col items-center mb-8">
          <Link href="/" className="flex items-center gap-2.5 mb-2">
            <BookHeart className="w-8 h-8 text-primary" />
            <span className="font-display text-2xl font-semibold text-foreground">
              Living Voice Album
            </span>
          </Link>
          <p className="text-sm text-muted-foreground">
            Private access for your family legacy
          </p>
        </div>
        <Card className="p-7 md:p-8 rounded-2xl border-2 border-border shadow-lg">
          <div className="flex rounded-xl bg-secondary/40 p-1 mb-6">
            <button
              type="button"
              onClick={() => setMode("signup")}
              className={`flex-1 rounded-lg px-3 py-2 text-sm font-medium transition-colors ${mode === "signup" ? "bg-background shadow-sm text-foreground" : "text-muted-foreground"}`}
            >
              Start free access
            </button>
            <button
              type="button"
              onClick={() => setMode("signin")}
              className={`flex-1 rounded-lg px-3 py-2 text-sm font-medium transition-colors ${mode === "signin" ? "bg-background shadow-sm text-foreground" : "text-muted-foreground"}`}
            >
              Sign in
            </button>
          </div>
          {mode !== "admin" ? (
            <>
              <div className="text-center mb-6">
                {mode === "signup" ? (
                  <>
                    <div className="w-11 h-11 rounded-xl bg-primary/10 text-primary grid place-items-center mx-auto">
                      <Clock3 className="w-5 h-5" />
                    </div>
                    <h1 className="font-display text-2xl font-semibold mt-3">
                      Try your first 10 stories free
                    </h1>
                    <p className="text-sm text-muted-foreground mt-2">
                      No payment details are needed while you test the complete
                      family experience.
                    </p>
                  </>
                ) : (
                  <>
                    <h1 className="font-display text-2xl font-semibold">
                      Welcome back
                    </h1>
                    <p className="text-sm text-muted-foreground mt-2">
                      Sign in to continue preserving your family stories.
                    </p>
                  </>
                )}
              </div>
              <form onSubmit={submitTrial} className="space-y-4">
                <div>
                  <Label htmlFor="email">Email address</Label>
                  <div className="relative mt-1">
                    <Mail className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
                    <Input
                      id="email"
                      type="email"
                      value={email}
                      onChange={event => setEmail(event.target.value)}
                      placeholder="you@example.com"
                      autoComplete="email"
                      className="h-12 pl-10 rounded-xl"
                    />
                  </div>
                </div>
                <div>
                  <Label htmlFor="password">Create a password</Label>
                  <Input
                    id="password"
                    type="password"
                    value={password}
                    onChange={event => setPassword(event.target.value)}
                    placeholder="At least 8 characters"
                    autoComplete={
                      mode === "signup" ? "new-password" : "current-password"
                    }
                    className="mt-1 h-12 rounded-xl"
                    minLength={8}
                  />
                </div>
                <Button
                  type="submit"
                  size="lg"
                  className="h-12 w-full rounded-xl"
                  disabled={pending}
                >
                  {pending ? (
                    <>
                      <Loader2 className="w-5 h-5 mr-2 animate-spin" />
                      Please wait…
                    </>
                  ) : mode === "signup" ? (
                    <>
                      <UserPlus className="w-5 h-5 mr-2" />
                      Start My 10 Free Entries
                    </>
                  ) : (
                    <>
                      <LogIn className="w-5 h-5 mr-2" />
                      Sign In
                    </>
                  )}
                </Button>
              </form>
              <div className="mt-5 flex gap-2 rounded-xl bg-secondary/35 p-3 text-xs text-muted-foreground">
                <ShieldCheck className="w-4 h-4 text-primary shrink-0" />
                <p>
                  Your recordings, photos, and family memories stay private.
                  Upgrade only when you have used all 10 free story entries.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setMode("admin")}
                className="w-full mt-5 text-xs text-muted-foreground hover:text-foreground transition-colors"
              >
                Admin testing login
              </button>
            </>
          ) : (
            <>
              <div className="text-center mb-6">
                <h1 className="font-display text-2xl font-semibold">
                  Admin testing access
                </h1>
                <p className="text-sm text-muted-foreground mt-2">
                  Use the existing administrator credentials.
                </p>
              </div>
              <form onSubmit={submitAdmin} className="space-y-4">
                <div>
                  <Label htmlFor="admin-username">Username</Label>
                  <Input
                    id="admin-username"
                    value={adminUsername}
                    onChange={event => setAdminUsername(event.target.value)}
                    placeholder="admin"
                    className="mt-1 h-12 rounded-xl"
                  />
                </div>
                <div>
                  <Label htmlFor="admin-password">Password</Label>
                  <Input
                    id="admin-password"
                    type="password"
                    value={adminPassword}
                    onChange={event => setAdminPassword(event.target.value)}
                    placeholder="••••••"
                    className="mt-1 h-12 rounded-xl"
                  />
                </div>
                <Button
                  type="submit"
                  size="lg"
                  className="h-12 w-full rounded-xl"
                  disabled={pending}
                >
                  {pending ? (
                    <Loader2 className="w-5 h-5 mr-2 animate-spin" />
                  ) : (
                    <LogIn className="w-5 h-5 mr-2" />
                  )}
                  Sign in as Admin
                </Button>
              </form>
              <p className="text-center text-xs text-muted-foreground mt-5">
                Test credentials: <code className="text-primary">admin</code> /{" "}
                <code className="text-primary">admin</code>
              </p>
              <button
                type="button"
                onClick={() => setMode("signup")}
                className="w-full mt-5 text-xs text-muted-foreground hover:text-foreground transition-colors"
              >
                Back to client entry access
              </button>
            </>
          )}
        </Card>
        <p className="text-center text-sm text-muted-foreground mt-6">
          <Link href="/" className="hover:text-foreground transition-colors">
            ← Back to home
          </Link>
        </p>
      </div>
    </div>
  );
}
