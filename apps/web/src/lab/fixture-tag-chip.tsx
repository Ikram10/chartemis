import { TagChip, type TagChipProps } from "@/components/tag-chip";
import { fixtureTagDescription } from "./fixture-tags";

/** A fixture tag with its playbook description from the London/NY FX tag library (lab screens only). */
export function FixtureTagChip(props: TagChipProps) {
  return <TagChip {...props} description={props.description ?? fixtureTagDescription(props.category, props.value)} />;
}
