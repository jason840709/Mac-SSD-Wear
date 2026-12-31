#!/bin/bash
set -euo pipefail
cd "$(dirname "$0")/.."
node --test tests/engine.test.js
node --check language.js
node --check ui.js
node --check visual.js
node --check sources.js
testdir="$(mktemp -d "${TMPDIR:?}/mac-ssd-wear-qa.XXXXXXXX")"
cleanup() {
  rm -f -- "$testdir/health" "$testdir/native" "$testdir/TestRecords/monitor.sqlite" "$testdir/TestRecords/session.lock"
  if [[ -d "$testdir/TestRecords" ]];then rmdir "$testdir/TestRecords";fi
  rmdir "$testdir"
}
trap cleanup EXIT
xcrun clang -fobjc-arc -Wall -Werror -fsyntax-only -mmacosx-version-min=13.0 main.m
xcrun clang -Wall -Werror tests/health.c -o "$testdir/health"
xcrun clang -Os -fobjc-arc tests/native.m -framework Cocoa -framework WebKit -framework CoreServices -framework JavaScriptCore -framework IOKit -framework DiskArbitration -framework UserNotifications -framework ServiceManagement -lsqlite3 -lz -o "$testdir/native"
cd "$testdir"
./health
./native
