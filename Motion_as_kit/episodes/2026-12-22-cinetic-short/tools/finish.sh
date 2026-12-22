#!/usr/bin/env bash
# tools/finish.sh: wait for the queued Short render, then sound mix -> mux -> final_gate -> short-craft record -> contact sheet.
# Run it with bin/tw cins-finish (log: ~/hermes-run/logs/cins-finish.log). Stops loudly if the job fails or cannot be read.
set -uo pipefail
EP=2026-12-22-cinetic-short
ROOT=$HOME/hermes-run/Hermes/Motion_as_kit
E=$ROOT/episodes/$EP
PY=$HOME/hermes-run/venv-media/bin/python
export EPISODE=$EP
bad=0
for i in $(seq 1 360); do   # 6 h at most
  st=$(python3 "$HOME/hermes-run/bin/rq" show --json "$EP" 2>/dev/null | python3 -c "import json,sys; j=json.JSONDecoder().raw_decode(sys.stdin.read())[0] or {}; print(j.get('status',''))" 2>/dev/null)
  case "$st" in
    done) break ;;
    failed) echo "FINISH: render failed, stopping"; exit 1 ;;
    queued|running|held|cancelled) bad=0 ;;   # cancelled: it may be re-added
    *) bad=$((bad + 1)); [ "$bad" -ge 3 ] && { echo "FINISH: cannot read the job status, stopping"; exit 1; } ;;
  esac
  [ $((i % 10)) = 0 ] && echo "$(date -u +%T) waiting: $st"
  sleep 60
done
[ "$st" = done ] || { echo "FINISH: timed out waiting for the render"; exit 1; }
set -e
cd "$E"
node tools/dump_events.mjs | head -1
"$PY" tools/duck.py
(cd "$ROOT" && nice -n 10 "$PY" analysis/sfx_mix.py | tail -3)
frames=$(ffprobe -v error -select_streams v -count_packets -show_entries stream=nb_read_packets -of csv=p=0 out/picture.mp4)
echo "picture frames: $frames (expect 882)"
ffmpeg -y -v error -i out/picture.mp4 -i out/mix.wav -map 0:v -map 1:a -c:v copy -c:a aac -b:a 256k -movflags +faststart out/final.new.mp4
mv out/final.new.mp4 out/final.mp4
set +e
"$HOME/hermes-run/bin/final_gate.sh" "$EP" < /dev/null | tail -40
"$PY" "$HOME/hermes-run/bin/lint_format.py" "$E" --craft-only --record
mkdir -p work
ffmpeg -y -v error -i out/final.mp4 -vf "fps=2,scale=216:-1,tile=8x4:padding=4:color=0x444444" -frames:v 2 work/final_sheet_%d.jpg
echo "FINISH: done. Look at out/qa_sheet.jpg and work/final_sheet_*.jpg"
