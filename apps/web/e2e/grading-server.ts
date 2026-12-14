import { createServer } from "node:http";
import { once } from "node:events";

// Only bind the loopback placeholder used by CI. Exercise the real proxy, loaders, actions and
// browser Storage client without a test-only route, a real session or an external database.
export const endpoint = "http://127.0.0.1:54321";
const uuid = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const user = { id: uuid(1), email: "trader@example.invalid" };
const account = uuid(2), replay = uuid(3), instrument = uuid(4), model = uuid(5), group = uuid(6);
export const trade = uuid(7), session = uuid(8), replayTrade = uuid(9);

export function sessionCookie(url: string) {
  const encode = (data: object) => Buffer.from(JSON.stringify(data)).toString("base64url");
  const exp = Math.floor(Date.now() / 1000) + 3600;
  const claims = { sub: user.id, email: user.email, exp, role: "authenticated" };
  const token = [encode({ alg: "HS256", typ: "JWT" }), encode(claims), encode({ fixture: true })].join(".");
  return { url, name: "sb-127-auth-token", value: "base64-" + encode({ user, access_token: token, refresh_token: "fixture", expires_at: exp }) };
}

const base = { archived_at: null, rev: 1 };
const rows: Record<string, object[]> = {
  allowlist: [{ email: user.email }],
  account_types: ["custom", "backtest"].map((category) => ({ id: category, name: category, category, is_backtest: category === "backtest" })),
  accounts: [account, replay].map((id) => ({
    id, user_id: user.id, name: id === account ? "Live" : "Replay", account_type_id: id === account ? "custom" : "backtest",
    status: "active", currency: "USD", base_balance: 100000, initial_balance: 100000, breakeven_r: 0.1, account_rules: null,
  })),
  trading_settings: [{ rev: 1, time_zone: "UTC", anchor_zone: "UTC", max_risk_pct: 1, drawdown_trigger_pct: null }],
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
    direction: "long", symbol: "EURUSD", opened_at: "2026-11-19T08:30:00Z", closed_at: "2026-11-19T09:15:00Z", exit_reason: "manual",
    entry: 1.085, stop: 1.084, target: null, lots: 10, risk: 1000, net: 1950, gross: 2000, commission: 50, swap: 0, r_status: "ok", r: 1.95,
    discretionary: false, session: null, window: null, mae: null, mfe: null,
  };
}

const attachment = (id: string) => ({
  id, path: `${user.id}/${id}.png`, mime: "image/png", size_bytes: 68, created_at: "2026-11-19T09:16:00Z",
});

export async function gradingServer() {
  const calls = { lists: 0, uploads: 0, registered: 0, signed: 0, batches: 0, saves: 0 };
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
    if (pathname.startsWith("/rest/v1/rpc/")) {
      let body = "";
      for await (const chunk of req) body += chunk;
      const args = JSON.parse(body);
      switch (pathname.split("/").pop()) {
        case "save_trade": trades.push(tradeRow(args.p_trade.id)); return json(1);
        case "save_review": calls.saves++; return json(2);
        case "save_grading_draft": return json(1);
        case "reserve_attachment": return json(attachment(args.p_id).path);
        case "register_attachment": calls.registered++; files.push(attachment(args.p_id)); return json(null);
        default: res.statusCode = 400; return json({ message: "Unexpected RPC" });
      }
    }
    const name = pathname.split("/").pop()!;
    if (name === "attachments" && searchParams.has("trade_id")) calls.lists++;
    const data = name === "attachments" ? files : name === "trades" ? trades : name === "rules" ? rules : rows[name] ?? [];
    const selected = data.filter((row) => ["id", "account_id", "backtest_session_id"].every((key) => {
      const filter = searchParams.get(key);
      return !filter || !/^(eq\.|in\.)/.test(filter) || filter.includes(String(Reflect.get(row, key)));
    }));
    return json(selected);
  });
  server.listen(54321, "127.0.0.1");
  await once(server, "listening");
  return {
    calls,
    addScopedRules() {
      for (const [index, scope] of ["winner", "loser", "breakeven"].entries()) {
        rules.push({ ...rules[0], id: uuid(20 + index), text: `Sample ${scope}`, applies_to: scope });
      }
    },
    emptySession: () => trades.splice(1),
    close: async () => {
      server.close();
      server.closeAllConnections();
      await once(server, "close");
    },
  };
}
