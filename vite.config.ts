import { fileURLToPath } from "node:url";

import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { type Plugin, defineConfig } from "vite";

// base "./": the .xdc is served from its own root by the messenger, never from "/".
// manifest.toml and icon.png stay at the app root, where xdc-publish looks; build.sh adds
// them to the .xdc root beside the build.
/* data/seed.js (public/data/) stays a classic script that sets window.WT_SEED, so Snaptic and a
   release can swap in real data without a rebuild. Injected here rather than written in
   index.html, where Vite would try to bundle it and warn that it cannot. */
const seedScript = (): Plugin => ({
  name: "seed-script",
  transformIndexHtml: () => [{ tag: "script", attrs: { src: "./data/seed.js" }, injectTo: "head" }],
});

export default defineConfig({
  base: "./",
  plugins: [react(), tailwindcss(), seedScript()],
  resolve: {
    alias: { "@": fileURLToPath(new URL("src", import.meta.url)) },
  },
  build: {
    target: "es2022",
    assetsInlineLimit: 0,
    // The .xdc loads from the device, never over a network, so one ~800 kB bundle (React, UI SDK
    // and the kit's WebGL engine) costs nothing that splitting it would save.
    chunkSizeWarningLimit: 1000,
  },
});
