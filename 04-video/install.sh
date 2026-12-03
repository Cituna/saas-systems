#!/usr/bin/env bash
# Installs the short-video pipeline in this folder:
#   1. Remotion and its headless browser in render/
#   2. a Python venv in .venv with kokoro-onnx and soundfile
#   3. the two Kokoro model files in ${KOKORO_DIR:-~/.cache/kokoro}, unless they are already there
#   4. the short-video skill in ${CLAUDE_HOME:-~/.claude}/skills (or ./.claude with --project), pointing here
set -euo pipefail

HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
SKILLS="${CLAUDE_HOME:-$HOME/.claude}/skills"
[ "${1:-}" = "--project" ] && SKILLS="$PWD/.claude/skills"
cd "$HERE"
KOKORO_DIR="${KOKORO_DIR:-$HOME/.cache/kokoro}"
RELEASE="https://github.com/thewh1teagle/kokoro-onnx/releases/download/model-files-v1.0"
PYTHON="${PYTHON:-python3}"

say() { printf '\n== %s\n' "$*"; }
die() { printf 'install failed: %s\n' "$*" >&2; exit 1; }

command -v node >/dev/null || die "Node.js 18 or newer is needed (https://nodejs.org)"
command -v npm >/dev/null || die "npm is needed (it comes with Node.js)"
command -v "$PYTHON" >/dev/null || die "Python 3.10 or newer is needed (set PYTHON=/path/to/python3 to pick one)"
command -v curl >/dev/null || die "curl is needed to download the voice model"
"$PYTHON" -c 'import sys; sys.exit(0 if sys.version_info >= (3, 10) else 1)' || die "Python 3.10 or newer is needed, found $("$PYTHON" --version)"

say "Remotion (render/)"
cd render
if [ -f package-lock.json ]; then npm ci --no-audit --no-fund; else npm install --no-audit --no-fund; fi
# the headless browser Remotion renders with; downloaded once into node_modules
npx --no-install remotion browser ensure
cd "$HERE"

say "Python venv (.venv) with kokoro-onnx and soundfile"
[ -x .venv/bin/python ] || "$PYTHON" -m venv .venv
.venv/bin/python -m pip install --quiet --upgrade pip
.venv/bin/python -m pip install --quiet -r requirements.txt
.venv/bin/python -c 'import kokoro_onnx, soundfile, numpy; print("kokoro-onnx", kokoro_onnx.__version__ if hasattr(kokoro_onnx, "__version__") else "ok")'

say "Kokoro model files in $KOKORO_DIR"
mkdir -p "$KOKORO_DIR"
for f in kokoro-v1.0.onnx voices-v1.0.bin; do
  if [ -s "$KOKORO_DIR/$f" ]; then
    echo "have $f"
  else
    echo "downloading $f"
    curl -L --fail --progress-bar -o "$KOKORO_DIR/$f.part" "$RELEASE/$f"
    mv "$KOKORO_DIR/$f.part" "$KOKORO_DIR/$f"
  fi
done

say "Claude Code skill in $SKILLS/short-video"
mkdir -p "$SKILLS/short-video"
# The skill names this folder, so Claude can run the pipeline from any project.
PIPELINE_DIR="$HERE" "$PYTHON" -c 'import os,sys; t=open(sys.argv[1]).read(); open(sys.argv[2],"w").write(t.replace("{{PIPELINE_DIR}}", os.environ["PIPELINE_DIR"]))' \
  "$HERE/skill/short-video/SKILL.md" "$SKILLS/short-video/SKILL.md"
echo "skill points at $HERE"

say "Installed. Make the example video with: python3 video.py example"
if [ "$KOKORO_DIR" != "$HOME/.cache/kokoro" ]; then
  echo "The models are in $KOKORO_DIR, so export KOKORO_DIR=\"$KOKORO_DIR\" before running video.py."
fi
