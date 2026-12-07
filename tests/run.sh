#!/bin/sh
# Runs the current tests on a throwaway copy (some tests rewrite fixtures). Needs Node.js and Playwright with Chromium.
#   NODE_PATH=$(npm root -g) sh tests/run.sh
cd "$(dirname "$0")/.." || exit 1
TMP=$(mktemp -d); mkdir "$TMP/p"; cp -R index.html css js apps-script tests "$TMP/p/"
pass=0; fail=0
for f in tests/*.js; do
  if (cd "$TMP/p" && timeout 200 node "$f" >"$TMP/out.log" 2>&1); then pass=$((pass+1)); echo "ok    $f"; else fail=$((fail+1)); echo "FAIL  $f"; tail -5 "$TMP/out.log"; fi
done
rm -rf "$TMP"; echo "$pass passed, $fail failed"; [ "$fail" -eq 0 ]
