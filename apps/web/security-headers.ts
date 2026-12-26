/**
 * What every answer tells the browser (readiness plan 4.6). The first policy is enforced: no other site can
 * put the app in a frame, change where its links point or load a plug-in. The fuller policy only reports for
 * now, in the browser's console, so a rule that is too tight can't break sign-in or an upload.
 */
export function securityHeaders(supabaseUrl: string | undefined, dev = false): { key: string; value: string }[] {
  const supabase = supabaseUrl ? new URL(supabaseUrl).origin : "";
  const live = supabase.replace(/^http/, "ws");
  const policy = [
    "default-src 'self'",
    // Next.js starts each page with inline scripts; pages are prerendered, so they can't carry a one-time code.
    `script-src 'self' 'unsafe-inline'${dev ? " 'unsafe-eval'" : ""}`,
    "style-src 'self' 'unsafe-inline'",
    `img-src 'self' blob: data: ${supabase}`,
    "font-src 'self'",
    // The debrief asks a model on the user's own PC (Settings → Debrief), from the browser.
    `connect-src 'self' ${supabase} ${live} http://127.0.0.1:* http://localhost:*`,
    "form-action 'self'",
  ];
  return [
    { key: "Content-Security-Policy", value: "frame-ancestors 'none'; base-uri 'self'; object-src 'none'" },
    { key: "Content-Security-Policy-Report-Only", value: policy.map((p) => p.trim()).join("; ") },
    { key: "X-Frame-Options", value: "DENY" },
    { key: "X-Content-Type-Options", value: "nosniff" },
    { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
    { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=(), payment=(), usb=()" },
  ];
}
