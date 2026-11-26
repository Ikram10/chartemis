import type { Metadata } from "next";
import { BlueprintStep } from "@/components/accounts/add-flow/blueprint-step";

export const metadata: Metadata = { title: "Add account · Settings" };

export default function AddAccountBlueprint() {
  return <BlueprintStep />;
}
