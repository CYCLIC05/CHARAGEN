#!/bin/bash
# Builds the Creatorize app for macOS (unsigned). Run from the repo root on a Mac with Node installed.
# The result is build/Creatorize.app. Unsigned: right-click the app and choose Open on first launch,
# or remove the quarantine attribute with: xattr -dr com.apple.quarantine build/Creatorize.app
set -euo pipefail
cd "$(dirname "$0")"

npx --no-install vite build

APP=build/Creatorize.app
rm -rf "$APP"
mkdir -p build
cp -R node_modules/electron/dist/Electron.app "$APP"

# Rename the binary and update the bundle metadata.
mv "$APP/Contents/MacOS/Electron" "$APP/Contents/MacOS/Creatorize"
PLIST="$APP/Contents/Info.plist"
/usr/libexec/PlistBuddy -c "Set :CFBundleName Creatorize" "$PLIST"
/usr/libexec/PlistBuddy -c "Set :CFBundleDisplayName Creatorize" "$PLIST" 2>/dev/null || /usr/libexec/PlistBuddy -c "Add :CFBundleDisplayName string Creatorize" "$PLIST"
/usr/libexec/PlistBuddy -c "Set :CFBundleExecutable Creatorize" "$PLIST"
/usr/libexec/PlistBuddy -c "Set :CFBundleIdentifier com.creatorize.desktop" "$PLIST"

# Remove the default app so Electron boots our package.
rm -f "$APP/Contents/Resources/default_app.asar"

APP_RESOURCES="$APP/Contents/Resources/app"
mkdir -p "$APP_RESOURCES"
for folder in dist styles tools documentary electron node_modules/three node_modules/gsap; do
  mkdir -p "$APP_RESOURCES/$(dirname "$folder")"
  cp -R "$folder" "$APP_RESOURCES/$folder"
done
find "$APP_RESOURCES/electron" -name '*.test.cjs' -delete
rm -f "$APP_RESOURCES/electron/flat-e2e.cjs" "$APP_RESOURCES/electron/flat-render-test.cjs" "$APP_RESOURCES/electron/build-video.cjs"

printf '{\n  "name": "creatorize-desktop",\n  "version": "%s",\n  "main": "electron/main.cjs"\n}\n' "$(node -p "require('./package.json').version")" > "$APP_RESOURCES/package.json"

echo "Creatorize.app built at $APP (unsigned)."
echo "First launch: right-click the app and choose Open, or clear quarantine with xattr -dr com.apple.quarantine."
echo "External tools the app needs: ffmpeg (+ffprobe) on PATH, e.g. 'brew install ffmpeg', and a whisper.cpp binary"
echo "configured in Settings > Word timing program (the bundled whisper-cli.exe is Windows-only)."
