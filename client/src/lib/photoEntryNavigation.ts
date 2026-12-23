export const PHOTO_ENTRY_PATH = "/dashboard?start=photo";
export const PHOTO_LOGIN_PATH = "/login?start=photo";

/** Only this known entry point survives sign-in; never accept a redirect URL. */
export function isPhotoEntry(search: string): boolean {
  return new URLSearchParams(search).get("start") === "photo";
}

export function dashboardAfterLogin(search: string): string {
  return isPhotoEntry(search) ? PHOTO_ENTRY_PATH : "/dashboard";
}

export function initialDashboardView(
  search: string,
  familyMode: boolean
): "photos" | "overview" {
  return isPhotoEntry(search) || familyMode ? "photos" : "overview";
}
