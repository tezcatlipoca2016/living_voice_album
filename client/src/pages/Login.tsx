import { useState } from "react";
import { trpc } from "@/lib/trpc";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card } from "@/components/ui/card";
import { BookHeart, Loader2, LogIn } from "lucide-react";
import { Link } from "wouter";
import { toast } from "sonner";

export default function Login() {
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");

  const adminLoginMutation = trpc.auth.adminLogin.useMutation({
    onSuccess: () => {
      toast.success("Welcome back, Admin!");
      // Small delay to let cookie settle, then redirect
      setTimeout(() => {
        window.location.href = "/dashboard";
      }, 300);
    },
    onError: (err) => {
      toast.error(err.message || "Login failed");
    },
  });

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!username || !password) {
      toast.error("Please enter both username and password");
      return;
    }
    adminLoginMutation.mutate({ username, password });
  };

  return (
    <div className="min-h-screen flex items-center justify-center bg-gradient-to-br from-background via-secondary/20 to-background px-4">
      <div className="w-full max-w-md">
        {/* Logo */}
        <div className="flex flex-col items-center mb-8">
          <Link href="/" className="flex items-center gap-2.5 mb-2">
            <BookHeart className="w-8 h-8 text-primary" />
            <span className="font-display text-2xl font-semibold text-foreground">
              Living Voice Album
            </span>
          </Link>
          <p className="text-sm text-muted-foreground">
            Sign in to your family legacy portal
          </p>
        </div>

        <Card className="p-8 rounded-2xl border-2 border-border shadow-lg">
          <form onSubmit={handleSubmit} className="flex flex-col gap-5">
            <div className="flex flex-col gap-2">
              <Label htmlFor="username" className="text-sm font-semibold">
                Username
              </Label>
              <Input
                id="username"
                type="text"
                value={username}
                onChange={e => setUsername(e.target.value)}
                placeholder="admin"
                className="text-base h-12 rounded-xl"
                autoComplete="username"
              />
            </div>

            <div className="flex flex-col gap-2">
              <Label htmlFor="password" className="text-sm font-semibold">
                Password
              </Label>
              <Input
                id="password"
                type="password"
                value={password}
                onChange={e => setPassword(e.target.value)}
                placeholder="••••••"
                className="text-base h-12 rounded-xl"
                autoComplete="current-password"
              />
            </div>

            <Button
              type="submit"
              disabled={adminLoginMutation.isPending}
              className="h-12 rounded-xl text-base font-semibold"
              size="lg"
            >
              {adminLoginMutation.isPending ? (
                <>
                  <Loader2 className="w-5 h-5 mr-2 animate-spin" />
                  Signing in...
                </>
              ) : (
                <>
                  <LogIn className="w-5 h-5 mr-2" />
                  Sign In
                </>
              )}
            </Button>
          </form>

          {/* Test credentials hint */}
          <div className="mt-6 pt-6 border-t border-border/40">
            <div className="rounded-xl bg-primary/5 border border-primary/10 p-4">
              <p className="text-xs text-muted-foreground text-center">
                <span className="font-semibold text-foreground">Test credentials:</span>
                <br />
                Username: <code className="font-mono text-primary">admin</code>
                {"  ·  "}
                Password: <code className="font-mono text-primary">admin</code>
              </p>
            </div>
          </div>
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
