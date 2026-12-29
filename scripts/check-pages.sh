#!/bin/bash
# Render every registered screen with fictional profiles, without opening a desktop window.
# Usage: scripts/check-pages.sh /path/to/penny /path/to/screenshots
set -euo pipefail
app=${1:?Supply the packaged Penny executable}
out=${2:?Supply a screenshot directory}
root=$(cd "$(dirname "$0")/.." && pwd)
mkdir -p "$out"
export PENNY_SAMPLE=1
unset PENNY_SAMPLE_CAMPAIGN PENNY_SAMPLE_MISSIONS
routes=$(sed -n 's/.*NavItem { route: \.\([A-Za-z0-9_]*\),.*/\1/p' "$root/pkg/domain/nav.blood" | tr '[:upper:]' '[:lower:]')
count=$(printf '%s\n' "$routes" | sort -u | wc -l)
if [ -z "$routes" ] || [ "$count" -ne "$("$app" routes | wc -l)" ]; then
  echo 'The screen list does not match the packaged app.' >&2
  exit 1
fi
for route in $routes security entitlements cloudsaves rewind; do
  png="$out/$route.png"
  if ! output=$(PENNY_START_ROUTE="$route" "$app" --headless-render "$png" --frames 5600 2>&1) ||
      [[ "$output" != *"saved PNG:"* || "$output" != *"last frame:"* || ! -s "$png" ]]; then
    printf 'Failed to render %s\n%s\n' "$route" "$output" >&2
    exit 1
  fi
  echo "Rendered $route"
done
echo "Rendered $count screens and four account and library views."
