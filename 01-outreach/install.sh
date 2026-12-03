#!/usr/bin/env bash
# Installs the outreach skill with its kit (outreach.py and the examples) beside it.
# --project puts it in ./.claude instead of your home folder.
set -euo pipefail
HERE="$(cd "$(dirname "$0")" && pwd)"
DEST="${CLAUDE_HOME:-$HOME/.claude}"
[ "${1:-}" = "--project" ] && DEST="$PWD/.claude"
S="$DEST/skills/outreach"
mkdir -p "$DEST/skills"
rm -rf "$S"
cp -R "$HERE/skill/outreach" "$S"
mkdir -p "$S/kit"
cp "$HERE/outreach.py" "$HERE/outreach.example.toml" "$HERE/campaign.example.toml" "$HERE/leads.example.csv" "$S/kit/"
echo "Installed: $S (kit in $S/kit)"
echo 'Make an empty folder for your outreach, open Claude Code there and say: "set up the outreach skill".'
