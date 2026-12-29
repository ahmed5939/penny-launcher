#!/bin/bash
# Builds target/penny, with its graphics library in target/lib. Memory and CPU are capped.
set -euo pipefail
root=$(cd "$(dirname "$0")/.." && pwd)
cd "$root"
slim="$root/target/wgpu"
[ -f "$slim/lib/libwgpu_native.so" ] || scripts/build-wgpu.sh

cap=()
if systemctl --user show-environment >/dev/null 2>&1; then cap=(systemd-run --user --scope -q -p MemoryMax=6G -p CPUQuota=400%); fi
BLOOD_CC="$root/scripts/wgpu-clang" "${cap[@]}" "${BLOOD:-$HOME/.blood/bin/blood}" build app/penny --release -o target/penny
mkdir -p target/lib
cp "$slim/lib/libwgpu_native.so" target/lib/
