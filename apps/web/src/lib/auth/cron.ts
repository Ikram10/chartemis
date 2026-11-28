import { createHash, timingSafeEqual } from "node:crypto";

/**
 * Every route under /api/cron/ must call this first: the proxy lets those paths through without a
 * session (access.ts), so this is their only gate. Vercel Cron sends `Authorization: Bearer
 * <CRON_SECRET>`. Both sides are hashed before comparing, so neither content nor length leaks
 * through timing. An unset or short secret fails closed.
 */
export function isCronAuthorised(header: string | null, secret: string | undefined = process.env.CRON_SECRET): boolean {
  if (!secret || secret.length < 16 || !header) return false;
  const digest = (v: string) => createHash("sha256").update(v).digest();
  return timingSafeEqual(digest(header), digest(`Bearer ${secret}`));
}
