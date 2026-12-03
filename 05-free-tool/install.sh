#!/usr/bin/env bash
# Installs the free-tool skill (with its template). --project puts it in ./.claude instead.
set -euo pipefail
HERE="$(cd "$(dirname "$0")" && pwd)"
DEST="${CLAUDE_HOME:-$HOME/.claude}"
[ "${1:-}" = "--project" ] && DEST="$PWD/.claude"
mkdir -p "$DEST/skills"
rm -rf "$DEST/skills/free-tool"
cp -R "$HERE/skill/free-tool" "$DEST/skills/free-tool"
rm -rf "$DEST/skills/free-tool/template/data"
echo "Installed: $DEST/skills/free-tool"
echo 'Ask Claude: "build a free tool page for my product".'
