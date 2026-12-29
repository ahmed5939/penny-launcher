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
    # Any program may read this item, so nothing waits for someone to click Allow.
    security add-generic-password -a "Penny Key" -s "Penny Safe Storage" -w "made-up-password" -A
    security add-generic-password -a "Penny" -s "Penny Safe Storage" -w "made-up-password" -A ;;
  *) data="$(cygpath -u "$APPDATA")/penny-native" ;;
esac
# On Windows npx sometimes crashes after Electron has finished, so what it saved is the answer.
log=$(mktemp)
npx --yes electron@44.0.0 "$root/scripts/old-app-sample" ${flags[@]+"${flags[@]}"} 2>&1 | tee "$log" || true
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
