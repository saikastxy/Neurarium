#!/bin/bash
set -euo pipefail
cd "$(dirname "$0")/.."

if [[ ! -s web/index.html ]]; then
  echo '缺少 web/index.html，请先构建前端。' >&2
  exit 1
fi

mkdir -p dist
target=dist/Neurarium.app
stage=$(mktemp -d dist/.Neurarium.XXXXXX)
trap 'rm -rf "$stage"' EXIT
app="$stage/Neurarium.app"
contents="$app/Contents"
mkdir -p "$contents/MacOS" "$contents/Resources"
cp native/Info.plist "$contents/"
ditto --norsrc --noextattr web "$contents/Resources/web"
node scripts/build-mcp.mjs "$contents/Resources/mcp"
cp docs/MCP.md "$contents/Resources/mcp/"
if [[ -s assets/AppIcon.icns ]]; then
  cp assets/AppIcon.icns "$contents/Resources/"
  plutil -insert CFBundleIconFile -string AppIcon.icns "$contents/Info.plist"
fi

xcrun --sdk macosx clang -arch arm64 -mmacosx-version-min=13.0 -O2 -fobjc-arc -Wall -Wextra \
  -framework AppKit -framework WebKit -framework UniformTypeIdentifiers -framework ImageIO \
  native/main.m native/LibraryStore.m -o "$contents/MacOS/Neurarium"
plutil -lint "$contents/Info.plist"
codesign --force --sign - --timestamp=none "$app"
codesign --verify --strict "$app"

# Replace only a previously built copy, after the new bundle passes verification.
if [[ -e "$target" ]]; then
  if [[ $(plutil -extract CFBundleIdentifier raw "$target/Contents/Info.plist") != local.neuroscope.desktop ]]; then
    echo "目标位置已有其他文件，无法替换 $target" >&2
    exit 1
  fi
  mv "$target" "$stage/previous.app"
fi
if ! mv "$app" "$target"; then
  if [[ -d "$stage/previous.app" ]]; then mv "$stage/previous.app" "$target"; fi
  exit 1
fi
echo "$PWD/$target"
