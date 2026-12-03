#!/usr/bin/env bash
# Installs the kit into an empty temp folder and runs the whole flow there against
# a local SMTP sink and a fake IMAP server, then the unit tests. Nothing leaves 127.0.0.1.
set -euo pipefail

KIT="$(cd "$(dirname "$0")" && pwd)"
PY="${PYTHON:-python3}"
WORK="$(mktemp -d)"
trap 'rm -rf "$WORK"' EXIT
export PYTHONDONTWRITEBYTECODE=1
unset ANTHROPIC_API_KEY SMTP_PASSWORD IMAP_PASSWORD

echo "== outreach selftest with $("$PY" --version)"
echo "== 1. empty folder: $WORK ($(ls -A "$WORK" | wc -l | tr -d ' ') files)"
echo "== 2. install: copy outreach.py, the examples and the tests"
cp "$KIT/outreach.py" "$KIT/outreach.example.toml" "$KIT/campaign.example.toml" "$KIT/leads.example.csv" "$WORK/"
cp -R "$KIT/tests" "$WORK/tests"
cd "$WORK"

echo "== 3-5. end to end through the CLI (starts the SMTP sink and fake IMAP)"
"$PY" tests/e2e.py

echo
echo "== unit tests"
set +e
OUT="$("$PY" -m unittest discover -s tests -v 2>&1)"
CODE=$?
set -e
echo "$OUT"
[ "$CODE" -eq 0 ] || { echo "UNIT TESTS FAILED"; exit 1; }

echo
echo "SELFTEST PASSED"
