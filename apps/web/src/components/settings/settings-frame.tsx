"use client";

import { Archive, ArrowLeft, Bell, CandlestickChart, Clock, NotebookPen, Newspaper, PencilLine, Plug, Scale, ShieldCheck, Tags, User, Wallet, type LucideIcon } from "lucide-react";
import type { Route } from "next";
import Link from "@/components/ui/link";
import { useSearchParams } from "next/navigation";
import { Suspense, type ComponentProps, type ReactNode } from "react";
import { AppShell, type ShellVariant } from "@/components/shell/app-shell";
import type { SessionNow } from "@/components/shell/session-indicator";
import { PageTitle } from "@/components/shell/page-title";
import { PageToolbar } from "@/components/shell/page-toolbar";
import { usePremiumDesign } from "@/components/shell/use-premium-design";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { PrivacyToggle } from "@/components/view-mode-switch";
import { cn } from "@/lib/utils";

export type SettingsId =
  | "profile"
  | "notifications"
  | "accounts"
  | "risk"
  | "sessions"
  | "news"
  | "instruments"
  | "rules-fees"
  | "notebook"
  | "tags"
  | "backup"
  | "debrief"
  | "connections";

interface Item {
  readonly id: SettingsId;
  readonly label: string;
  readonly icon: LucideIcon;
  /** Lab route, once that screen exists. */
  readonly labHref?: Route;
  /** Real route, once that screen exists. */
  readonly appHref?: Route;
}

/** design-direction §2.11. Breakeven is set on each account, and past imports are on Import (design plan step 4). */
const GROUPS: readonly (readonly Item[])[] = [
  [
    { id: "profile", label: "Profile", icon: User },
    { id: "notifications", label: "Notifications", icon: Bell },
  ],
  [
    { id: "accounts", label: "Accounts", icon: Wallet, labHref: "/lab/settings/accounts", appHref: "/settings/accounts" },
  ],
  // Your trading rules (3R-ii-a): what the app grades and checks your trades against.
  [
    { id: "risk", label: "Risk", icon: ShieldCheck, labHref: "/lab/settings/risk", appHref: "/settings/risk" },
    { id: "sessions", label: "Sessions & windows", icon: Clock, labHref: "/lab/settings/sessions", appHref: "/settings/sessions" },
    { id: "news", label: "News", icon: Newspaper, labHref: "/lab/settings/news", appHref: "/settings/news" },
    { id: "instruments", label: "Instruments", icon: CandlestickChart, labHref: "/lab/settings/instruments", appHref: "/settings/instruments" },
  ],
  [
    { id: "rules-fees", label: "Rules & Fees", icon: Scale, labHref: "/lab/settings/rules-fees" },
    { id: "notebook", label: "Notebook", icon: NotebookPen },
    { id: "tags", label: "Tags", icon: Tags, labHref: "/lab/settings/tags", appHref: "/settings/tags" },
    { id: "backup", label: "Backup", icon: Archive, labHref: "/lab/settings/backup" as Route, appHref: "/settings/backup" as Route },
  ],
  // Lab preview only until the card is on the live Grade page (docs/phases/v2-ai.md, step 2b).
  [
    { id: "debrief", label: "Debrief", icon: PencilLine, labHref: "/lab/settings/debrief" as Route },
    { id: "connections", label: "Connections", icon: Plug },
  ],
];

function MenuItem({
  item,
  href,
  active,
  collapsed,
  premium,
}: {
  item: Item;
  href: Route | undefined;
  active: boolean;
  collapsed: boolean;
  premium: boolean;
}) {
  const Icon = item.icon;
  const classes = premium
    ? cn(
        "flex h-11 items-center gap-3 rounded-md px-3 text-[13px] leading-[18px] outline-none transition-colors focus-visible:outline-solid focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring",
        collapsed && "w-11 justify-center px-0",
        active
          ? "bg-(--ct-nav-active) font-medium text-foreground shadow-[inset_3px_0_0_0_var(--ct-brass)]"
          : href
            ? "font-normal text-muted-foreground hover:bg-(--ct-state-hover) hover:text-foreground"
            : "cursor-default font-normal text-muted-foreground",
      )
    : cn(
        "type-body flex h-9 items-center gap-3 rounded-md px-2.5 outline-none transition-colors focus-visible:ring-2 focus-visible:ring-ring",
        collapsed && "w-9 justify-center px-0",
        active
          ? "bg-raised font-medium text-primary shadow-[inset_2px_0_0_0_var(--ct-brass)]"
          : href
            ? "text-muted-foreground hover:bg-raised hover:text-foreground"
            : "cursor-default text-muted-foreground",
      );
  const body = (
    <>
      <Icon aria-hidden strokeWidth={1.5} className={cn("size-[18px] shrink-0", !href && collapsed && "opacity-60")} />
      <span className={cn("truncate", collapsed && "sr-only")}>{item.label}</span>
      {!href && !collapsed ? <span className="type-micro ml-auto text-muted-foreground">Soon</span> : null}
    </>
  );
  const element = href ? (
    <Link href={href} aria-current={active ? "page" : undefined} className={classes}>
      {body}
    </Link>
  ) : (
    <span role="link" aria-disabled="true" tabIndex={collapsed ? 0 : -1} className={classes}>
      {body}
    </span>
  );
  if (!collapsed) return element;
  return (
    <Tooltip>
      <TooltipTrigger render={element} />
      <TooltipContent side="right">{href ? item.label : `${item.label} (coming soon)`}</TooltipContent>
    </Tooltip>
  );
}

