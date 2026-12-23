import { useEffect, useRef, useState } from "react";
import { useAuth } from "@/_core/hooks/useAuth";
import { trpc } from "@/lib/trpc";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card } from "@/components/ui/card";
import {
  BookHeart,
  Eye,
  EyeOff,
  Loader2,
  LogIn,
  Mail,
  ShieldCheck,
  UserPlus,
} from "lucide-react";
import { Link } from "wouter";
import { toast } from "sonner";
import {
  emptyFamilyDraft,
  FamilyMemberFields,
  validateOwnerDraft,
  validateSponsorDrafts,
  type FamilyMemberDraft,
} from "@/components/FamilyMemberFields";
import { FAMILY_SPONSOR_COUNT, type FamilyMemberField } from "@shared/familySupport";
import { UsersRound } from "lucide-react";
import {
  dashboardAfterLogin,
  isPhotoEntry,
  PHOTO_LOGIN_PATH,
} from "@/lib/photoEntryNavigation";
import {
  confirmLoginSession,
  initialLoginMode,
  isExistingEmailError,
  loginErrorMessage,
  LoginSessionError,
  type LoginMode,
} from "@/lib/loginFlow";

type Phase =
  | "idle"
  | "submitting"
  | "verifying"
  | "session-problem"
  | "navigating";

