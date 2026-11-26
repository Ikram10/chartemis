import type { Metadata } from "next";
import { SizeStep } from "@/components/accounts/add-flow/size-step";

export const metadata: Metadata = { title: "Promote account · Settings" };

export default function PromoteSize() {
  return <SizeStep />;
}
