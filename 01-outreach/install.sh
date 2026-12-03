#!/usr/bin/env bash
# Installs the outreach skill with its kit (outreach.py and the examples) beside it.
# --project puts it in ./.claude instead of your home folder.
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
S="$DEST/skills/outreach"
mkdir -p "$DEST/skills"
place_skill "$HERE/skill/outreach" "$S"
mkdir -p "$S/kit"
cp "$HERE/outreach.py" "$HERE/outreach.example.toml" "$HERE/campaign.example.toml" "$HERE/leads.example.csv" "$S/kit/"
echo "Installed: $S (kit in $S/kit)"
echo 'Make an empty folder for your outreach, open Claude Code there and say: "set up the outreach skill".'
