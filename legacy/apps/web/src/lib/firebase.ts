import { initializeApp, type FirebaseApp, type FirebaseOptions } from "firebase/app";
import { getAuth, type Auth } from "firebase/auth";
import {
  initializeFirestore,
  persistentLocalCache,
  persistentMultipleTabManager,
  type Firestore,
} from "firebase/firestore";

export interface FirebaseServices {
  app: FirebaseApp;
  auth: Auth;
  db: Firestore;
}

let services: Promise<FirebaseServices> | null = null;

/**
 * Loads the web-app config from Firebase Hosting's reserved URL (/__/firebase/init.json).
 * In local dev, Vite proxies that URL to the deployed site (see vite.config.ts).
 * The config is not a secret: access is enforced by Firestore rules + the allowlist.
 */
export function getFirebase(): Promise<FirebaseServices> {
  services ??= (async () => {
    const res = await fetch("/__/firebase/init.json");
    if (!res.ok) {
      throw new Error(
        `Could not load Firebase config (HTTP ${res.status}). Deploy once with "npm run deploy", ` +
          "and check a Web app is registered in Firebase → Project settings.",
      );
    }
    const config = (await res.json()) as FirebaseOptions;
    const app = initializeApp(config);
    const auth = getAuth(app);
    const db = initializeFirestore(app, {
      localCache: persistentLocalCache({ tabManager: persistentMultipleTabManager() }),
    });
    return { app, auth, db };
  })();
  return services;
}
