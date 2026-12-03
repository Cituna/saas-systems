#!/usr/bin/env bash
# Install all five systems, or only the ones you name:  ./install.sh   |   ./install.sh 02 05
# Add --project to install into ./.claude of the folder you run it from.
set -euo pipefail
HERE="$(cd "$(dirname "$0")" && pwd)"
PROJECT=""; PICK=()
for a in "$@"; do
  case "$a" in
    --project) PROJECT="--project" ;;
    0[1-5]|[1-5]) PICK+=("$(printf '%02d' "$((10#$a))")") ;;
    *) echo "unknown argument: $a (use 01 to 05, or --project)"; exit 2 ;;
  esac
done
[ ${#PICK[@]} -eq 0 ] && PICK=(01 02 03 04 05)
for n in "${PICK[@]}"; do
  dir="$(ls -d "$HERE/$n"-*/)"
  echo "== $(basename "$dir")"
  bash "$dir/install.sh" $PROJECT
  echo
done
