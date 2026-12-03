#!/usr/bin/env bash
# Installs the seo-check and seo-standard skills, the ten agents, and the scripts' one dependency.
#   bash install.sh             into ${CLAUDE_HOME:-~/.claude} (every project)
#   bash install.sh --project   into ./.claude (this project only)
set -euo pipefail

HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
MODE=user
for a in "$@"; do
  case "$a" in
    --project) MODE=project ;;
    -h|--help) sed -n 2,4p "$0" | sed 's/^# \{0,1\}//'; exit 0 ;;
    *) echo "unknown option: $a (try --help)" >&2; exit 2 ;;
  esac
done
if [ "$MODE" = project ]; then DEST="$PWD/.claude"; else DEST="${CLAUDE_HOME:-${CLAUDE_CONFIG_DIR:-$HOME/.claude}}"; fi

# Preflight: Node 20.18+ and npm, the only requirements.
command -v node >/dev/null || { echo "Node.js is not installed. Install Node 20.18 or later: https://nodejs.org" >&2; exit 1; }
command -v npm >/dev/null || { echo "npm is not installed (it ships with Node.js)." >&2; exit 1; }
node -e 'const [a,b]=process.versions.node.split(".").map(Number); process.exit(a>20||(a===20&&b>=18)?0:1)' \
  || { echo "Node $(node -v) is too old: install Node 20.18 or later." >&2; exit 1; }

SK="$DEST/skills"; AG="$DEST/agents"; MARK=".installed-by-seo-pack"
mkdir -p "$SK" "$AG"
STAMP="$(date +%Y%m%d-%H%M%S)"

# An existing skill or agent of the same name that this pack did not install is kept as a backup.
place_dir() {
  local src="$1" dst="$2"
  # Backups go outside skills/, or Claude Code would load them as second copies of the skill.
  if [ -e "$dst" ] && [ ! -e "$dst/$MARK" ]; then
    mkdir -p "$DEST/skill-backups"; mv "$dst" "$DEST/skill-backups/$(basename "$dst")-$STAMP"
    echo "kept your existing $(basename "$dst") skill in $DEST/skill-backups/$(basename "$dst")-$STAMP"
  fi
  rm -rf "$dst"; mkdir -p "$dst"
  (cd "$src" && tar --exclude=node_modules --exclude=.DS_Store -cf - .) | (cd "$dst" && tar -xf -)
  touch "$dst/$MARK"
}
OURS_BEFORE=0; [ -e "$SK/seo-check/$MARK" ] && OURS_BEFORE=1

place_dir "$HERE/skills/seo-check" "$SK/seo-check"
place_dir "$HERE/skills/seo-standard" "$SK/seo-standard"
mkdir -p "$SK/seo-check/scripts"
(cd "$HERE/scripts" && tar --exclude=node_modules --exclude=.DS_Store -cf - .) | (cd "$SK/seo-check/scripts" && tar -xf -)

n=0
for f in "$HERE"/agents/*.md; do
  dst="$AG/$(basename "$f")"
  if [ -e "$dst" ] && [ "$OURS_BEFORE" = 0 ] && ! cmp -s "$f" "$dst"; then
    mv "$dst" "$dst.bak-$STAMP"; echo "kept your existing $(basename "$f") as $dst.bak-$STAMP"
  fi
  cp "$f" "$dst"; n=$((n + 1))
done

echo "Installing the scripts' dependency (cheerio, pinned in package-lock.json)..."
# cd -P: npm ci rejects the lockfile when the folder is reached through a symlink (macOS /var, linked homes).
(cd -P "$SK/seo-check/scripts" && npm ci --omit=dev --no-audit --no-fund --update-notifier=false --loglevel=error >/dev/null)

SCOPE_FLAG=""; [ "$MODE" = project ] && SCOPE_FLAG=" --scope project"
CITUNA_SKILLS_REF=420a5ff672427e7c8d90a0dd69ddefd37d30b57e  # a reviewed commit; review before bumping
cat <<EOF

Installed into $DEST
  skills/seo-check     crawl, eight checks, verify agents, one work list
  skills/seo-standard  the rules the checks cite
  agents/              $n agents (8 check verifiers, competitor compare, backlink finder)

Start a new Claude Code session so it loads them, then ask:
  run the SEO checks on example.com

Or run the free part from a terminal (no model, no keys):
  node "$SK/seo-check/scripts/prep.mjs" example.com --sample 20

Optional, for Search Console data and AI visibility tracking (Cituna Lite, \$19.99/mo, 5 AI engines;
free scan and a 3-day free trial):
  claude mcp add$SCOPE_FLAG --transport http cituna https://mcp.cituna.com/mcp
  then type /mcp in Claude Code, pick cituna, choose Authenticate.

Optional, Cituna's free AI-visibility skills (cited, audit, sources, rivals, clicks; MIT), pinned to
a reviewed commit, unpacked in a temp folder, and copied without overwriting skills you already have:
  T=\$(mktemp -d) && curl -fsSL https://github.com/Cituna/cituna-skills/archive/$CITUNA_SKILLS_REF.tar.gz | tar -xz -C "\$T" --strip-components=1 && mkdir -p "$SK" && for d in "\$T"/skills/*/; do n=\$(basename "\$d"); if [ -e "$SK/\$n" ]; then echo "kept your \$n"; else cp -R "\$d" "$SK/\$n"; fi; done; rm -rf "\$T"
EOF
