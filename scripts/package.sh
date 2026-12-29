#!/bin/bash
# Packs a built Penny into dist/. Usage: scripts/package.sh <windows-x64|macos-arm64|linux-x64|linux-arm64>
set -euo pipefail
target=$1
root=$(cd "$(dirname "$0")/.." && pwd)
cd "$root"
version=$(sed -n 's/^pub const APP_VERSION: str = "\(.*\)"/\1/p' pkg/domain/domain.blood)
name="penny-$version-$target"
rm -rf "dist/$name"
mkdir -p "dist/$name"

# Only what the program opens: the rest of assets/ is source material.
copy_assets() {
  mkdir -p "$1/assets"
  cp -R assets/brand assets/data assets/fonts assets/images assets/rare_finder assets/addons "$1/assets/"
  rm -f "$1/assets/data/terminal_codes.json"
}

case "$target" in
  windows-*)
    cp target/penny.exe LICENSE "dist/$name/"
    # A fresh Windows does not have the C++ runtime, and Microsoft allows shipping it beside a program.
    runtime=$(ls -d "/c/Program Files/Microsoft Visual Studio/2022/"*/VC/Redist/MSVC/14.*/x64/Microsoft.VC143.CRT/vcruntime140.dll | tail -1)
    cp "$runtime" "dist/$name/"
    copy_assets "dist/$name"
    (cd dist && 7z a -tzip -mx=7 "$name.zip" "$name" >/dev/null) ;;
  macos-*)
    app="dist/$name/Penny.app/Contents"
    mkdir -p "$app/MacOS" "$app/Resources"
    cp target/penny "$app/MacOS/penny"
    cp assets/brand/penny.icns LICENSE "$app/Resources/"
    copy_assets "$app/Resources"
    sed "s/@VERSION@/${version%%-*}/" scripts/Info.plist > "$app/Info.plist"
    codesign --force --deep --sign - "dist/$name/Penny.app"
    (cd "dist/$name" && ditto -c -k --keepParent Penny.app "../$name.zip") ;;
  linux-*)
    cp target/penny LICENSE "dist/$name/"
    mkdir -p "dist/$name/lib"
    cp target/lib/libwgpu_native.so "dist/$name/lib/"
    cp target/wgpu/LICENSE.MIT "dist/$name/lib/LICENSE.wgpu-native"
    copy_assets "dist/$name"
    tar -C dist -czf "dist/$name.tar.gz" "$name" ;;
  *) echo "unknown target $target" >&2; exit 2 ;;
esac
echo "$name"
