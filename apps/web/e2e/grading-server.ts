import { createServer } from "node:http";
import { once } from "node:events";
import type { GradeSnapshot } from "@chartemis/core";
import type { GradeDraft } from "../src/lib/grading/engine";
import { historyAnswer } from "./history-rows";

// Only bind the loopback placeholder used by CI. Exercise the real proxy, loaders, actions and
// browser Storage client without a test-only route, a real session or an external database.
export const endpoint = "http://127.0.0.1:54321";
const uuid = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const user = { id: uuid(1), email: "trader@example.invalid" };
const account = uuid(2), replay = uuid(3), instrument = uuid(4), model = uuid(5), group = uuid(6);
export const trade = uuid(7), session = uuid(8), replayTrade = uuid(9);
export const stopTrades = { moved: uuid(50), none: uuid(51) };
export const weekly = { account, second: uuid(30), loss: uuid(31), mistake: uuid(32), tag: uuid(33), prior: uuid(36), weekend: uuid(37) };

export function sessionCookie(url: string) {
  const encode = (data: object) => Buffer.from(JSON.stringify(data)).toString("base64url");
  const exp = Math.floor(Date.now() / 1000) + 3600;
  const claims = { sub: user.id, email: user.email, exp, role: "authenticated" };
  const token = [encode({ alg: "HS256", typ: "JWT" }), encode(claims), encode({ fixture: true })].join(".");
  return { url, name: "sb-127-auth-token", value: "base64-" + encode({ user, access_token: token, refresh_token: "fixture", expires_at: exp }) };
}

const base = { archived_at: null, rev: 1 };
const rows: Record<string, object[]> = {
  note_folders: ["trade", "day", "recap", "free", "backtest"].map((kind, sort) => ({
    id: uuid(70 + sort), name: kind, kind, sort, default_template_id: null, rev: 1,
  })),
  allowlist: [{ email: user.email }],
  account_types: ["custom", "backtest"].map((category) => ({ id: category, name: category, category, is_backtest: category === "backtest" })),
  accounts: [account, replay].map((id) => ({
    id, user_id: user.id, name: id === account ? "Live" : "Replay", account_type_id: id === account ? "custom" : "backtest",
    status: "active", currency: "USD", base_balance: 100000, initial_balance: 100000, breakeven_r: 0.1, account_rules: null,
  })),
  trading_settings: [{ rev: 1, time_zone: "UTC", anchor_zone: "UTC", max_risk_pct: 1, drawdown_trigger_pct: null, daily_stop_pct: null, discretion_risk_pct: null, max_trades_per_day: null, max_open_risk_pct: null }],
  instruments: [{
    ...base, id: instrument, symbol: "EURUSD", label: "EUR/USD", asset_class: "forex", pip_size: 0.0001, pip_value_kind: "fixed",
    pip_value_amount: 10, unit: "lot", step_name: "pip", size_step: 0.01, min_size: 0.01, commission_per_unit: 5, fee_per_trade: null, notional_pct: null,
  }],
  tag_categories: ["setups", "mistakes"].map((kind) => ({ ...base, kind, id: kind, label: kind, required: false })),
  models: [{ ...base, id: model, name: "Sample", slug: "sample", pass_mark: 1, min_r: null }],
  rule_groups: [{ ...base, id: group, model_id: model, title: "Sample section", graded: true }],
  rules: [{ ...base, id: uuid(10), group_id: group, model_id: model, text: "Sample check", kind: "check", applies_to: "always", mistake_tag_id: null }],
  backtest_sessions: [{
    ...base, id: session, account_id: replay, model_id: model, name: "Sample replay", symbol: "EURUSD", risk_pct: 1, commission_per_lot: 5,
    studied_on: "2026-11-19", range_from: "2026-11-19", range_to: "2026-11-20", target_trades: null, chart_zone: null, fx_rates: {},
  }],
};

function tradeRow(id: string) {
  return {
    ...base, id, account_id: id === trade ? account : replay, instrument_id: instrument, model_id: model, backtest_session_id: id === trade ? null : session,
    trade_type: "live", source: "manual", exit: 1.087, pips: 20, planned_r: null, result: "win", fx: null,
    direction: "long", symbol: "EURUSD", opened_at: "2026-11-19T08:30:00Z", closed_at: "2026-11-19T09:15:00Z", exit_reason: "manual",
    entry: 1.085, stop: 1.084, target: null, lots: 10, risk: 1000, net: 1950, gross: 2000, commission: 50, swap: 0, r_status: "ok", r: 1.95,
    discretionary: false, session: null, window: null, mae: null, mfe: null,
  };
}