/** Only the lab recovery links depend on the query. Keep the rest of Settings mounted. */
function LabRecoveryItem({ recovery, ...props }: ComponentProps<typeof MenuItem> & { recovery: Route }) {
  const scenario = useSearchParams().get("scenario");
  return <MenuItem {...props} href={scenario === "elsewhere" ? recovery : props.href} />;
}

function SettingsMenu({
  active,
  collapsed,
  variant,
  inDrawer = false,
  labLinks,
}: {
  active: SettingsId;
  collapsed: boolean;
  variant: ShellVariant;
  inDrawer?: boolean;
  labLinks?: Partial<Record<SettingsId, Route>>;
}) {
  const premium = usePremiumDesign();
  const backLink = (
    <Link
      href={variant === "app" ? "/" : "/lab/dashboard"}
      className={
        premium
          ? cn(
              "mb-2 flex h-11 items-center gap-3 rounded-md px-3 text-[13px] leading-[18px] font-normal text-muted-foreground outline-none hover:bg-(--ct-state-hover) hover:text-foreground focus-visible:outline-solid focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring",
              collapsed && "w-11 justify-center px-0",
            )
          : cn(
              "type-body mb-2 flex h-9 items-center gap-2 rounded-md px-2.5 text-muted-foreground outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring",
              collapsed && "w-9 justify-center px-0",
            )
      }
    >
      <ArrowLeft aria-hidden strokeWidth={1.5} className="size-[18px] shrink-0" />
      <span className={cn(collapsed && "sr-only")}>Back to app</span>
    </Link>
  );
  return (
    <nav
      aria-label="Settings"
      className={
        premium
          ? cn(
              "flex flex-1 shrink-0 flex-col gap-1 bg-surface px-3 py-4 transition-[width] duration-200 ease-out motion-reduce:transition-none",
              inDrawer ? "w-full" : cn("border-r border-hairline", collapsed ? "w-[68px] items-center" : "w-[248px]"),
            )
          : cn("flex shrink-0 flex-col gap-1 bg-surface px-3 py-4", collapsed ? "w-[60px] items-center px-2" : "w-60")
      }
    >
      {premium && collapsed ? (
        <Tooltip>
          <TooltipTrigger render={backLink} />
          <TooltipContent side="right">Back to app</TooltipContent>
        </Tooltip>
      ) : (
        backLink
      )}
      {/* The app lists only the pages that exist (3R-iv, ux-review U1); the lab shows every one. */}
      {GROUPS.map((group) => (variant === "app" ? group.filter((item) => item.appHref) : group))
        .filter((group) => group.length > 0)
        .map((group, i) => (
          <div key={group[0]!.id} className={cn("flex w-full flex-col gap-1", premium && collapsed && "items-center")}>
            {i > 0 ? <hr className={cn("my-2 w-full self-stretch", premium ? "border-hairline" : "border-border")} /> : null}
            <ul className={cn("flex w-full flex-col gap-1", premium && collapsed && "items-center")}>
              {group.map((item) => {
                const props = { item, href: variant === "app" ? item.appHref : item.labHref, active: item.id === active, collapsed, premium };
                const recovery = variant === "lab" && labLinks?.[item.id];
                return (
                  <li key={item.id} className={premium && !collapsed ? "w-full" : undefined}>
                    {recovery ? (
                      <Suspense fallback={<MenuItem {...props} />}>
                        <LabRecoveryItem {...props} recovery={recovery} />
                      </Suspense>
                    ) : <MenuItem {...props} />}
                  </li>
                );
              })}
            </ul>
          </div>
        ))}
    </nav>
  );
}

/** Settings pages: the Settings menu in place of the main sidebar, content in a centred column (design-direction §2.11). */
export function SettingsFrame({
  active,
  title,
  description,
  wide = false,
  hideViewMode = false,
  actions,
  variant,
  now,
  labLinks,
  children,
}: {
  active: SettingsId;
  /** A string, or a streamed title such as an account's name. */
  title: ReactNode;
  description: string;
  wide?: boolean;
  /** Add account: no account is active yet, so there is nothing for the unit switch to change. */
  hideViewMode?: boolean;
  actions?: ReactNode;
  variant: ShellVariant;
  /** The lab's fixed clock. Real pages use the live UK time. */
  now?: SessionNow;
  labLinks?: Partial<Record<SettingsId, Route>>;
  children: ReactNode;
}) {
  const Icon = GROUPS.flat().find((item) => item.id === active)?.icon;
  return (
    <AppShell
      active={null}
      now={now}
      variant={variant}
      nav={(collapsed, options) => <SettingsMenu labLinks={labLinks} active={active} collapsed={collapsed} variant={variant} inDrawer={options?.inDrawer} />}
    >
      <div className={cn("mx-auto flex w-full flex-col gap-6", wide ? "max-w-5xl" : "max-w-[44rem]")}>
        {/* The privacy eye alone stays beside the title on a phone; buttons take a row of their own. */}
        <header className={cn("flex items-center justify-between gap-4", actions && "flex-wrap")}>
          <PageTitle title={title} icon={Icon ? <Icon /> : undefined} context={description} wrapContext />
          <div className="flex shrink-0 items-center gap-3">
            {actions}
            {/* Privacy hides balances and amounts here too (Q49, Decision C8). */}
            {hideViewMode ? null : (
              <PageToolbar>
                <PrivacyToggle />
              </PageToolbar>
            )}
          </div>
        </header>
        {children}
      </div>
    </AppShell>
  );
}
