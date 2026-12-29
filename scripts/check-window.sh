#!/bin/bash
# Opens Penny on a build machine, checks it stays open and saves a picture of the screen.
# Usage: scripts/check-window.sh <penny program> <picture.png>
set -euo pipefail
penny=$1 picture=$2
# Signed out, and off the network: the made-up accounts from the last check must not reach Epic.
export PENNY_SAMPLE=1
cleanup() {
  if [ -n "${app:-}" ]; then kill "$app" 2>/dev/null || true; fi
  if [ -n "${screen:-}" ]; then kill "$screen" 2>/dev/null || true; fi
}
trap cleanup EXIT
check_alive() {
  if ! kill -0 "$app" 2>/dev/null; then
    code=0
    wait "$app" || code=$?
    echo "Penny closed on its own ($code)" >&2
    exit 1
  fi
}
case "$(uname -s)" in
  Linux)
    Xvfb :9 -screen 0 1400x900x24 >/dev/null 2>&1 & screen=$!
    export DISPLAY=:9; unset WAYLAND_DISPLAY; sleep 1 ;;
esac
"$penny" & app=$!
sleep 10
check_alive
case "$(uname -s)" in
  Linux)
    # Xvfb uses software Vulkan. The window can open several frames before the
    # background is uploaded. Sample the illustration on the right of Home.
    # The bare background has a few hundred colours, the art over 100,000.
    for attempt in {1..20}; do
      check_alive
      import -window root "$picture"
      colours=$(convert "$picture" -crop 650x320+620+85 -format '%k' info:)
      if [ "$colours" -gt 10000 ]; then break; fi
      echo "Waiting for Home artwork ($attempt, $colours colours)"
      sleep 2
    done
    if [ "$colours" -le 10000 ]; then
      echo "Home artwork did not appear in the packaged Linux window." >&2
      exit 1
    fi ;;
  Darwin) screencapture -x "$picture" ;;
  *) powershell -NoProfile -Command "Add-Type -AssemblyName System.Windows.Forms,System.Drawing; \$b=[System.Windows.Forms.Screen]::PrimaryScreen.Bounds; \$i=New-Object System.Drawing.Bitmap \$b.Width,\$b.Height; [System.Drawing.Graphics]::FromImage(\$i).CopyFromScreen(0,0,0,0,\$i.Size); \$i.Save('$(cygpath -w "$picture")')" ;;
esac
check_alive
echo "Penny stayed open."
