#!/bin/bash
# Job Tracker launcher — the executable inside the .app bundle.
#
# Makes opening the tracker a single Dock click: brings the API up if it isn't
# already running, waits until it actually answers, then opens the UI in a
# chrome-less browser window so it reads as its own app rather than a tab.

APP_DIR="__APP_DIR__"
PORT=3001
URL="http://localhost:$PORT"
LOG="$APP_DIR/data/server.log"

# GUI apps launched from the Dock get a bare PATH — Finder does not run your
# shell profile — so node has to be found explicitly.
NODE=""
for candidate in /opt/homebrew/bin/node /usr/local/bin/node /usr/bin/node; do
  [ -x "$candidate" ] && NODE="$candidate" && break
done
if [ -z "$NODE" ] && [ -d "$HOME/.nvm/versions/node" ]; then
  NODE=$(find "$HOME/.nvm/versions/node" -maxdepth 3 -name node -type f -perm -u+x 2>/dev/null | sort -V | tail -1)
fi

fail() {
  osascript -e "display alert \"Job Tracker\" message \"$1\" as critical" >/dev/null 2>&1
  exit 1
}

[ -n "$NODE" ] || fail "Couldn't find Node.js. Install it (brew install node) and try again."
[ -d "$APP_DIR" ] || fail "The app folder moved. Expected it at: $APP_DIR"

is_up() { curl -fsS --max-time 2 "$URL/api/meta" >/dev/null 2>&1; }

if ! is_up; then
  [ -f "$APP_DIR/dist/index.html" ] || (cd "$APP_DIR" && "$NODE" ./node_modules/vite/bin/vite.js build >>"$LOG" 2>&1)

  mkdir -p "$APP_DIR/data"
  cd "$APP_DIR" || fail "Couldn't enter $APP_DIR"
  nohup "$NODE" server/index.js >>"$LOG" 2>&1 &

  # Wait for it to actually answer rather than assuming it came up.
  for _ in $(seq 1 40); do
    is_up && break
    sleep 0.25
  done
  is_up || fail "The server didn't start. Check the log at: $LOG"
fi

# If the tracker is already open, focus that window instead of stacking a new
# one — clicking a Dock icon twice should not give you two copies of the app.
focus_existing() {
  local app_name="$1"
  osascript >/dev/null 2>&1 <<OSA
    tell application "System Events"
      if not (exists process "$app_name") then error "not running"
    end tell
    tell application "$app_name"
      repeat with w in windows
        set i to 0
        repeat with t in tabs of w
          set i to i + 1
          if URL of t starts with "$URL" then
            set active tab index of w to i
            set index of w to 1
            activate
            return
          end if
        end repeat
      end repeat
      error "no window"
    end tell
OSA
}

# A dedicated window with no tabs or address bar. Falls back to the default
# browser if neither Chromium browser is installed.
for browser in "Google Chrome" "Brave Browser"; do
  bin="/Applications/$browser.app/Contents/MacOS/$browser"
  [ -x "$bin" ] || continue

  focus_existing "$browser" && exit 0

  # The browser has to be running already for the --app hand-off to return
  # promptly ("Opening in existing browser session"). If it isn't, this call
  # would *become* the browser process and never return. Backgrounding it
  # instead is not an option: launching from the Dock reaps the child when
  # this script exits, which silently opens no window at all.
  if ! pgrep -x "$browser" >/dev/null 2>&1; then
    open -a "$browser"
    for _ in $(seq 1 40); do
      pgrep -x "$browser" >/dev/null 2>&1 && break
      sleep 0.25
    done
  fi

  "$bin" --app="$URL" >/dev/null 2>&1
  exit 0
done

open "$URL"
