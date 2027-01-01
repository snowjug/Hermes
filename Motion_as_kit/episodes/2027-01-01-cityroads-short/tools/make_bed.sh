#!/usr/bin/env bash
# The Short's music bed as a seamless loop (as in the keybr and Have I Been Pwned Shorts): make_music renders past the end so no
# closing button lands inside the piece, then the overflow is crossfaded onto the head -> audio/music_loop.wav, exactly the
# Short's length. Re-run after any change to the voice or to episode.json "music":  nice -n 10 bash tools/make_bed.sh
set -euo pipefail
EP_DIR=$(cd "$(dirname "$0")/.." && pwd)
EP=$(basename "$EP_DIR")
KIT=$(cd "$EP_DIR/../.." && pwd)
PY=~/hermes-run/venv-media/bin/python
cd "$KIT"
EPISODE=$EP nice -n 10 "$PY" analysis/make_music.py
mv "$EP_DIR/audio/music_loop.wav" "$EP_DIR/audio/music_raw.wav"
D=$("$PY" -c "import json,sys;print(json.load(open(sys.argv[1]))['duration'])" "$EP_DIR/data/audio.json")
X=0.12  # the pre-downbeat: the overflow plays there at full level, so the loop seam has no hole and no doubled hit
E=$("$PY" -c "print($D + $X)")
nice -n 10 ffmpeg -nostdin -y -v error -i "$EP_DIR/audio/music_raw.wav" -filter_complex \
  "[0]asplit=2[b][c];[b]atrim=$D:$E,asetpts=PTS-STARTPTS,afade=t=out:st=0.11:d=0.01[t];[c]atrim=$X:$D,asetpts=PTS-STARTPTS[m];[t][m]concat=n=2:v=0:a=1[o]" \
  -map "[o]" -c:a pcm_s24le -ar 48000 "$EP_DIR/audio/music_loop.wav"
echo "audio/music_loop.wav: $(ffprobe -v error -show_entries format=duration -of csv=p=0 "$EP_DIR/audio/music_loop.wav") s (piece $D s)"
