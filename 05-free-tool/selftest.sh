#!/usr/bin/env bash
# Installs into an empty temp HOME, copies the template into an empty project, runs its tests,
# then starts the server and checks a live public site, private addresses, and a signup.
set -euo pipefail
HERE="$(cd "$(dirname "$0")" && pwd)"
T="$(mktemp -d)"; PID=""
trap '[ -n "$PID" ] && kill "$PID" 2>/dev/null; rm -rf "$T"' EXIT
HOME="$T/home" CLAUDE_HOME="$T/home/.claude" bash "$HERE/install.sh" >/dev/null
mkdir "$T/project" && cd "$T/project"
cp -R "$T/home/.claude/skills/free-tool/template" ./free-check && cd free-check
echo "== template tests"
npm test 2>&1 | grep -E "^ℹ (tests|pass|fail)"
PORT=$((20000 + RANDOM % 20000))
DATA_DIR="$T/data" STATS_KEY=selftest PORT=$PORT node server.mjs >"$T/server.log" 2>&1 & PID=$!
disown "$PID"  # so stopping it at the end prints no job notice
for _ in $(seq 1 50); do grep -q "checker on" "$T/server.log" 2>/dev/null && break; sleep 0.1; done
U="http://127.0.0.1:$PORT"
echo "== page"; curl -sf -A Mozilla/5.0 "$U/" | grep -c '<input id="site"' | xargs echo "input boxes:"
echo "== live check of example.com"
curl -sf "$U/api/check?url=example.com" | node -e 'let s="";process.stdin.on("data",d=>s+=d).on("end",()=>{const r=JSON.parse(s);if(!r.score)throw new Error(s);console.log(r.host, r.score.passed+"/"+r.score.total, r.checks.map(c=>c.id+":"+c.status).join(" "))})'
echo "== private addresses refused, including IPv4-mapped IPv6 spellings"
for bad in "http://169.254.169.254/latest/meta-data/" "http://[::ffff:a9fe:a9fe]/latest/meta-data/" "http://[::ffff:7f00:1]/" "http://[::ffff:127.0.0.1]/"; do
  if curl -s -G "$U/api/check" --data-urlencode "url=$bad" | grep -q "private"; then echo "refused: $bad"; else echo "NOT REFUSED: $bad"; exit 1; fi
done
echo "== signup"
curl -sf -X POST "$U/api/signup" -d '{"email":"test@example.com","site":"https://example.com/","score":"4/10"}' >/dev/null
tail -1 "$T/data/signups.csv"
curl -sf "$U/api/stats?key=selftest"; echo
echo "SELFTEST OK"
