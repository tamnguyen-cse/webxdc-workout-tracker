import { fileURLToPath } from "node:url";

import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { type Plugin, defineConfig } from "vite";

/* Classic scripts Vite must not bundle, injected here rather than written in index.html, where
   Vite would try to bundle them and warn that it cannot.
   - webxdc.js: served by the messenger, never shipped. It defines window.webxdc and loads
     before the deferred app module runs. In a plain browser it is a harmless 404 and the app
     runs without webxdc. Snaptic's packer replaces it with its own.
   - data/seed.js: sets window.WT_SEED, so Snaptic and a release can swap in real data without
     a rebuild. */
const classicScripts = (): Plugin => ({
  name: "classic-scripts",
  transformIndexHtml: () => [
    { tag: "script", attrs: { src: "webxdc.js" }, injectTo: "head" },
    { tag: "script", attrs: { src: "data/seed.js" }, injectTo: "head" },
  ],
});

// Vite writes "./script.js"; the Snaptic packer takes only plain relative paths, never a "."
// segment.
const plainPaths: Plugin = {
  name: "plain-relative-paths",
  apply: "build",
  transformIndexHtml: {
    order: "post",
    handler: (html) => html.replaceAll(/(src|href)="\.\//g, '$1="'),
  },
};

// The Snaptic bot packs this folder as it is and runs no build (snaptic AGENTS.md, invariants 1
// and 7), so the build makes the shape it accepts: index.html, one script.js, one style.css,
// every reference a plain relative path. `pnpm build` copies them from dist/ to the app root.
// The page source lives in src/.
export default defineConfig({
  root: "src",
  base: "",
  // data/ and icon.png, linked from the app root, for the dev server.
  publicDir: "../public",
  plugins: [react(), tailwindcss(), classicScripts(), plainPaths],
  resolve: {
    alias: { "@": fileURLToPath(new URL("src", import.meta.url)) },
  },
  build: {
    target: "es2022",
    outDir: "../dist",
    emptyOutDir: true,
    modulePreload: false,
    // No asset files: the package carries only the root files plus js/ and css/.
    assetsInlineLimit: Number.POSITIVE_INFINITY,
    cssCodeSplit: false,
    // One bundle by design (React, UI SDK, the kit's WebGL engine): the .xdc loads from the
    // device, never over a network.
    chunkSizeWarningLimit: 1000,
    rollupOptions: {
      output: {
        codeSplitting: false,
        entryFileNames: "script.js",
        assetFileNames: "style.css",
      },
    },
  },
});
