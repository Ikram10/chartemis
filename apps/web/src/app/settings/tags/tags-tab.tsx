import "server-only";
import { TagsSettings, type TagsTab } from "@/components/settings/pages";
import { tagRowsOf } from "@/lab/settings-data";
import { loadTaxonomyFor } from "@/lib/taxonomy/data";

const PATHS: Readonly<Record<TagsTab, string>> = { tags: "/settings/tags", categories: "/settings/tags/categories", versions: "/settings/tags/versions" };

/** One Settings → Tags tab on the saved taxonomy (Phase 3C-ii). No trades yet, so Used reads "—". */
export async function AppTagsTab({ tab }: { tab: TagsTab }) {
  const data = await loadTaxonomyFor(PATHS[tab]);
  const rows = tagRowsOf(data.content);
  return (
    <TagsSettings
      tab={tab}
      basePath="/settings/tags"
      tags={rows.tags}
      categories={rows.categories}
      note="Used counts start with your first trade."
      draftOpen={data.draft !== null}
      versions={data.versions.map((v) => ({ number: v.number, label: v.label, published: v.published, changeNote: v.changeNote, current: v.id === data.current.id }))}
    />
  );
}
