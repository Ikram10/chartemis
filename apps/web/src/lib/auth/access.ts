/**
 * Who may see which path. Pure, so it is unit-tested; the proxy, the callback route and the
 * server-side user check all go through it.
 *
 * Sign-in is Google only + allowlist (master-plan.md §1). The database also blocks sign-ups
 * that are not on the allowlist (supabase/migrations/0001), so this is the second line.
 */

export const SIGN_IN_PATH = "/sign-in";
export const NOT_ALLOWED_PATH = "/sign-in?error=not-allowed";
export const HOME_PATH = "/";

export const LAB_PATH = "/lab";

/**
 * The design lab (/lab, fixture data only) is open on localhost and Vercel previews and
 * does not exist on the production site (Ikram, 16 Nov 2026).
 */
export function isLabEnabled(vercelEnv: string | undefined = process.env.VERCEL_ENV): boolean {
  return vercelEnv !== "production";
}

export function isLabPath(pathname: string): boolean {
  return pathname === LAB_PATH || pathname.startsWith(`${LAB_PATH}/`);
}

/** Scheduled jobs: no session; each route checks CRON_SECRET itself (Phase 4D-ii). */
export const CRON_PATH_PREFIX = "/api/cron/";

/** Paths reachable without a session. */
export function isPublicPath(pathname: string, labEnabled: boolean = isLabEnabled()): boolean {
  if (isLabPath(pathname)) return labEnabled;
  return pathname === SIGN_IN_PATH || pathname.startsWith("/auth/") || pathname.startsWith(CRON_PATH_PREFIX);
}

export type AccessDecision =
  | { readonly action: "allow" }
  | { readonly action: "redirect"; readonly to: string }
  /** Signed in with an account that is not on the allowlist: end the session, then redirect. */
  | { readonly action: "sign-out"; readonly to: string };

export interface AccessInput {
  readonly pathname: string;
  readonly signedIn: boolean;
  /** `undefined` when the allowlist has not been checked at this point (the proxy). */
  readonly allowlisted?: boolean;
}

export function decideAccess({ pathname, signedIn, allowlisted }: AccessInput): AccessDecision {
  if (!signedIn) {
    return isPublicPath(pathname) ? { action: "allow" } : { action: "redirect", to: SIGN_IN_PATH };
  }
  if (allowlisted === false) return { action: "sign-out", to: NOT_ALLOWED_PATH };
  if (pathname === SIGN_IN_PATH) return { action: "redirect", to: HOME_PATH };
  return { action: "allow" };
}

/**
 * Only same-site paths are accepted as a post-sign-in destination. Read as a browser reads it (tabs and
 * line breaks dropped, a backslash as a slash), then compared with the app's own address.
 */
export function safeNextPath(next: string | null | undefined): string {
  if (!next?.startsWith("/")) return HOME_PATH;
  const own = "http://chartemis.invalid";
  try {
    const url = new URL(next, own);
    // "/.//elsewhere" stays on this address here, but its path alone would leave it.
    return url.origin === own && !url.pathname.startsWith("//") ? `${url.pathname}${url.search}${url.hash}` : HOME_PATH;
  } catch {
    return HOME_PATH;
  }
}
