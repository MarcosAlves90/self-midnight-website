#!/bin/bash
set -euo pipefail
old=5d6e680addc490ed534e85bcb5f4cb6c281f762a
current=$(git rev-parse --show-toplevel)
test "${FIRESTORE_EMULATOR_HOST-}" = 127.0.0.1:18557
test "${FIREBASE_PROJECT_ID-}" = demo-midnight-636-storage-probe
test "${MIDNIGHT_OWNED_EFFECT_PROBE-}" = 1
test -x "$current/node_modules/.bin/vitest"
cmp "$current/package-lock.json" <(git -C "$current" show "$old:package-lock.json")
scratch=$(mktemp -d)
trap 'rm -rf -- "$scratch"' EXIT
git -C "$current" archive "$old" | tar -xf - -C "$scratch"
ln -s "$current/node_modules" "$scratch/node_modules"
cd "$scratch"
target=tools/benchmarks/item-effect-storage/historical-client.local.test.ts
mkdir -p "$(dirname "$target")"
cp "$current/$target" "$target"
export MIDNIGHT_HISTORICAL_SOURCE="$old"
./node_modules/.bin/vitest run "$target"
