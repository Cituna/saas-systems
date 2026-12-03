#!/usr/bin/env bash
# Installs the free-tool skill (with its template). --project puts it in ./.claude instead.
set -euo pipefail
HERE="$(cd "$(dirname "$0")" && pwd)"
DEST="${CLAUDE_HOME:-$HOME/.claude}"
[ "${1:-}" = "--project" ] && DEST="$PWD/.claude"
MARK=".installed-by-saas-systems"
# A same-named skill this kit did not install is moved to skill-backups, never deleted. It goes
# outside skills/, or Claude Code would load the backup as a second skill.
place_skill() {
  local src="$1" dst="$2"
  if [ -e "$dst" ] && [ ! -e "$dst/$MARK" ]; then
    local bak="$DEST/skill-backups/$(basename "$dst")-$(date +%Y%m%d-%H%M%S)"
    mkdir -p "$DEST/skill-backups" && mv "$dst" "$bak" && echo "kept your existing $(basename "$dst") skill in $bak"
  fi
  rm -rf "$dst"; cp -R "$src" "$dst"; touch "$dst/$MARK"
}
mkdir -p "$DEST/skills"
place_skill "$HERE/skill/free-tool" "$DEST/skills/free-tool"
rm -rf "$DEST/skills/free-tool/template/data"
echo "Installed: $DEST/skills/free-tool"
echo 'Ask Claude: "build a free tool page for my product".'
