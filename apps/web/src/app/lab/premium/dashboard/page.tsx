import { Suspense } from "react";
import { DashboardPage } from "@/components/dashboard/dashboard-page";
import { Preview } from "@/lab/premium/preview";

async function Comparison({ searchParams }: PageProps<"/lab/premium/dashboard">) {
  const { variant, marble } = await searchParams;
  if (variant !== "b" && variant !== "c") return <DashboardPage />;
  return <Preview variant={variant} brass={variant === "c" && marble === "brass"} />;
}

export default function Page(props: PageProps<"/lab/premium/dashboard">) {
  return <Suspense fallback={null}><Comparison {...props} /></Suspense>;
}
