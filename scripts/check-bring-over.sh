#!/bin/bash
# Proves a built Penny opens accounts saved by real Electron. Build machines only: it writes to the
# real Penny folders. Usage: scripts/check-bring-over.sh <penny program>
set -euo pipefail
[ -n "${CI:-}" ] || { echo "This replaces saved accounts, so it only runs in CI." >&2; exit 1; }
penny=$1
root=$(cd "$(dirname "$0")/.." && pwd)
flags=()
case "$(uname -s)" in
  Linux) data="$HOME/.local/share/penny-native"; flags=(--no-sandbox --password-store=gnome-libsecret --ozone-platform=headless) ;;
  Darwin)
    data="$HOME/Library/Application Support/penny-native"
    # A keychain of our own, where Electron and Penny may both read the item: on a player's Mac the
    # system asks them to click Allow, and here nobody can.
    (mkdir -p "$TMPDIR/electron" && cd "$TMPDIR/electron" && npm init -y >/dev/null && npm install --no-fund --no-audit electron@44.0.0 && npx electron --version)
    electron="$TMPDIR/electron/node_modules/electron/dist/Electron.app/Contents/MacOS/Electron"
    allowed="apple-tool:,apple:,unsigned:"
    for program in "$electron" "$penny"; do
      allowed="$allowed,cdhash:$(codesign -dvvv "$program" 2>&1 | sed -n 's/^CDHash=//p')"
    done
    security create-keychain -p ci penny-ci.keychain
    security set-keychain-settings penny-ci.keychain
    security unlock-keychain -p ci penny-ci.keychain
    security list-keychains -d user -s penny-ci.keychain
    security default-keychain -s penny-ci.keychain
    for account in "Penny" "Penny Key"; do
      security add-generic-password -a "$account" -s "Penny Safe Storage" -w "made-up-password" -A penny-ci.keychain
    done
    security set-generic-password-partition-list -S "$allowed" -s "Penny Safe Storage" -k ci penny-ci.keychain >/dev/null ;;
  *) data="$(cygpath -u "$APPDATA")/penny-native" ;;
esac
# On Windows npx sometimes crashes after Electron has finished, so what it saved is the answer.
log=$(mktemp)
${electron:-npx --yes electron@44.0.0} "$root/scripts/old-app-sample" ${flags[@]+"${flags[@]}"} 2>&1 | tee "$log" || true
grep -q '^saved with Electron' "$log"
if [ -n "${APPDATA:-}" ]; then
  state="$(cygpath -u "$APPDATA")/Penny/Local State"
  ls -la "$state" && grep -o '"os_crypt":{[^}]\{0,60\}' "$state"
fi
"$penny" bring-over
python3 - "$data" <<'P' || python - "$data"
import json, os, sys
folder = sys.argv[1]
if os.name == 'nt' and folder.startswith('/'): folder = folder[1] + ':' + folder[2:]
accounts = json.load(open(os.path.join(folder, 'accounts.json'), encoding='utf-8'))
settings = json.load(open(os.path.join(folder, 'settings.json'), encoding='utf-8'))
assert [a['device_id'] for a in accounts] == ['device-1', 'device-2'], accounts
assert [a['custom_name'] for a in accounts] == ['Nickname 1', 'Nickname 2']
assert all(a['encrypted_secret'].startswith('enc:v2:') for a in accounts)
assert settings['launch']['extra_args'] == '-d3d12'
print('Both made-up accounts came over and were sealed again.')
P
