#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")"

# The Prism build, kept working while the app moves to liquid glass (the repo root). Packs this
# folder's files with the root's manifest.toml, icon.png and LICENSE into prism/workout-tracker.xdc.
out="workout-tracker.xdc"
if [[ -e "$out" ]]; then trash "$out"; fi
cp ../manifest.toml ../LICENSE .
trap 'trash manifest.toml LICENSE' EXIT
zip -9 -r -X "$out" index.html script.js style.css manifest.toml icon.png LICENSE css js data/seed.js \
  -x '*.DS_Store'
unzip -l "$out" | tail -3
