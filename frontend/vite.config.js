
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";

export default defineConfig({
  plugins: [react(), tailwindcss()],

  server: {
    proxy: {
      "/api/forecasting": {
        target:
          "https://marketlens-api-487300511969.us-central1.run.app",
        changeOrigin: true,
        secure: true,
        rewrite: (path) =>
          path.replace(/^\/api\/forecasting/, ""),
      },

      "/api": {
        target:
          "https://marketlens-api-643561615020.us-central1.run.app",
        changeOrigin: true,
        secure: true,
        rewrite: (path) => path.replace(/^\/api/, ""),
      },
    },
  },

  // The root Dockerfile serves the build with `vite preview` (which reuses
  // server.proxy above). Without this, preview rejects any Host header
  // other than localhost, so a deployed domain would get a 403.
  preview: {
    allowedHosts: true,
  },
});
