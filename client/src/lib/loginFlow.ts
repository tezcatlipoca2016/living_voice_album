export type LoginMode = "signup" | "signin" | "admin";

/** Only an intentional create-account link opens signup; returning visitors sign in. */
export function initialLoginMode(search: string): LoginMode {
  return new URLSearchParams(search).get("mode") === "signup"
    ? "signup"
    : "signin";
}

export function isExistingEmailError(error: unknown): boolean {
  return (
    error instanceof Error &&
    error.message.includes("An account already uses this email")
  );
}

export function loginErrorMessage(error: unknown, mode: LoginMode): string {
  const message = error instanceof Error ? error.message : "";
  if (isExistingEmailError(error)) {
    return "There is already an account with this email. Sign in below using your existing password.";
  }
  if (message === "Invalid email or password") {
    return "That email and password do not match. Check both and try again.";
  }
  if (message === "Invalid credentials") {
    return "That username and password do not match. Please try again.";
  }
  if (message === "This account is no longer active. Please contact support.")
    return message;
  if (/fetch|network|offline|connection|timeout/i.test(message)) {
    return "We couldn't reach Living Voice Album. Check your connection and try again.";
  }
  return mode === "signup"
    ? "We couldn't create your account. Please try again. If you already have an account, sign in instead."
    : "We couldn't sign you in. Please try again.";
}

export class LoginSessionError extends Error {
  constructor() {
    super(
      "We couldn't confirm your sign-in. Check your connection and try again. If your browser blocks cookies, open sign-in in a new tab."
    );
    this.name = "LoginSessionError";
  }
}

/** Mutation success alone does not prove that the browser retained the session cookie. */
export async function confirmLoginSession<T extends { id: number }>(
  expectedUserId: number | undefined,
  fetchSession: () => Promise<T | null>
): Promise<T> {
  if (
    !Number.isInteger(expectedUserId) ||
    !expectedUserId ||
    expectedUserId < 1
  ) {
    throw new LoginSessionError();
  }
  let user: T | null;
  try {
    user = await fetchSession();
  } catch {
    throw new LoginSessionError();
  }
  if (!user || user.id !== expectedUserId) throw new LoginSessionError();
  return user;
}
