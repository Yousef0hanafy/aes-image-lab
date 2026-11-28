#!/usr/bin/env bash
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/../.." && pwd)"
TESTS="$ROOT/interop/tests"
PASS='SCE422e-Interop-Test-2026'

for spec in 'tux 385 455 tux-penguin.png' 'alice 343 592 alice.png'; do
  read -r name width height filename <<< "$spec"
  for mode in ECB CBC CTR; do
    lower="$(printf '%s' "$mode" | tr '[:upper:]' '[:lower:]')"
    node "$TESTS/create_node_reference_package.js" \
      "$TESTS/$name.rgb" "$width" "$height" "$mode" "$PASS" \
      "$TESTS/$name-$lower.aes" "$filename"
    python "$ROOT/interop/decrypt_aes_image.py" "$TESTS/$name-$lower.aes" \
      --password "$PASS" --output "$TESTS/$name-$lower-recovered.png"
  done
done

echo 'All six Node.js -> Python interoperability tests passed.'
