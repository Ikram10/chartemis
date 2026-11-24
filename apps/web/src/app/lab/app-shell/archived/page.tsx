import { LAB_NOW } from "@/components/dashboard/dashboard-page";
import { ArchiveControl } from "@/components/settings/account-controls";
import { ArchivedAccountView } from "@/components/settings/accounts";
import { SettingsFrame } from "@/components/settings/settings-frame";
import { FTMO_ACCOUNT } from "@/lab/settings-data";

/** An archived account: rename or restore only (Q89). Fixture data; nothing is saved. */
export default function LabAppShellArchived() {
  const account = { ...FTMO_ACCOUNT, status: "archived" as const };
  return (
    <SettingsFrame active="accounts" title={account.name} description="Account details and the firm's rules." variant="app" now={LAB_NOW}>
      <ArchivedAccountView account={account} typeName={account.typeId} basePath="/lab/app-shell" restore={<ArchiveControl id={account.id} name={account.name} status={account.status} />} />
    </SettingsFrame>
  );
}
