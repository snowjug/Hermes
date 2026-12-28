#!/usr/bin/env bash
# The Short's music bed as a seamless loop: make_music renders 32 s (so no closing button chord lands inside the piece), then the
# overflow past the voice's end is crossfaded onto the head -> audio/music_loop.wav, exactly the Short's length.
# Re-run after any change to the voice or to episode.json "music":  nice -n 10 bash tools/make_bed.sh
set -euo pipefail
EP_DIR=$(cd "$(dirname "$0")/.." && pwd)
EP=$(basename "$EP_DIR")
KIT=$(cd "$EP_DIR/../.." && pwd)
PY=~/hermes-run/venv-media/bin/python
cd "$KIT"
EPISODE=$EP nice -n 10 "$PY" analysis/make_music.py
mv "$EP_DIR/audio/music_loop.wav" "$EP_DIR/audio/music_raw.wav"
D=$("$PY" -c "import json,sys;print(json.load(open(sys.argv[1]))['duration'])" "$EP_DIR/data/audio.json")
X=0.06  # short: a longer overlap doubles the kick at the loop seam
E=$("$PY" -c "print($D + $X)")
nice -n 10 ffmpeg -nostdin -y -v error -i "$EP_DIR/audio/music_raw.wav" -filter_complex \
  "[0]asplit=3[a][b][c];[a]atrim=0:$X,asetpts=PTS-STARTPTS,afade=t=in:st=0:d=$X:curve=qsin[h];[b]atrim=$D:$E,asetpts=PTS-STARTPTS,afade=t=out:st=0:d=$X:curve=qsin[t];[t][h]amix=inputs=2:normalize=0:duration=longest[x];[c]atrim=$X:$D,asetpts=PTS-STARTPTS[m];[x][m]concat=n=2:v=0:a=1[o]" \
  -map "[o]" -c:a pcm_s24le -ar 48000 "$EP_DIR/audio/music_loop.wav"
echo "audio/music_loop.wav: $(ffprobe -v error -show_entries format=duration -of csv=p=0 "$EP_DIR/audio/music_loop.wav") s (piece $D s)"
