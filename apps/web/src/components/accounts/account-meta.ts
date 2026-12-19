import { CURRENCY_SYMBOL, type AccountForm } from "@/lib/accounts/model";

export type SelectorAccountMeta = Pick<AccountForm, "id" | "name" | "currency" | "status"> &
  Partial<Pick<AccountForm, "stage" | "typeId" | "initialBalance" | "baseBalance">> & {
    /** Human-readable account type name (e.g. "Evaluation", "Funded", "Personal"). */
    readonly typeLabel?: string;
  };

/** Compact monetary size string (e.g. "$100k", "£10k", "$125k", "$2,500"). */
export function formatCompactSize(amount: number, currency: AccountForm["currency"]): string {
  const sym = CURRENCY_SYMBOL[currency];
  if (amount >= 1000 && amount % 1000 === 0) return `${sym}${amount / 1000}k`;
  if (amount >= 1000) return `${sym}${(amount / 1000).toFixed(1).replace(/\.0$/, "")}k`;
  return `${sym}${amount.toLocaleString("en-US")}`;
}

function nameContainsToken(name: string, token: string): boolean {
  const clean = token.trim();
  if (!clean) return false;
  const escaped = clean.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return new RegExp(`(^|\\b|[^a-z0-9])${escaped}($|\\b|[^a-z0-9])`, "i").test(name);
}

export interface AccountDisplayMeta {
  /** Human-readable stage or type label, omitted if already present in `name`. */
  readonly stageOrType: string | null;
  /** Original account size from `initialBalance`, omitted under Privacy or if already present in `name`. */
  readonly sizeText: string | null;
  /** Distinguished scaled `baseBalance` when different from `initialBalance`, omitted under Privacy. */
  readonly scaledText: string | null;
  /** Always-safe non-monetary summary for aria-label/title when Privacy is ON; includes size when OFF. */
  readonly summary: string;
}

/**
 * Derives deduplicated metadata parts for an account row or trigger, respecting Privacy mode.
 * Never duplicates stage or size already written in `account.name`, and strips all monetary values
 * when `privacy` is true (including from `summary` used for accessible labels/tooltips).
 */
export function accountDisplayMeta(account: SelectorAccountMeta, privacy: boolean): AccountDisplayMeta {
  const rawStage = account.stage?.trim() || "";
  const rawType = account.typeLabel?.trim() || account.typeId?.trim() || "";

  let stageOrType: string | null = null;
  if (rawStage && !nameContainsToken(account.name, rawStage)) {
    stageOrType = rawStage;
  } else if (rawType && !nameContainsToken(account.name, rawType)) {
    stageOrType = rawType;
  }

  let sizeText: string | null = null;
  let scaledText: string | null = null;
  if (!privacy) {
    if (typeof account.initialBalance === "number" && Number.isFinite(account.initialBalance) && account.initialBalance > 0) {
      const formatted = formatCompactSize(account.initialBalance, account.currency);
      const compactDigits = formatted.slice(1); // e.g. "100k"
      if (!nameContainsToken(account.name, compactDigits)) {
        sizeText = formatted;
      }
    }
    if (
      typeof account.baseBalance === "number" &&
      Number.isFinite(account.baseBalance) &&
      account.baseBalance > 0 &&
      typeof account.initialBalance === "number" &&
      account.baseBalance !== account.initialBalance
    ) {
      scaledText = `Scaled ${formatCompactSize(account.baseBalance, account.currency)}`;
    }
  }

  const parts = [
    account.name,
    stageOrType,
    sizeText,
    scaledText,
    account.status === "archived" ? "Archived" : null,
    account.currency,
  ].filter(Boolean);

  return { stageOrType, sizeText, scaledText, summary: parts.join(" · ") };
}
