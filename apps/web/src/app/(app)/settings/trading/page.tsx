import type { Metadata } from "next";
import { Suspense } from "react";
import { SettingsFrame } from "@/components/settings/settings-frame";
import { TradingSettingsView } from "@/components/settings/trading-settings";
import { TradingSkeleton } from "@/components/accounts/skeletons";
import { saveBreakevens } from "@/lib/accounts/actions";
import { loadAccounts } from "@/lib/accounts/data";
import { loadForUser } from "@/lib/auth/user";

export const metadata: Metadata = { title: "Trading · Settings" };

export default function TradingPage() {
  return (
    <SettingsFrame active="trading" title="Trading" description="What you trade and when a trade counts as breakeven." variant="app">
      <Suspense fallback={<TradingSkeleton />}>
        <Trading />
      </Suspense>
    </SettingsFrame>
  );
}

async function Trading() {
  const { data: accounts } = await loadForUser("/settings/trading", loadAccounts);
  const active = accounts.filter((a) => a.status === "active").map(({ id, name, breakevenR }) => ({ id, name, breakevenR }));
  return <TradingSettingsView accounts={active} onSave={saveBreakevens} />;
}
