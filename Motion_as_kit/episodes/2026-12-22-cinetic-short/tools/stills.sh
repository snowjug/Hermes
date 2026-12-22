#!/usr/bin/env bash
# tools/stills.sh <name> <t1,t2,..> [cell-width] [cols] [extra render-node args]: stills of this Short through bin/runslot, a
# contact sheet in ~/hermes-run/logs/view/<name>.jpg. Temporary files stay inside the run's scratch folder.
set -uo pipefail
NAME=$1; T=$2; CW=${3:-360}; COLS=${4:-4}; shift 4 2>/dev/null || shift $#
EP=2026-12-22-cinetic-short
ROOT=$HOME/hermes-run/Hermes/Motion_as_kit
OUT=$ROOT/episodes/$EP/work/stills/$NAME
export TMPDIR=$HOME/hermes-run/.cinst   # short: Chrome's socket path has a 108-byte limit; removed at the end of the run
mkdir -p "$TMPDIR" "$OUT"; rm -f "$OUT"/*.png
cd "$ROOT/app" || exit 1
NT=$(echo "$T" | tr "," "\n" | wc -l); SMALL=""; [ "$NT" -le 16 ] && SMALL="--small"
EPISODE=$EP python3 ~/hermes-run/bin/runslot $SMALL -- node scripts/render-node.mjs stills --t "$T" --out "$OUT" "$@" 2>&1 | grep -v "Failed to load resource" | grep -v "^$OUT" | head -40
ls "$OUT"/*.png >/dev/null 2>&1 || { echo "NO STILLS"; exit 1; }
~/hermes-run/venv-media/bin/python ~/hermes-run/bin/sheet.py "cins_$NAME" "$CW" "$COLS" "$OUT"/*.png
