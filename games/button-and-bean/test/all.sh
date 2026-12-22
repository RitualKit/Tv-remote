#!/bin/sh
# Every headless test, side by side.
cd "$(dirname "$0")/.." || exit 1; t=$(mktemp -d); i=0
for c in "run.js" "net.js rules" "net.js meadow" "net.js kitchen" "net.js toybox" "net.js forest" "net.js sky" "physics.js rules" "physics.js meadow" "physics.js kitchen" "physics.js toybox" "physics.js forest" "physics.js sky"; do i=$((i+1)); ( node test/$c > $t/$i 2>&1 || touch $t/bad ) & done
wait; cat $t/[0-9] $t/[0-9][0-9]; [ ! -e $t/bad ]; r=$?; rm -r "$t"; exit $r
