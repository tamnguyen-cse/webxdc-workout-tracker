import { fileURLToPath } from "node:url";

import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { type Plugin, defineConfig } from "vite";

// base "./": the .xdc is served from its own root by the messenger, never from "/".
// manifest.toml and icon.png stay at the app root, where xdc-publish looks; build.sh adds
// them to the .xdc root beside the build.
/* Classic scripts Vite must not bundle, injected here rather than written in index.html, where
   Vite would try to bundle them and warn that it cannot.
   - webxdc.js: served by the messenger, never shipped. It defines window.webxdc and loads
     before the deferred app module runs. In a plain browser it is a harmless 404 and the app
     runs without webxdc.
   - data/seed.js (public/data/): sets window.WT_SEED, so Snaptic and a release can swap in real
     data without a rebuild. */
const classicScripts = (): Plugin => ({
  name: "classic-scripts",
  transformIndexHtml: () => [
    { tag: "script", attrs: { src: "webxdc.js" }, injectTo: "head" },
    { tag: "script", attrs: { src: "./data/seed.js" }, injectTo: "head" },
  ],
});

export default defineConfig({
  base: "./",
  plugins: [react(), tailwindcss(), classicScripts()],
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
