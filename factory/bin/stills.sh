#!/usr/bin/env bash
# stills.sh <episode> <times,comma> [cell-width=560] [cols=3] [extra render-node args...]
# Renders stills of the episode at the given times (seconds) and prints the path of a contact sheet to look at.
# CPU slots come from bin/runslot (machine-wide: 2 slots while no render runs, 1 slot on cores 4-5 while one does).
set -uo pipefail
EP=$1; T=$2; CW=${3:-560}; COLS=${4:-3}; shift; shift; shift 2>/dev/null; shift 2>/dev/null
cd ~/hermes-run/Hermes/Motion_as_kit/app
OUT=/tmp/st_${EP}_$$; rm -rf "$OUT"
NT=$(echo "$T" | tr "," "\n" | wc -l); SMALL=""; [ "$NT" -le 16 ] && SMALL="--small"
EPISODE=$EP python3 ~/hermes-run/bin/runslot $SMALL -- node scripts/render-node.mjs stills --t "$T" --out "$OUT" "$@" 2>&1 | grep -v "^/tmp/st_" | grep -v "Failed to load resource" | head -30
ls "$OUT"/*.png >/dev/null 2>&1 || { echo "NO STILLS"; exit 1; }
~/hermes-run/venv-media/bin/python ~/hermes-run/bin/sheet.py "st_${EP}_$(date +%H%M%S)" "$CW" "$COLS" "$OUT"/*.png
mkdir -p ~/hermes-run/logs/stills_keep && rm -rf ~/hermes-run/logs/stills_keep/"$EP" && mv "$OUT" ~/hermes-run/logs/stills_keep/"$EP" 2>/dev/null || rm -rf "$OUT"
