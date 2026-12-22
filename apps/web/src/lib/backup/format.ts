/**
 * A backup (readiness plan 2.1): one zip with `manifest.json`, your rows as the database sent them
 * (`data/<table>-<n>.json`, so no figure is rounded on the way) and your screenshots
 * (`screenshots/<id>.<ext>`). `scripts/restore-backup.mjs` loads it into an empty database.
 */
export const BACKUP_FORMAT = 1;

/** Every table with your rows, in the order they load (what a row points at comes first), and its key. */
export const BACKUP_TABLES: Readonly<Record<string, string>> = {
  account_types: "id",
  accounts: "id",
  account_rules: "account_id",
  account_blueprints: "id",
  prop_transactions: "id",
  models: "id",
  tag_categories: "id",
  tag_category_models: "category_id,model_id",
  tags: "id",
  tag_models: "tag_id,model_id",
  rule_groups: "id",
  rules: "id",
  instruments: "id",
  trading_settings: "user_id",
  saved_views: "id",
  progress_rules: "key",
  daily_entries: "day",
  weekly_reviews: "id",
  recap_views: "kind,period_start",
  backtest_sessions: "id",
  backtest_bookmarks: "session_id",
  imports: "id",
  trades: "id",
  trade_legs: "id",
  trade_tags: "trade_id,tag_id",
  trade_reviews: "trade_id",
  trade_rule_results: "trade_id,rule_id",
  grading_drafts: "trade_id",
  templates: "id",
  note_folders: "id",
  notes: "id",
  attachments: "id",
};

/** Left out on purpose: who may sign in, the public release calendar, and uploads still in progress. */
export const NOT_BACKED_UP: readonly string[] = ["allowlist", "economic_events", "attachment_uploads"];

export interface BackupManifest {
  readonly app: "chartemis";
  readonly format: number;
  readonly takenAt: string;
  readonly userId: string;
  /** In the order they load. */
  readonly tables: readonly { readonly name: string; readonly rows: number; readonly files: readonly string[] }[];
  /** Screenshots in this file; the others are in earlier backups. */
  readonly screenshots: readonly string[];
  /** Screenshots Chartemis lists whose picture is gone from storage. */
  readonly missing: readonly string[];
}

const DAY = 86_400_000;

/** "Last backup 9 days ago" once it is over a week old, "No backup yet" with none, else null. */
export function backupReminder(last: string | null, now: Date): string | null {
  const at = last ? new Date(last).getTime() : NaN;
  if (Number.isNaN(at)) return "No backup yet";
  const age = now.getTime() - at;
  return age > 7 * DAY ? `Last backup ${Math.floor(age / DAY)} days ago` : null;
}
