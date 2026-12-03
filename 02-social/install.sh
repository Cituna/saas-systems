#!/usr/bin/env bash
# Installs the social-posting skill. --project puts it in ./.claude instead of your home folder.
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
place_skill "$HERE/skill/social-posting" "$DEST/skills/social-posting"
echo "Installed: $DEST/skills/social-posting"
cat <<'MSG'

Next, connect PostWharf (once):
  1. Sign up at https://postwharf.com (7 days free), connect your channels, copy the workspace key
     from the API keys screen.
  2. export POSTWHARF_API_KEY=...   (put it in your shell profile)
     claude mcp add --transport http wharf https://mcp.postwharf.com/mcp \
       --header "Authorization: Bearer $POSTWHARF_API_KEY"
Then ask Claude: "turn this into posts for this week".
MSG
