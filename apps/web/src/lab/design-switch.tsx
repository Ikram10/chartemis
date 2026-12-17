"use client";

import { usePathname, useSearchParams } from "next/navigation";
import { Suspense, useLayoutEffect, useRef } from "react";

const storageKey = "chartemis-lab-design";

// Static script in the lab layout, before its children. No URL or stored value is
// interpolated into the script. A capture URL also works with storage blocked.
const initialDesign = `(() => {
  if (!/^\\/lab(?:\\/|$)/.test(location.pathname)) return;
  let design = new URLSearchParams(location.search).get("design");
  try { design ??= localStorage.getItem("${storageKey}"); } catch {}
  if (design === "premium") document.documentElement.dataset.design = "premium";
})();`;

function applyDesign(premium: boolean) {
  if (premium) document.documentElement.dataset.design = "premium";
  else delete document.documentElement.dataset.design;
}

function DesignNavigation() {
  const pathname = usePathname();
  const design = useSearchParams().get("design");

  useLayoutEffect(() => {
    if (pathname !== "/lab" && !pathname.startsWith("/lab/")) return;
    let choice = design;
    try {
      choice ??= localStorage.getItem(storageKey);
    } catch {
      // Storage can be disabled in a private session.
    }
    applyDesign(choice === "premium");
    return () => applyDesign(false);
  }, [pathname, design]);
  return null;
}

export function LabDesign() {
  return (
    <>
      <script dangerouslySetInnerHTML={{ __html: initialDesign }} />
      <Suspense fallback={null}>
        <DesignNavigation />
      </Suspense>
    </>
  );
}

export function DesignSwitch() {
  const input = useRef<HTMLInputElement>(null);
  useLayoutEffect(() => {
    const root = document.documentElement;
    const sync = () => {
      if (input.current) input.current.checked = root.dataset.design === "premium";
    };
    sync();
    const observer = new MutationObserver(sync);
    observer.observe(root, { attributeFilter: ["data-design"] });
    return () => observer.disconnect();
  }, []);

  return (
    <label className="flex items-center gap-2">
      <input
        ref={input}
        type="checkbox"
        role="switch"
        className="size-5 accent-primary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
        onChange={(event) => {
          const premium = event.currentTarget.checked;
          const url = new URL(location.href);
          try {
            if (premium) localStorage.setItem(storageKey, "premium");
            else localStorage.removeItem(storageKey);
            url.searchParams.delete("design");
          } catch {
            url.searchParams.set("design", premium ? "premium" : "default");
          }
          window.history.replaceState(null, "", url);
          applyDesign(premium);
        }}
      />
      Premium
    </label>
  );
}
