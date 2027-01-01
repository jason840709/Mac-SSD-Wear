#!/bin/bash
set -euo pipefail
cd "$(dirname "$0")"
out="${1:-$PWD/dist}"
if [[ -e "$out" && ! -d "$out" ]];then exit 2;fi
mkdir -p "$out"
out="$(cd "$out" && pwd -P)"
if [[ "$(stat -f %d "$out")" != "$(stat -f %d /System/Volumes/Data)" ]]; then
  echo '請選擇內建磁碟上的建置目錄。' >&2
  exit 1
fi
name="Mac SSD Wear"
options=(-arch arm64 -arch x86_64)
if [[ "${2:-}" == "--qa" ]];then
  name="Mac SSD Wear QA"
  options=(-DQA)
fi
app="$out/$name.app"
if [[ -e "$app" ]];then
  echo '目的地已有同名 App，請改用空目錄。' >&2
  exit 1
fi
mkdir -p "$app/Contents/"{MacOS,Resources}
cp Info.plist "$app/Contents/"
if [[ "$name" == *QA ]];then
  cp tests/fixtures.js "$app/Contents/Resources/"
  plutil -replace CFBundleIdentifier -string io.github.jason840709.MacSSDWear.qa "$app/Contents/Info.plist"
fi
cp -R en.lproj zh-Hant.lproj "$app/Contents/Resources/"
cp LICENSE Dock.icns Drive.png endurance.js engine.js language.js sources.js "$app/Contents/Resources/"
/usr/bin/awk '/^<script>\/\*SOURCES\*\//{print "<script>";while ((getline line < "language.js")>0)print line;while ((getline line < "sources.js")>0)print line;while ((getline line < "visual.js")>0)print line;while ((getline line < "ui.js")>0)print line;print "</script>";next}1' dashboard.html > "$app/Contents/Resources/dashboard.html"
grep -q 'function render(m)' "$app/Contents/Resources/dashboard.html"
xcrun clang -fobjc-arc -Os -Wall -Werror -mmacosx-version-min=13.0 "${options[@]}" main.m \
  -framework Cocoa -framework WebKit -framework CoreServices -framework JavaScriptCore -framework IOKit -framework DiskArbitration -framework UserNotifications -framework ServiceManagement -lsqlite3 -lz \
  -o "$app/Contents/MacOS/MacSSDWear"
codesign --force --sign - --timestamp=none "$app"
codesign --verify --strict --all-architectures "$app"
echo "$app"
