#!/usr/bin/env bash
# replace_pairs.sh [PAIR ...]: run bin/sound_replace.py for the pairs one after another (default: the rest of Phase 2 in slot order, DAILY-ADDENDUM-sound.md R8).
# A pair that is blocked only by the 8-uploads-in-24-hours limit is waited for (every 10 minutes); any other stop ends the run so that nobody retries blindly:
# exit 0 = every pair done, 1 = a pair failed or stopped (the reason is in daily/replace.log and daily/SOUND-OWNER-TODO.md), 2 = the kill switch daily/NO-REPLACE.
# Meant for a tmux window (`tmux new-window -d -n replace bin/replace_pairs.sh`); everything it does is journalled by sound_replace.py (resumable: run it again).
# The supervisor keeps window `replace` alive (reboot, dead window) while the file daily/REPLACE-DRIVER names a pair that is still unfinished; this script deletes that file when it stops on an error or is done.
set -u
HOME_DIR="${DAILY_HOME:-$HOME/hermes-run}"
TOOL="${REPLACE_TOOL:-$HOME_DIR/bin/sound_replace.py}"
LOG="$HOME_DIR/daily/replace.log"
WAIT_S="${REPLACE_WAIT_S:-600}"
PAIRS=("$@")
[ ${#PAIRS[@]} -gt 0 ] || PAIRS=(meshtastic stellarium tabletop cloudlab)

say() { echo "$(date -u +%Y-%m-%dT%H:%M:%SZ) replace_pairs: $*" | tee -a "$LOG"; }

for pair in "${PAIRS[@]}"; do
  while true; do
    if [ -e "$HOME_DIR/daily/NO-REPLACE" ]; then say "NO-REPLACE exists: stopping before $pair"; exit 2; fi
    out=$(python3 "$TOOL" run "$pair" 2>&1); rc=$?
    echo "$out" | tail -3
    if [ $rc -eq 0 ]; then say "$pair: done"; break; fi
    if [ $rc -eq 2 ] && echo "$out" | grep -q "replacement uploads in the last 24 h"; then
      say "$pair: waiting for the 24 h upload limit (retry in $WAIT_S s)"
      sleep "$WAIT_S"
      continue
    fi
    say "$pair: stopped with exit $rc: not continuing (see daily/SOUND-OWNER-TODO.md)"
    rm -f "$HOME_DIR/daily/REPLACE-DRIVER"  # the supervisor must not start a failing pair again by itself (it keeps the driver alive while that file exists)
    exit 1
  done
done
say "all pairs done"
rm -f "$HOME_DIR/daily/REPLACE-DRIVER"
exit 0
