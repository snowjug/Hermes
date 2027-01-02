#!/bin/bash
# Pre-upload quality check: contact sheets, loudness, speech recognition and a fresh vision critic.
# usage: ~/audit/video_qa.sh VIDEO [captions.srt] [meta.json] [language]   (results in VIDEO's folder/qa/)
set -u
exec </dev/null  # ffmpeg and copilot must not eat a caller's piped input
V=$(readlink -f "$1"); SRT=${2:-}; META=${3:-}; LANG_CODE=${4:-hi}
OUT=$(dirname "$V")/qa; mkdir -p "$OUT"; rm -f "$OUT"/sheet*.jpg "$OUT/heard.txt"
[ "$OUT/verdict.md" -ot "$V" ] && rm -f "$OUT/verdict.md"
dur=$(ffprobe -v error -show_entries format=duration -of csv=p=0 "$V")
step=$(python3 -c "import math; print(max(1, math.ceil($dur / 120)))")
ffmpeg -v error -y -i "$V" -frames:v 1 -q:v 3 "$OUT/frame0.jpg" </dev/null
ffmpeg -v error -y -i "$V" -vf "fps=1/$step,scale='if(gt(a,1),384,216)':-2,tile=6x4:padding=4" -q:v 4 "$OUT/sheet%d.jpg" </dev/null
ffmpeg -hide_banner -nostats -i "$V" -af ebur128=peak=true -f null - 2>&1 | grep -E "^ +I:|Peak:" > "$OUT/loudness.txt"
ffmpeg -v error -y -i "$V" -vn -ac 1 -ar 16000 "$OUT/a16.wav" </dev/null
rm -f "$OUT"/stepped*.jpg
nice -n 10 "$HOME/legacystoria-run/.venv/bin/python" "$HOME/audit/smooth_check.py" "$V" "$OUT" > "$OUT/smooth.txt" 2>&1 </dev/null
for _ in $(seq 120); do [ "$(awk '/MemAvailable/ {print int($2/1048576)}' /proc/meminfo)" -ge 4 ] && break; sleep 30; done
flock "$HOME/.listen.lock" nice -n 10 "$HOME/legacystoria-run/.venv/bin/python" - "$OUT" "$LANG_CODE" <<'PY'
import sys
from faster_whisper import WhisperModel
out, lang = sys.argv[1], sys.argv[2]
m = WhisperModel("large-v3-turbo", device="cpu", compute_type="int8", cpu_threads=3)
segs, _ = m.transcribe(f"{out}/a16.wav", language=lang)
heard = "\n".join(f"[{s.start:5.1f}] {s.text.strip()}" for s in segs)  # segs is lazy: transcribe before opening
open(f"{out}/heard.txt", "w").write(heard)
PY
rm -f "$OUT/a16.wav"
# a killed transcriber must not leave the critic judging an old or empty transcript
[ -s "$OUT/heard.txt" ] || { echo "SPEECH CHECK FAILED (transcriber stopped, often out of memory): no verdict, run video_qa.sh again"; exit 1; }
{
  cat <<EOF
You are the strictest quality reviewer for a YouTube video (AI-made, $LANG_CODE narration). Attached: the very first
frame, then contact sheets of the whole video in time order (one frame every $step s, 6 per row). Describe only what
you see. Then:
1. Score 1-10: first-second hook, picture quality, consistency of characters and style, captions (readable, no
   typos, never over a face), story tension.
2. Words the voice got wrong: compare HEARD with CAPTIONS (ignore spelling variants).
3. Anything YouTube could restrict or that misleads (gore, sexual content, children in danger, fiction shown as real).
4. The 3 biggest fixes that a re-render can do in a few hours.
5. Smoothness (owner: choppy movement looks fake). The check below lists spots where the picture holds and then jumps;
   the attached stepped*.jpg strips show 12 frames in a row from each. A person, animal, object or camera moving in
   visible steps is a FIX; a blink, a flicker effect, typed text or a button click is fine.
End with one line: SHIP or FIX.
EOF
  cat "$OUT/smooth.txt"
  [ -n "$META" ] && { echo "TITLE:"; python3 -c "import json,sys; print(json.load(open(sys.argv[1]))['title'])" "$META"; }
  echo "HEARD:"; cat "$OUT/heard.txt"
  [ -n "$SRT" ] && { echo "CAPTIONS:"; grep -v -E '^[0-9]+$|-->' "$SRT" | grep .; }
} > "$OUT/prompt.txt"
args=(--attachment "$OUT/frame0.jpg"); for s in "$OUT"/sheet*.jpg "$OUT"/stepped*.jpg; do [ -f "$s" ] && args+=(--attachment "$s"); done
cd "$OUT" && timeout 1200 copilot -p "$(cat prompt.txt)" "${args[@]}" --model claude-sonnet-5.6 \
  --reasoning-effort max --available-tools view > verdict.md 2> verdict.err
sed -i '/Disabled tools:/,/^[[:space:]]*$/d' verdict.md
echo "duration $dur s"; cat loudness.txt; cat smooth.txt; echo "--- heard"; cat heard.txt; echo "--- verdict"; cat verdict.md
