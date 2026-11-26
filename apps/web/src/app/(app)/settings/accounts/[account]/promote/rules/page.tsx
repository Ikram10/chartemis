import type { Metadata } from "next";
import { RulesStep } from "@/components/accounts/add-flow/rules-step";

export const metadata: Metadata = { title: "Promote account: rules · Settings" };

export default function PromoteRules() {
  return <RulesStep />;
}
