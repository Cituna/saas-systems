#!/usr/bin/env bash
# Installs into an empty temp HOME and runs the checker and the payload builder from there.
set -euo pipefail
HERE="$(cd "$(dirname "$0")" && pwd)"
T="$(mktemp -d)"; trap 'rm -rf "$T"' EXIT
HOME="$T/home" CLAUDE_HOME="$T/home/.claude" bash "$HERE/install.sh" >/dev/null
SKILL="$T/home/.claude/skills/social-posting"
cd "$T"
cp "$HERE/examples/"*.json .
echo "== good batch"
python3 "$SKILL/check_posts.py" posts.example.json --now 2027-02-01T00:00 --payload channels.example.json
test -s payload.json
python3 -c "import json; p=json.load(open('payload.json')); assert p['draft'] and len(p['posts'])==2; print('payload: draft batch of', len(p['posts']), 'posts')"
echo "== bad batch (must fail)"
if python3 "$SKILL/check_posts.py" bad.example.json --now 2027-02-01T00:00 >bad.out; then echo "FAIL: bad batch passed"; exit 1; fi
grep -c ERROR bad.out | xargs echo "errors caught:"
echo "== unit tests"
python3 -m unittest discover -s "$HERE/tests" 2>&1 | tail -3
echo "SELFTEST OK"
