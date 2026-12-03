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
# SHA-256 recorded on 2026-12-04. The .onnx also matches its upstream (taylorchu/kokoro-onnx v0.2.0).
# A file that does not match is never used: a swapped release asset stops the install here.
want_sha() {
  case "$1" in
    kokoro-v1.0.onnx) echo "7d5df8ecf7d4b1878015a32686053fd0eebe2bc377234608764cc0ef3636a6c5" ;;
    voices-v1.0.bin) echo "bca610b8308e8d99f32e6fe4197e7ec01679264efed0cac9140fe9c29f1fbf7d" ;;
  esac
}
sha_of() { if command -v sha256sum >/dev/null; then sha256sum "$1" | cut -d' ' -f1; else shasum -a 256 "$1" | cut -d' ' -f1; fi; }
for f in kokoro-v1.0.onnx voices-v1.0.bin; do
  if [ -s "$KOKORO_DIR/$f" ]; then
    [ "$(sha_of "$KOKORO_DIR/$f")" = "$(want_sha "$f")" ] \
      || { echo "$KOKORO_DIR/$f is not the expected file (SHA-256 differs). Delete it and run install.sh again." >&2; exit 1; }
    echo "have $f (checksum ok)"
  else
    echo "downloading $f"
    curl -L --fail --progress-bar -o "$KOKORO_DIR/$f.part" "$RELEASE/$f"
    if [ "$(sha_of "$KOKORO_DIR/$f.part")" != "$(want_sha "$f")" ]; then
      rm -f "$KOKORO_DIR/$f.part"
      echo "The download of $f does not match its recorded SHA-256, so it was deleted. Nothing was installed." >&2
      exit 1
    fi
    mv "$KOKORO_DIR/$f.part" "$KOKORO_DIR/$f"
    echo "checksum ok"
  fi
done

say "Claude Code skill in $SKILLS/short-video"
# A same-named skill this kit did not install is moved to skill-backups (outside skills/), never deleted.
if [ -e "$SKILLS/short-video" ] && [ ! -e "$SKILLS/short-video/.installed-by-saas-systems" ]; then
  BAK="$(dirname "$SKILLS")/skill-backups/short-video-$(date +%Y%m%d-%H%M%S)"
  mkdir -p "$(dirname "$BAK")" && mv "$SKILLS/short-video" "$BAK" && echo "kept your existing short-video skill in $BAK"
fi
mkdir -p "$SKILLS/short-video"
touch "$SKILLS/short-video/.installed-by-saas-systems"
# The skill names this folder, so Claude can run the pipeline from any project.
PIPELINE_DIR="$HERE" "$PYTHON" -c 'import os,sys; t=open(sys.argv[1]).read(); open(sys.argv[2],"w").write(t.replace("{{PIPELINE_DIR}}", os.environ["PIPELINE_DIR"]))' \
  "$HERE/skill/short-video/SKILL.md" "$SKILLS/short-video/SKILL.md"
echo "skill points at $HERE"

say "Installed. Make the example video with: python3 video.py example"
if [ "$KOKORO_DIR" != "$HOME/.cache/kokoro" ]; then
  echo "The models are in $KOKORO_DIR, so export KOKORO_DIR=\"$KOKORO_DIR\" before running video.py."
fi
