#!/usr/bin/env bash
# Installs the social-posting skill. --project puts it in ./.claude instead of your home folder.
set -euo pipefail
HERE="$(cd "$(dirname "$0")" && pwd)"
DEST="${CLAUDE_HOME:-$HOME/.claude}"
[ "${1:-}" = "--project" ] && DEST="$PWD/.claude"
mkdir -p "$DEST/skills"
rm -rf "$DEST/skills/social-posting"
cp -R "$HERE/skill/social-posting" "$DEST/skills/social-posting"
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
