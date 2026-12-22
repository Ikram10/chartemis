import { PanelSkeleton } from "@/components/states";

/** A tab's body while it loads; the session's header and tabs stay (the layout). */
export default function SessionTabLoading() {
  return (
    <PanelSkeleton label="Loading" className="h-[520px]" />
  );
}