const attachment = (id: string) => ({
  id, path: `${user.id}/${id}.png`, mime: "image/png", size_bytes: 68, created_at: "2026-11-19T09:16:00Z",
});

export async function gradingServer() {
  /** Every table read, in order, and a hold to put on some of them (loading states). */
  const reads: string[] = [];
  let hold: { match: (read: string) => boolean; until: Promise<void> } | null = null;
  const calls = { settings: [] as { p_settings: Record<string, unknown>; p_rev: number }[], lists: 0, uploads: 0, registered: 0, signed: 0, batches: 0, saves: 0, evidence: [] as URLSearchParams[], stops: [] as { name: string; args: Record<string, unknown> }[] };
  const fixture = { ...rows };
  const savedReviews = new Set<string>();
  const drafts = new Map<string, { trade_id: string; body: GradeDraft; rev: number }>();
  let revision = 0;
  let failDraftRead = false;
  let snapshot: GradeSnapshot | null = null;
  const writeDraft = (id: string, body: GradeDraft) => {
    drafts.set(id, { trade_id: id, body, rev: ++revision });
    return revision;
  };
  const trades = [tradeRow(trade), tradeRow(replayTrade)];
  const rules = [...rows.rules!];
  const files = [attachment(uuid(11))];
  const server = createServer(async (req, res) => {
    const { pathname, searchParams } = new URL(req.url!, endpoint);
    res.setHeader("Access-Control-Allow-Origin", "*");
    res.setHeader("Access-Control-Allow-Headers", "*");
    res.setHeader("Access-Control-Allow-Methods", "POST, GET, OPTIONS");
    if (req.method === "OPTIONS") return res.end();
    const json = (data: unknown) => {
      res.setHeader("Content-Type", "application/json");
      res.end(JSON.stringify(data));
    };
    if (pathname === "/auth/v1/user") return json(user);
    if (req.method === "GET" && pathname.startsWith("/rest/v1/")) {
      const read = `${pathname.slice("/rest/v1/".length)}?${decodeURIComponent(searchParams.toString())}`;
      reads.push(read);
      if (hold?.match(read)) await hold.until;
    }
    if (pathname.startsWith("/storage/v1/object/sign/")) {
      if (req.method === "GET") {
        res.setHeader("Content-Type", "image/png");
        return res.end(Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=", "base64"));
      }
      if (pathname.endsWith("/attachments")) {
        calls.batches++;
        return json(files.map(({ path }) => ({ path, signedURL: "/object/sign/attachments/" + path })));
      }
      calls.signed++;
      return json({ signedURL: "/object/sign/attachments/preview" });
    }
    if (pathname.startsWith("/storage/v1/object/attachments/")) {
      calls.uploads++;
      return json({ Key: pathname });
    }
    if (pathname === "/rest/v1/rpc/save_trading_settings") {
      let body = "";
      for await (const chunk of req) body += chunk;
      const args = JSON.parse(body);
      calls.settings.push(args);
      const row = fixture.trading_settings![0] as { rev: number };
      if (args.p_rev !== row.rev) {
        res.statusCode = 409;
        return json({ code: "40001", message: "Changed elsewhere" });
      }
      row.rev++;
      return json(row.rev);
    }
    if (pathname.startsWith("/rest/v1/rpc/history_")) {
      let body = "";
      for await (const chunk of req) body += chunk;
      const read = pathname.slice("/rest/v1/".length);
      reads.push(read);
      if (hold?.match(read)) await hold.until;
      return json(historyAnswer(read.slice("rpc/".length), JSON.parse(body), { ...fixture, trades }));
    }
    if (pathname.startsWith("/rest/v1/rpc/")) {
      let body = "";
      for await (const chunk of req) body += chunk;
      const args = JSON.parse(body);
      switch (pathname.split("/").pop()) {
        case "save_trade": trades.push(tradeRow(args.p_trade.id)); return json(1);
        case "save_review":
          calls.saves++;
          savedReviews.add(args.p.tradeId);
          snapshot = args.p.snapshot;
          drafts.delete(args.p.tradeId);
          return json(2);
        case "confirm_trade_stops": {
          calls.stops.push({ name: "confirm_trade_stops", args });
          if (args.p_import) return json(args.p_stops.length);
          const hit = trades.filter((t) => args.p_stops.some((s: { id: string; rev: number }) => s.id === t.id && s.rev === t.rev));
          for (const t of hit) Object.assign(t, { stop_source: "typed" });
          return json(hit.length);
        }
        case "set_trade_stop": {
          calls.stops.push({ name: "set_trade_stop", args });
          const t = trades.find((x) => x.id === args.p.tradeId)!;
          Object.assign(t, { stop: args.p.stop, risk: args.p.risk, r: args.p.r, r_status: "ok", stop_source: "typed", rev: t.rev + 1 });
          return json(t.rev);
        }
        case "import_trades":
          calls.stops.push({ name: "import_trades", args });
          return json(uuid(60));
        case "save_grading_draft":
          if ((drafts.get(args.p_trade)?.rev ?? 0) !== args.p_rev) {
            res.statusCode = 409;
            return json({ code: "40001", message: "Changed elsewhere" });
          }
          return json(writeDraft(args.p_trade, args.p_body));
        case "delete_grading_draft":
          if (drafts.get(args.p_trade)?.rev === args.p_rev) drafts.delete(args.p_trade);
          return json(null);
        case "reserve_attachment": return json(attachment(args.p_id).path);
        case "register_attachment": calls.registered++; files.push(attachment(args.p_id)); return json(null);
        default: res.statusCode = 400; return json({ message: "Unexpected RPC" });
      }
    }
    const name = pathname.split("/").pop()!;
    if (name === "grading_drafts") {
      if (failDraftRead) {
        res.statusCode = 400;
        return json({ message: "Draft read unavailable" });
      }
      fixture.grading_drafts = [...drafts.values()];
    }
    if (name === "attachments" && searchParams.has("trade_id")) calls.lists++;
    const data = name === "attachments" ? files : name === "trades" ? trades : name === "rules" ? rules : fixture[name] ?? [];
    const select = searchParams.get("select");
    const gradedIds = new Set([...savedReviews, ...(fixture.trade_reviews ?? []).map((r) => Reflect.get(r, "trade_id"))]);
    const selected = data.filter((row) => ["id", "account_id", "backtest_session_id", "trade_id"].every((key) => {
      const filter = searchParams.get(key);
      const value = Reflect.get(row, key);
      return value === undefined || !filter || !/^(eq\.|in\.)/.test(filter) || filter.includes(String(value));
    })).filter((row) => {
      if (name !== "trades") return true;
      // The missed and sample trades the history leaves out.
      if (searchParams.get("trade_type") === "neq.live" && Reflect.get(row, "trade_type") === "live") return false;
      // Grade's queue: ungraded only, graded only, and with or without a usable stop.
      const graded = gradedIds.has(Reflect.get(row, "id"));
      if (searchParams.get("trade_reviews") === "is.null" && graded) return false;
      if (select?.includes("trade_reviews!inner") && !graded) return false;
      const status = String(Reflect.get(row, "r_status"));
      return searchParams.getAll("r_status").every((f) => {
        if (f.startsWith("not.in.")) return !f.includes(status);
        if (f.startsWith("in.")) return f.includes(status);
        if (f.startsWith("neq.")) return f !== `neq.${status}`;
        return !f.startsWith("eq.") || f === `eq.${status}`;
      });
    });
    // Getting started requests exact counts without downloading the rows.
    if (req.method === "HEAD" || String(req.headers.prefer).includes("count=exact")) res.setHeader("Content-Range", `*/${selected.length}`);
    if (name === "trade_reviews" && req.method === "HEAD" && searchParams.has("trades.account_id")) {
      const ids = new Set([...savedReviews, ...selected.map((row) => Reflect.get(row, "trade_id"))]);
      const count = trades.filter((t) => ids.has(t.id) && searchParams.get("trades.account_id")!.includes(t.account_id)).length;
      res.setHeader("Content-Range", `*/${count}`);
    }
    if (name === "trade_reviews" && select?.includes("trades!inner")) {
      return json(selected.flatMap((row) => {
        const t = trades.find((x) => x.id === Reflect.get(row, "trade_id"));
        return t ? [{ ...row, trades: t }] : [];
      }));
    }
    if (name === "accounts" && select?.includes("account_types(")) {
      return json(selected.map((row) => ({ ...row, account_types: fixture.account_types?.find((t) => Reflect.get(t, "id") === Reflect.get(row, "account_type_id")) })));
    }
    if (name === "trades" && select?.includes("attachments(count)")) {
      calls.evidence.push(searchParams);
      return json(selected.map((row) => {
        const id = Reflect.get(row, "id");
        const note = select.includes("search_text") ? { search_text: "Private\n  weekly evidence" } : { id: uuid(40) };
        return { id, notes: id === trade ? [note] : [], attachments: [{ count: id === trade ? 1 : 0 }] };
      }));
    }
    if (name === "trades" && select === "id" && searchParams.has("or")) return json([]);
    return json(selected);
  });
  server.listen(54321, "127.0.0.1");
  await once(server, "listening");
  return {
    calls,
    drafts,
    get snapshot() { return snapshot; },
    failDraftRead() { failDraftRead = true; },
    /** Saved risk rules: every column, as the settings pages read them. */
    riskSettings() {
      fixture.trading_settings = [{
        rev: 3, instruments_rev: 1, time_zone: "UTC", anchor_zone: null, max_risk_pct: 1, discretion_risk_pct: 0.5, daily_stop_pct: -2, max_trades_per_day: null,
        max_open_risk_pct: null, drawdown_trigger_pct: -5, drawdown_reduced_pct: 0.5, drawdown_restore_fraction: 0.5, order_type: "any", stop_never_widened: true,
        sessions: [], execution_windows: [], news: null, risk_cap_mistake_tag_id: null,
      }];
    },
    /** Another tab saved first: this page's revision is now stale. */
    settingsChangedElsewhere() {
      (fixture.trading_settings![0] as { rev: number }).rev++;
    },
    reads,
    /** Hold matching reads until the returned function is called. */
    holdReads(match: (read: string) => boolean) {
      let release = () => {};
      hold = { match, until: new Promise<void>((r) => { release = r; }) };
      return () => { hold = null; release(); };
    },
    noAccounts() {
      fixture.accounts = [];
    },
    shellAccounts() {
      fixture.accounts = [...rows.accounts!, { ...rows.accounts![0], id: weekly.second, name: "Sterling", currency: "GBP" },
        { ...rows.accounts![0], id: uuid(39), name: "Euro", currency: "EUR" }];
    },
    /** Three imported trades: an ordinary unconfirmed stop, one that looks moved, and a winner with none. */
    importedStops() {
      const imported = { ...tradeRow(trade), source: "ctrader", stop_source: "inferred" };
      const none = { stop: null, stop_source: null, risk: null, r: null, r_status: "no-stop", result: null } as unknown as Partial<typeof imported>;
      trades.splice(0, trades.length, imported,
        { ...imported, id: stopTrades.moved, opened_at: "2026-11-18T08:30:00Z", closed_at: "2026-11-18T09:15:00Z", stop: 1.0849, risk: 100, r: 19.5 },
        { ...imported, id: stopTrades.none, opened_at: "2026-11-17T08:30:00Z", closed_at: "2026-11-17T09:15:00Z", ...none });
    },
    interruptibleTrade() {
      Object.assign(trades[0]!, { stop: null, risk: null, r: null, r_status: "no-stop" });
      rules.push({ ...rules[0], id: uuid(12), text: "Second check" });
    },
    previousGrade() {
      const gradedAt = "2026-11-19T10:00:00Z";
      snapshot = {
        schema: 1, gradedAt, outcome: "winner", discretionary: false, r: 1.95,
        riskCapPct: 1, riskPct: 1, model: { id: model, name: "Original model", passMark: 1 },
        score: { basis: "sections", passed: 1, total: 1 }, verdict: "ok",
        groups: [{ id: group, title: "Original section", graded: true, rules: [{
          id: uuid(10), text: "Original wording", appliesTo: "always", kind: "check", result: "met",
          mistakeTag: { id: weekly.tag, value: "Original tag" },
        }] }],
      };
      fixture.trade_reviews = [{
        trade_id: trade, model_id: model, graded_at: gradedAt, discretionary: false, snapshot,
        graded_r: 1.95, graded_net: 1950, graded_lots: 10, graded_closed_at: trades[0]!.closed_at,
      }];
      fixture.trade_rule_results = [{ trade_id: trade, rule_id: uuid(10), result: "met" }];
      writeDraft(trade, {
        modelId: model, discretionary: false, results: {}, reasons: {}, tagIds: [],
        emotion: "Calm", executionStars: 3, stopText: "",
      });
    },
    otherDeviceDraft() {
      writeDraft(trade, {
        modelId: model, discretionary: false, results: { [uuid(10)]: "missed", [uuid(20)]: "met" },
        reasons: {}, tagIds: [], emotion: "Calm", executionStars: 4, stopText: "1.084",
      });
    },
    weeklyReview(fallback = false) {
      fixture.accounts = [...rows.accounts!, { ...rows.accounts![0], id: weekly.second, name: "Second" }];
      fixture.progress_rules = ["journal-by", "playbook-match", "stop-loss-match", "max-loss-per-trade", "max-loss-per-day", "day-closed"]
        .map((key) => ({ key, enabled: false, rev: 1, limit_time: null }));
      fixture.note_folders = [{ id: uuid(39), kind: "trade", default_template_id: null }];
      fixture.notes = [{ ...base, id: uuid(40), trade_id: trade, folder_id: uuid(39), title: "Evidence", body: {
        type: "doc", content: [{ type: "paragraph", content: [{ type: "text", text: "Private weekly evidence" }] }],
      }, favorite: false, trashed_at: null }];
      fixture.tags = [{ ...base, id: weekly.tag, category_id: "mistakes", value: "Sample mistake", aliases: [] }];
      const discretionary = uuid(34), ungraded = uuid(35);
      const other = { ...tradeRow(trade), account_id: weekly.second, r: -1, net: -1000 };
      trades.push({ ...other, id: weekly.loss }, { ...other, id: weekly.mistake }, { ...other, id: discretionary, discretionary: true }, { ...other, id: ungraded });
      if (fallback) {
        trades.push(
          { ...other, id: weekly.prior, opened_at: "2026-10-25T22:00:00Z", closed_at: "2026-10-26T08:00:00Z" },
          { ...other, id: weekly.weekend, opened_at: "2026-11-06T16:00:00Z", closed_at: "2026-11-07T01:00:00Z" },
        );
      }
      const movement = fallback ? [weekly.prior, weekly.weekend] : [trade];
      fixture.trade_tags = [...movement, weekly.mistake, discretionary, ungraded, replayTrade].map((trade_id) => ({ trade_id, tag_id: weekly.tag }));
      fixture.trade_reviews = trades.filter((t) => t.id !== ungraded).map((t) => {
        const kept = t.id === weekly.loss;
        const verdict = t.discretionary ? "discretionary" : kept ? "ok" : "rule-break";
        const score = { basis: "sections", passed: kept ? 1 : 0, total: 1 };
        const groups = [{ id: group, graded: true, title: "Sample section", rules: [
          { id: uuid(10), kind: "check", text: "Sample check", result: kept ? "met" : "missed" },
        ] }];
        const snapshot = { schema: 1, groups, score, verdict, model: { id: model, name: "Sample", passMark: 1 }, discretionary: t.discretionary, r: t.r, gradedAt: t.closed_at };
        return { ...snapshot, snapshot, trade_id: t.id, model_id: model, graded_at: t.closed_at, a_plus: kept, pass_mark: 1, execution_stars: 3 };
      });
    },
    addScopedRules() {
      for (const [index, scope] of ["winner", "loser", "breakeven"].entries()) {
        rules.push({ ...rules[0], id: uuid(20 + index), text: `Sample ${scope}`, applies_to: scope });
      }
    },
    onboarding() {
      // Instruments saved first, no trading settings yet, and only a replay trade.
      fixture.trading_settings = [{ rev: 0, instruments_rev: 1 }];
      trades.splice(0, 1);
    },
    emptySession: () => trades.splice(1),
    close: async () => {
      server.close();
      server.closeAllConnections();
      await once(server, "close");
    },
  };
}
