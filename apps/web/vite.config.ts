import { defineConfig, Plugin } from "vite";
import react from "@vitejs/plugin-react";
import { readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

function injectBuiltAssetsIntoSw(): Plugin {
  return {
    name: "inject-built-assets-sw",
    closeBundle() {
      const distDir = join(process.cwd(), "dist");
      const swPath = join(distDir, "sw.js");
      const assetsDir = join(distDir, "assets");
      try {
        const builtFiles = readdirSync(assetsDir)
          .filter((f) => f.endsWith(".js") || f.endsWith(".css") || f.endsWith(".woff2") || f.endsWith(".woff"))
          .map((f) => `/assets/${f}`);
        if (builtFiles.length === 0) return;
        const sw = readFileSync(swPath, "utf-8");
        const updated = sw.replace(
          "const PRECACHE_URLS = [",
          `const PRECACHE_URLS = [\n  ${builtFiles.map((f) => JSON.stringify(f)).join(",\n  ")},`
        );
        writeFileSync(swPath, updated, "utf-8");
      } catch {
        // ignore in dev or missing dist
      }
    },
  };
}

export default defineConfig({
  plugins: [react(), injectBuiltAssetsIntoSw()],
  server: {
    port: 5173,
    proxy: {
      "/api": {
        target: "http://127.0.0.1:8787",
        changeOrigin: true,
      },
      "/ws": {
        target: "ws://127.0.0.1:8787",
        ws: true,
      },
    },
  },
  build: {
    outDir: "dist",
    sourcemap: false,
  },
});
