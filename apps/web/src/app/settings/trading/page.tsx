import { Suspense } from "react";
import { SettingsFrame } from "@/components/settings/settings-frame";
import { TradingSettingsView } from "@/components/settings/trading-settings";
import { Skeleton } from "@/components/ui/skeleton";
import { saveBreakevens } from "@/lib/accounts/actions";
import { loadAccounts } from "@/lib/accounts/data";
import { requireUser } from "@/lib/auth/user";

export default function TradingPage() {
  return (
    <SettingsFrame active="trading" title="Trading" description="What you trade and when a trade counts as breakeven." variant="app">
      <Suspense fallback={<Skeleton className="h-64" />}>
        <Trading />
      </Suspense>
    </SettingsFrame>
  );
}

async function Trading() {
  await requireUser("/settings/trading");
  const accounts = await loadAccounts();
  const active = accounts.filter((a) => a.status === "active").map(({ id, name, breakevenR }) => ({ id, name, breakevenR }));
  return <TradingSettingsView accounts={active} onSave={saveBreakevens} />;
}