export default function Login() {
  const { user, loading } = useAuth();
  const utils = trpc.useUtils();
  const [mode, setMode] = useState<LoginMode>(() =>
    initialLoginMode(window.location.search)
  );
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [adminUsername, setAdminUsername] = useState("");
  const [adminPassword, setAdminPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [ownerDraft, setOwnerDraft] = useState<FamilyMemberDraft>(emptyFamilyDraft);
  const [familyDrafts, setFamilyDrafts] = useState<FamilyMemberDraft[]>(() =>
    Array.from({ length: FAMILY_SPONSOR_COUNT }, emptyFamilyDraft)
  );
  const [ownerError, setOwnerError] = useState<{
    field: FamilyMemberField | "sponsors";
    message: string;
  } | null>(null);
  const [sponsorError, setSponsorError] = useState<{
    index: number;
    field: FamilyMemberField | "sponsors";
    message: string;
  } | null>(null);
  const [phase, setPhase] = useState<Phase>("idle");
  const [error, setError] = useState<string | null>(null);
  const [existingEmail, setExistingEmail] = useState(false);
  const submitLock = useRef(false);
  const expectedUserId = useRef<number | undefined>(undefined);
  const errorRef = useRef<HTMLDivElement>(null);
  const destination = dashboardAfterLogin(window.location.search);
  const photoEntry = isPhotoEntry(window.location.search);
  const busy =
    phase === "submitting" || phase === "verifying" || phase === "navigating";
  const register = trpc.auth.register.useMutation();
  const passwordLogin = trpc.auth.passwordLogin.useMutation();
  const adminLogin = trpc.auth.adminLogin.useMutation();

  useEffect(() => {
    if (
      user &&
      !loading &&
      !submitLock.current &&
      phase === "idle" &&
      !error &&
      expectedUserId.current === undefined
    ) {
      window.location.replace(destination);
    }
  }, [user, loading, destination, phase, error]);
  useEffect(() => {
    if (error) errorRef.current?.focus();
  }, [error]);

  const clearError = () => {
    setError(null);
    setExistingEmail(false);
    setOwnerError(null);
    setSponsorError(null);
  };
  const focusSignupProblem = (id: string) => {
    window.requestAnimationFrame(() => {
      document.getElementById(id)?.focus();
    });
  };
  const changeMode = (next: LoginMode) => {
    if (submitLock.current) return;
    clearError();
    setShowPassword(false);
    setPhase("idle");
    setMode(next);
  };
  const verifyAndContinue = async () => {
    setPhase("verifying");
    await confirmLoginSession(expectedUserId.current, () =>
      utils.auth.me.fetch(undefined, { staleTime: 0 })
    );
    setPhase("navigating");
    toast.success(
      mode === "signup"
        ? "Your account is ready. Now invite your three family members."
        : "You're signed in."
    );
    // New families share their three family members right after signup; the
    // allowlisted photo destination is carried through as ?start=photo.
    const next =
      mode === "signup"
        ? `/family-support${photoEntry ? "?start=photo" : ""}`
        : destination;
    // A clean navigation also drops private data cached by a previous account.
    window.location.replace(next);
  };
  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    // A synchronous lock also covers double Enter before React paints disabled controls.
    if (submitLock.current || loading) return;
    clearError();
    if (
      mode === "admin"
        ? !adminUsername.trim() || !adminPassword
        : !email.trim() || !password
    ) {
      setError(
        mode === "admin"
          ? "Enter your username and password."
          : "Enter your email and password."
      );
      return;
    }
    if (mode === "signup") {
      const accountEmail = email.trim().toLowerCase();
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(accountEmail)) {
        setError("Enter a valid email address.");
        focusSignupProblem("email");
        return;
      }
      const owner = validateOwnerDraft(accountEmail, ownerDraft);
      if (!owner.ok) {
        setOwnerError(owner.error);
        setError(`Your details: ${owner.error.message}`);
        focusSignupProblem(`owner-${owner.error.field}`);
        return;
      }
      const sponsors = validateSponsorDrafts(accountEmail, familyDrafts);
      if (!sponsors.ok) {
        const index = Math.max(0, sponsors.index);
        setSponsorError({ index, ...sponsors.error });
        setError(`Family member ${index + 1}: ${sponsors.error.message}`);
        focusSignupProblem(`family-${index}-${sponsors.error.field}`);
        return;
      }
    }
    submitLock.current = true;
    setPhase("submitting");
    try {
      // Don't allow an older logged-out query to race the newly issued session.
      await utils.auth.me.cancel();
      const result =
        mode === "admin"
          ? await adminLogin.mutateAsync({
              username: adminUsername.trim(),
              password: adminPassword,
            })
          : mode === "signup"
            ? await register.mutateAsync({
                email: email.trim().toLowerCase(),
                password,
                firstName: ownerDraft.firstName,
                lastName: ownerDraft.lastName,
                secondLastName: ownerDraft.secondLastName || null,
                age: Number(ownerDraft.age),
                familyMembers: familyDrafts.map(member => ({
                  firstName: member.firstName,
                  lastName: member.lastName,
                  secondLastName: member.secondLastName || null,
                  age: member.age,
                  email: member.email,
                })),
              })
            : await passwordLogin.mutateAsync({
                email: email.trim().toLowerCase(),
                password,
              });
      expectedUserId.current = result.user?.id;
      await verifyAndContinue();
    } catch (cause) {
      setPhase(cause instanceof LoginSessionError ? "session-problem" : "idle");
      setExistingEmail(isExistingEmailError(cause));
      setError(
        cause instanceof LoginSessionError
          ? cause.message
          : loginErrorMessage(cause, mode)
      );
      submitLock.current = false;
    }
  };
  const retrySession = async () => {
    if (submitLock.current) return;
    submitLock.current = true;
    setError(null);
    try {
      await utils.auth.me.cancel();
      await verifyAndContinue();
    } catch {
      setPhase("session-problem");
      setError(new LoginSessionError().message);
      submitLock.current = false;
    }
  };

  const checkingExisting =
    loading ||
    (user &&
      phase === "idle" &&
      !error &&
      expectedUserId.current === undefined);
  const passwordId = mode === "admin" ? "admin-password" : "password";
  const passwordValue = mode === "admin" ? adminPassword : password;
  const progress =
    phase === "submitting"
      ? mode === "signup"
        ? "Creating your account…"
        : "Signing you in…"
      : phase === "verifying"
        ? "Checking your sign-in…"
        : "Opening your photos…";

  return (
    <div className="min-h-screen flex items-center justify-center bg-gradient-to-br from-background via-secondary/20 to-background px-4 py-10">
      <div className="w-full max-w-2xl">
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
        <Card className="p-6 md:p-8 rounded-2xl border-2 border-border shadow-lg">
          {checkingExisting ? (
            <div
              role="status"
              className="py-10 text-center text-muted-foreground"
            >
              <Loader2
                className="w-6 h-6 animate-spin mx-auto mb-3"
                aria-hidden="true"
              />
              {user ? "Opening your photos…" : "Checking your sign-in…"}
            </div>
          ) : (
            <>
              {mode !== "admin" && (
                <div
                  role="group"
                  aria-label="Choose sign-in or create account"
                  className="flex rounded-xl bg-secondary/40 p-1 mb-6"
                >
                  {(["signin", "signup"] as const).map(tab => (
                    <button
                      key={tab}
                      type="button"
                      disabled={busy}
                      aria-pressed={mode === tab}
                      onClick={() => changeMode(tab)}
                      className={`flex-1 min-h-11 rounded-lg px-3 py-2 text-sm font-medium transition-colors disabled:opacity-60 ${mode === tab ? "bg-background shadow-sm text-foreground" : "text-muted-foreground"}`}
                    >
                      {tab === "signin" ? "Sign in" : "Create account"}
                    </button>
                  ))}
                </div>
              )}
              <div className="text-center mb-6">
                <h1 className="font-display text-2xl font-semibold">
                  {mode === "signup"
                    ? "Paid for by your family"
                    : mode === "admin"
                      ? "Admin testing access"
                      : "Welcome back"}
                </h1>
                <p className="text-sm text-muted-foreground mt-2">
                  {mode === "admin"
                    ? "Use the existing administrator credentials."
                    : photoEntry
                      ? "Sign in or create a free account. Then upload your photo and tell its story."
                      : mode === "signup"
                        ? "Create your account, then share it with three family members who each cover a small monthly share. No card details needed today."
                        : "Sign in with the email and password you used to create your account."}
                </p>
              </div>
              {error && (
                <div
                  id="login-error"
                  ref={errorRef}
                  role="alert"
                  tabIndex={-1}
                  className="mb-5 rounded-xl border border-destructive/30 bg-destructive/5 p-3 text-sm text-foreground outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                  <p>{error}</p>
                  {existingEmail && (
                    <button
                      type="button"
                      onClick={() => changeMode("signin")}
                      className="mt-2 min-h-11 text-primary underline font-medium"
                    >
                      Sign in with this email
                    </button>
                  )}
                </div>
              )}
              {phase === "session-problem" ? (
                <div className="space-y-3">
                  <Button
                    type="button"
                    className="h-12 w-full rounded-xl"
                    onClick={retrySession}
                  >
                    Check sign-in again
                  </Button>
                  <a
                    className="flex min-h-11 items-center justify-center text-sm text-primary underline"
                    href={photoEntry ? PHOTO_LOGIN_PATH : "/login"}
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    Open sign-in in a new tab
                  </a>
                  <button
                    type="button"
                    onClick={() =>
                      changeMode(mode === "admin" ? "admin" : "signin")
                    }
                    className="min-h-11 w-full text-sm text-muted-foreground underline"
                  >
                    Back to sign in
                  </button>
                  {mode === "signup" && (
                    <p className="text-sm text-muted-foreground">
                      Your account was created. Use Sign in if you need to try
                      again—there's no need to create another account.
                    </p>
                  )}
                </div>
              ) : (
                <form
                  onSubmit={submit}
                  className="space-y-4"
                  aria-busy={busy}
                  aria-describedby={error ? "login-error" : undefined}
                >
                  <div>
                    <Label
                      htmlFor={mode === "admin" ? "admin-username" : "email"}
                    >
                      {mode === "admin" ? "Username" : "Email address"}
                    </Label>
                    <div className="relative mt-1">
                      {mode !== "admin" && (
                        <Mail
                          aria-hidden="true"
                          className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground"
                        />
                      )}
                      <Input
                        id={mode === "admin" ? "admin-username" : "email"}
                        name={mode === "admin" ? "username" : "email"}
                        type={mode === "admin" ? "text" : "email"}
                        inputMode={mode === "admin" ? "text" : "email"}
                        value={mode === "admin" ? adminUsername : email}
                        onChange={event => {
                          mode === "admin"
                            ? setAdminUsername(event.target.value)
                            : setEmail(event.target.value);
                          clearError();
                        }}
                        placeholder={
                          mode === "admin" ? "admin" : "you@example.com"
                        }
                        autoComplete="username"
                        autoCapitalize="none"
                        autoCorrect="off"
                        spellCheck={false}
                        required
                        maxLength={320}
                        readOnly={busy}
                        className={`h-12 rounded-xl ${mode === "admin" ? "" : "pl-10"}`}
                      />
                    </div>
                  </div>
                  {mode === "signup" && (
                    <div className="rounded-xl border border-border/70 bg-secondary/20 p-4">
                      <p className="text-sm font-medium mb-3">Your details</p>
                      <FamilyMemberFields
                        idPrefix="owner"
                        value={ownerDraft}
                        onChange={draft => {
                          setOwnerDraft(draft);
                          clearError();
                        }}
                        error={ownerError}
                        disabled={busy}
                        hideEmail
                      />
                    </div>
                  )}
                  <div>
                    <Label htmlFor={passwordId}>
                      {mode === "signup" ? "Create a password" : "Password"}
                    </Label>
                    <div className="relative mt-1">
                      <Input
                        id={passwordId}
                        name="password"
                        type={showPassword ? "text" : "password"}
                        value={passwordValue}
                        onChange={event => {
                          mode === "admin"
                            ? setAdminPassword(event.target.value)
                            : setPassword(event.target.value);
                          clearError();
                        }}
                        placeholder={
                          mode === "signup"
                            ? "At least 8 characters"
                            : "Your password"
                        }
                        autoComplete={
                          mode === "signup"
                            ? "new-password"
                            : "current-password"
                        }
                        required
                        minLength={mode === "signup" ? 8 : 1}
                        maxLength={128}
                        readOnly={busy}
                        aria-describedby={
                          mode === "signup" ? "password-help" : undefined
                        }
                        className="h-12 pr-14 rounded-xl"
                      />
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => setShowPassword(value => !value)}
                        aria-label={
                          showPassword ? "Hide password" : "Show password"
                        }
                        aria-pressed={showPassword}
                        className="absolute right-1 top-1 h-10 w-11 flex items-center justify-center rounded-lg text-muted-foreground hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                      >
                        {showPassword ? (
                          <EyeOff className="w-5 h-5" aria-hidden="true" />
                        ) : (
                          <Eye className="w-5 h-5" aria-hidden="true" />
                        )}
                      </button>
                    </div>
                    {mode === "signup" && (
                      <p
                        id="password-help"
                        className="text-xs text-muted-foreground mt-2"
                      >
                        Use at least 8 characters. Keep this password for your
                        next visit.
                      </p>
                    )}
                  </div>
                  {mode === "signup" && (
                    <div className="rounded-xl border border-primary/25 bg-primary/5 p-4">
                      <div className="flex items-start gap-3 mb-4">
                        <UsersRound
                          className="w-5 h-5 text-primary shrink-0 mt-0.5"
                          aria-hidden="true"
                        />
                        <div>
                          <p className="text-sm font-semibold">
                            Who in your family shares the subscription?
                          </p>
                          <p className="text-xs text-muted-foreground mt-1">
                            Add {FAMILY_SPONSOR_COUNT} family members. Each one
                            gets a private link to say yes and covers an equal
                            share of the monthly cost.
                          </p>
                        </div>
                      </div>
                      <div className="space-y-4">
                        {familyDrafts.map((member, index) => (
                          <fieldset
                            key={index}
                            className="rounded-lg border border-border/70 bg-background/80 p-3"
                          >
                            <legend className="px-1 text-xs uppercase tracking-wider text-primary font-semibold">
                              Family member {index + 1}
                            </legend>
                            <FamilyMemberFields
                              idPrefix={`family-${index}`}
                              value={member}
                              onChange={draft => {
                                setFamilyDrafts(current =>
                                  current.map((entry, i) =>
                                    i === index ? draft : entry
                                  )
                                );
                                clearError();
                              }}
                              error={
                                sponsorError &&
                                (sponsorError.index === index ||
                                  sponsorError.field === "sponsors")
                                  ? sponsorError
                                  : null
                              }
                              disabled={busy}
                            />
                          </fieldset>
                        ))}
                        {sponsorError?.field === "sponsors" && (
                          <p className="text-xs text-destructive">
                            {sponsorError.message}
                          </p>
                        )}
                      </div>
                    </div>
                  )}
                  <Button
                    type="submit"
                    size="lg"
                    className="h-12 w-full rounded-xl"
                    disabled={busy}
                  >
                    {busy ? (
                      <>
                        <Loader2
                          className="w-5 h-5 mr-2 animate-spin"
                          aria-hidden="true"
                        />
                        {progress}
                      </>
                    ) : mode === "signup" ? (
                      <>
                        <UserPlus className="w-5 h-5 mr-2" />
                        Create My Account
                      </>
                    ) : (
                      <>
                        <LogIn className="w-5 h-5 mr-2" />
                        {mode === "admin" ? "Sign in as Admin" : "Sign In"}
                      </>
                    )}
                  </Button>
                  {busy && (
                    <p role="status" className="sr-only">
                      {progress}
                    </p>
                  )}
                </form>
              )}
              {mode !== "admin" ? (
                <>
                  <div className="mt-5 flex gap-2 rounded-xl bg-secondary/35 p-3 text-xs text-muted-foreground">
                    <ShieldCheck
                      className="w-4 h-4 text-primary shrink-0"
                      aria-hidden="true"
                    />
                    <p>
                      Your photos, recordings, and stories stay private. You
                      can record your first 10 stories right away while your
                      three family members confirm their shares.
                    </p>
                  </div>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => changeMode("admin")}
                    className="min-h-11 w-full mt-3 text-xs text-muted-foreground hover:text-foreground disabled:opacity-60"
                  >
                    Admin testing login
                  </button>
                </>
              ) : (
                <>
                  <p className="text-center text-xs text-muted-foreground mt-5">
                    Test credentials:{" "}
                    <code className="text-primary">admin</code> /{" "}
                    <code className="text-primary">admin</code>
                  </p>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => changeMode("signin")}
                    className="min-h-11 w-full mt-3 text-sm text-muted-foreground hover:text-foreground disabled:opacity-60"
                  >
                    Back to family sign in
                  </button>
                </>
              )}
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
