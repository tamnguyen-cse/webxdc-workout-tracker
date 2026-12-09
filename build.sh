#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")"

# Packs the Vite build (dist/, from `pnpm build`) into a webxdc app: the build plus the root's
# manifest.toml, icon.png and LICENSE, all at the zip's root. `pnpm xdc` builds, then runs this.
out="workout-tracker.xdc"
if [[ ! -f dist/index.html ]]; then
  echo "dist/index.html is missing: run 'pnpm build' (or 'pnpm xdc') first" >&2
  exit 1
fi
if [[ -e "$out" ]]; then trash "$out"; fi
cp manifest.toml icon.png LICENSE dist/
(cd dist && zip -9 -r -X "../$out" . -x '*.DS_Store')
unzip -l "$out" | tail -3
