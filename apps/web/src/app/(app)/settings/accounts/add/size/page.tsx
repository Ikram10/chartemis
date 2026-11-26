import type { Metadata } from "next";
import { SizeStep } from "@/components/accounts/add-flow/size-step";

export const metadata: Metadata = { title: "Add account: size and basics · Settings" };

export default function AddAccountSize() {
  return <SizeStep />;
}
