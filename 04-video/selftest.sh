#!/usr/bin/env bash
# Proves the system works from nothing: copies it into an empty temp folder (as a clone would),
# installs it there, and runs the shipped example through hooks, pick, check, approve, voice, render
# and review. Exit 0 means a real MP4 with voice and captions was made and passed the review checks.
#
# Set KOKORO_DIR to a folder that already holds the two model files to skip their 350 MB download.
set -euo pipefail
export PYTHONUNBUFFERED=1

HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
WORK="$(mktemp -d "${TMPDIR:-/tmp}/short-video-selftest.XXXXXX")"
DEST="$WORK/short-video"
echo "selftest folder: $DEST"

mkdir -p "$DEST"
DEST="$(cd "$DEST" && pwd)"
tar -C "$HERE" -cf - \
  --exclude './render/node_modules' --exclude './.venv' --exclude './projects' \
  --exclude '__pycache__' --exclude '*.mp4' --exclude '*.wav' --exclude '.DS_Store' . | tar -C "$DEST" -xf -

cd "$DEST"
[ ! -e projects ] && [ ! -e render/node_modules ] && [ ! -e .venv ] || { echo "selftest: the copy is not empty of installs"; exit 1; }

CLAUDE_HOME="$WORK/claude" bash install.sh
grep -q "$DEST" "$WORK/claude/skills/short-video/SKILL.md" || { echo "selftest: skill not pointed at the pipeline"; exit 1; }
python3 video.py example cold-battery

MP4="$DEST/projects/cold-battery/build/cold-battery.mp4"
STRIP="$DEST/projects/cold-battery/build/strip.png"
[ -s "$MP4" ] || { echo "selftest: no MP4"; exit 1; }
[ -s "$STRIP" ] || { echo "selftest: no strip"; exit 1; }
python3 - "$DEST/projects/cold-battery/build/review.json" <<'PY'
import json, sys
r = json.load(open(sys.argv[1]))
assert r["audio"], "no audio stream"
assert 15 <= r["duration"] <= 25, f"duration {r['duration']} s is outside 15 to 25 s"
assert not r["fails"], r["fails"]
print(f"selftest passed: {r['duration']:.1f} s, {r['width']}x{r['height']}, audio {r['audio_codec']}, first sound {r['first_sound_s']} s")
PY
echo "MP4:   $MP4"
echo "strip: $STRIP"
