import type { Metadata } from "next";
import { RulesStep } from "@/components/accounts/add-flow/rules-step";

export const metadata: Metadata = { title: "Add account: rules · Settings" };

export default function AddAccountRules() {
  return <RulesStep />;
}
