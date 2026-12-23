import {
  COOKIE_NAME,
  OAUTH_STATE_COOKIE,
  encodeOAuthState,
} from "@shared/const";
import { isPhotoEntry, PHOTO_LOGIN_PATH } from "@/lib/photoEntryNavigation";

export { COOKIE_NAME, ONE_YEAR_MS } from "@shared/const";

/** Keep only the existing, allowlisted photo destination across email sign-in. */
export function getLoginPath(search = ""): string {
  return isPhotoEntry(search) ? PHOTO_LOGIN_PATH : "/login";
}

let previewSessionEnabled = true;
const credentialLogins = new Set([
  "auth.register",
  "auth.passwordLogin",
  "auth.adminLogin",
]);

export function getAuthHeaders(
  operations: readonly { path: string }[]
): Record<string, string> {
  if (operations.some(operation => credentialLogins.has(operation.path))) {
    // An explicit account choice supersedes Preview's mirrored identity. Stop
    // forwarding it before login, including the subsequent session check when
    // cookies are blocked. A stale Preview user must not look like login success.
    previewSessionEnabled = false;
    try {
      sessionStorage.removeItem("manus-cookie");
    } catch {
      // Storage is optional; the in-memory flag still disables the fallback.
    }
    return {};
  }

  if (!previewSessionEnabled) return {};
  try {
    const raw = sessionStorage.getItem("manus-cookie");
    const prefix = `${COOKIE_NAME}=`;
    const pair = raw?.split(";").find(value => value.trim().startsWith(prefix));
    const token = pair?.trim().slice(prefix.length);
    return token ? { Authorization: `Bearer ${token}` } : {};
  } catch {
    return {};
  }
}

// Start the Manus OAuth login. Call this from an event handler or effect at the
// moment you want to navigate, e.g. `onClick={() => startLogin()}`.
//
// It has SIDE EFFECTS — it mints a one-time nonce, writes the __Host- state
// cookie, and navigates immediately — so the cookie nonce always matches the
// `state` it sends. Do NOT call it during render (no `href={startLogin()}` /
// `loginUrl={...}`): each call overwrites the cookie, so a stray render-phase
// call would desync it from an in-flight login and the callback would reject it
// with "invalid oauth state". It returns void by design, so there is no URL to
// stash across renders.
export const startLogin = () => {
  const oauthPortalUrl = import.meta.env.VITE_OAUTH_PORTAL_URL;
  const appId = import.meta.env.VITE_APP_ID;
  const redirectUri = `${window.location.origin}/api/oauth/callback`;

  const nonce = crypto.randomUUID();
  document.cookie = `${OAUTH_STATE_COOKIE}=${nonce}; Path=/; Max-Age=600; SameSite=None; Secure`;
  const state = encodeOAuthState({ redirectUri, nonce });

  const url = new URL(`${oauthPortalUrl}/app-auth`);
  url.searchParams.set("appId", appId);
  url.searchParams.set("redirectUri", redirectUri);
  url.searchParams.set("state", state);
  url.searchParams.set("type", "signIn");

  window.location.href = url.toString();
};
