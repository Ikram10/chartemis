import { LabSavedNotesHost } from "./lab-saved-notes-host";

/**
 * The lab Notebook's twin of the signed-in layout's save notice (S3 Live): one host above every
 * `[view]`, so it stays mounted while the views change, as it does in the app.
 */
export default function LabNotebookLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      {children}
      <LabSavedNotesHost />
    </>
  );
}
