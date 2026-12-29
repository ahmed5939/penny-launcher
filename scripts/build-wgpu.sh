#!/bin/bash
# Builds the slim wgpu-native that Penny ships on Linux. The official build reserves about 190 MB
# of graphics memory and starts OpenGL, which Penny never uses.
# Needs git, clang and cargo. Usage: scripts/build-wgpu.sh [output folder]
set -euo pipefail
version=v29.0.1.1
commit=6aed50955d934ac36049ba8d002034841633ae02
root=$(cd "$(dirname "$0")/.." && pwd)
out=${1:-$root/target/wgpu}
work=$(mktemp -d "${TMPDIR:-/var/tmp}/penny-wgpu.XXXXXX")
trap 'rm -rf "$work"' EXIT

git clone -q --depth 1 --recurse-submodules --shallow-submodules -b "$version" https://github.com/gfx-rs/wgpu-native "$work/src"
cd "$work/src"
[ "$(git rev-parse HEAD)" = "$commit" ] || { echo "wgpu-native $version is not the expected commit" >&2; exit 1; }
sed -i 's/memory_hints: Default::default(),/memory_hints: wgt::MemoryHints::MemoryUsage,/' src/conv.rs
grep -q 'MemoryHints::MemoryUsage' src/conv.rs || { echo "wgpu-native changed: memory_hints was not found" >&2; exit 1; }

cap=()
if systemctl --user show-environment >/dev/null 2>&1; then cap=(systemd-run --user --scope -q -p MemoryMax=6G -p CPUQuota=400%); fi
"${cap[@]}" cargo build --release --locked --no-default-features --features wgsl,vulkan -j4

mkdir -p "$out/lib" "$out/include/webgpu"
cp target/release/libwgpu_native.so "$out/lib/"
cp ffi/wgpu.h ffi/webgpu-headers/webgpu.h "$out/include/webgpu/"
cp LICENSE* "$out/" 2>/dev/null || true
echo "wgpu-native $version -> $out"
