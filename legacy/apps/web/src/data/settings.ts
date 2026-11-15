import { doc, getDoc, setDoc, serverTimestamp, type Firestore } from "firebase/firestore";
import { RULES, RULES_VERSION, TAXONOMY, TAXONOMY_VERSION } from "@chartemis/core";

/** Firestore cannot store `undefined`; JSON round-trip strips it and readonly markers. */
const plain = <T>(v: T): T => JSON.parse(JSON.stringify(v)) as T;

export const rulesRef = (db: Firestore, uid: string) => doc(db, "users", uid, "settings", "rules");
export const taxonomyRef = (db: Firestore, uid: string) => doc(db, "users", uid, "settings", "taxonomy");

export interface SeedResult {
  rules: "created" | "existing";
  taxonomy: "created" | "existing";
}

/**
 * First sign-in: copy the doc-seeded rules and taxonomy into the user's settings.
 * Existing settings are never overwritten (spec §Scope: settings document is the live source).
 */
export async function ensureSettingsSeeded(db: Firestore, uid: string): Promise<SeedResult> {
  const [rulesSnap, taxSnap] = await Promise.all([getDoc(rulesRef(db, uid)), getDoc(taxonomyRef(db, uid))]);
  const result: SeedResult = { rules: "existing", taxonomy: "existing" };

  if (!rulesSnap.exists()) {
    await setDoc(rulesRef(db, uid), { ...plain(RULES), seededVersion: RULES_VERSION, seededAt: serverTimestamp() });
    result.rules = "created";
  }
  if (!taxSnap.exists()) {
    await setDoc(taxonomyRef(db, uid), {
      version: TAXONOMY_VERSION,
      categories: plain(TAXONOMY),
      seededAt: serverTimestamp(),
    });
    result.taxonomy = "created";
  }
  return result;
}
