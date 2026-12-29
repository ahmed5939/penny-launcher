#!/bin/bash
# Opens Penny on a build machine, checks it stays open and saves a picture of the screen.
# Usage: scripts/check-window.sh <penny program> <picture.png>
set -euo pipefail
penny=$1 picture=$2
# Signed out, and off the network: the made-up accounts from the last check must not reach Epic.
export PENNY_SAMPLE=1
case "$(uname -s)" in
  Linux)
    Xvfb :9 -screen 0 1400x900x24 >/dev/null 2>&1 & screen=$!
    export DISPLAY=:9; unset WAYLAND_DISPLAY; sleep 1 ;;
esac
"$penny" & app=$!
sleep 10
alive=yes; kill -0 "$app" 2>/dev/null || alive=no
case "$(uname -s)" in
  Linux) import -window root "$picture" ;;
  Darwin) screencapture -x "$picture" ;;
  *) powershell -NoProfile -Command "Add-Type -AssemblyName System.Windows.Forms,System.Drawing; \$b=[System.Windows.Forms.Screen]::PrimaryScreen.Bounds; \$i=New-Object System.Drawing.Bitmap \$b.Width,\$b.Height; [System.Drawing.Graphics]::FromImage(\$i).CopyFromScreen(0,0,0,0,\$i.Size); \$i.Save('$(cygpath -w "$picture")')" ;;
esac
if [ "$alive" = no ]; then code=0; wait "$app" || code=$?; echo "Penny closed on its own ($code)" >&2; exit 1; fi
kill "$app" 2>/dev/null || true
[ -z "${screen:-}" ] || kill "$screen"
echo "Penny stayed open."
