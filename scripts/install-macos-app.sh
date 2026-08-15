#!/bin/bash
# Builds "Job Tracker.app" into ~/Applications so the tracker can live in the
# Dock. Re-run it any time you move the project or reinstall macOS.
set -euo pipefail

PROJECT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
APP="$HOME/Applications/Job Tracker.app"

echo "Project:  $PROJECT_DIR"
echo "Bundle:   $APP"

command -v node >/dev/null || { echo "Node.js not found. brew install node"; exit 1; }

# The launcher serves the built UI, so make sure dist/ exists.
if [ ! -f "$PROJECT_DIR/dist/index.html" ]; then
  echo "Building the UI…"
  (cd "$PROJECT_DIR" && npm run build)
fi

rm -rf "$APP"
mkdir -p "$APP/Contents/MacOS" "$APP/Contents/Resources"

# Bake the absolute project path into the launcher — a Dock-launched app has no
# working directory of its own.
sed "s|__APP_DIR__|$PROJECT_DIR|" "$PROJECT_DIR/scripts/launcher.sh" \
  > "$APP/Contents/MacOS/JobTracker"
chmod +x "$APP/Contents/MacOS/JobTracker"

if [ -f "$PROJECT_DIR/scripts/JobTracker.icns" ]; then
  cp "$PROJECT_DIR/scripts/JobTracker.icns" "$APP/Contents/Resources/JobTracker.icns"
fi

cat > "$APP/Contents/Info.plist" <<'PLIST'
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>CFBundleName</key><string>Job Tracker</string>
  <key>CFBundleDisplayName</key><string>Job Tracker</string>
  <key>CFBundleIdentifier</key><string>com.slsabilhassan.jobtracker</string>
  <key>CFBundleVersion</key><string>1.0</string>
  <key>CFBundleShortVersionString</key><string>1.0</string>
  <key>CFBundleExecutable</key><string>JobTracker</string>
  <key>CFBundleIconFile</key><string>JobTracker</string>
  <key>CFBundlePackageType</key><string>APPL</string>
  <key>LSMinimumSystemVersion</key><string>11.0</string>
  <!-- Agent app: the launcher hands off to the browser and exits, so it should
       never leave a stale bouncing icon in the Dock. -->
  <key>LSUIElement</key><true/>
  <key>NSHighResolutionCapable</key><true/>
</dict>
PLIST
echo '</plist>' >> "$APP/Contents/Info.plist"

# Nudge Launch Services so Finder and the Dock pick up the icon right away.
LSREGISTER=/System/Library/Frameworks/CoreServices.framework/Frameworks/LaunchServices.framework/Support/lsregister
[ -x "$LSREGISTER" ] && "$LSREGISTER" -f "$APP" || true
touch "$APP"

echo
echo "Done. Open it with:  open -a \"Job Tracker\""
echo "To pin it: launch it once, then right-click its Dock icon → Options → Keep in Dock."
echo "(Or drag \"$APP\" onto the Dock.)"
