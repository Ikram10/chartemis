import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";

const FIREBASE_PROJECT_ID = "chartemis-75566";

export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: {
    port: 5173,
    proxy: {
      // Firebase Hosting serves the web-app config at /__/firebase/init.json.
      // In local dev we borrow it from the deployed site, so no config or .env file is needed.
      "/__": {
        target: `https://${FIREBASE_PROJECT_ID}.web.app`,
        changeOrigin: true,
      },
    },
  },
  build: {
    sourcemap: false,
    chunkSizeWarningLimit: 1200,
  },
});
