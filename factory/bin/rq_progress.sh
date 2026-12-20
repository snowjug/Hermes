#!/usr/bin/env bash
# rq_progress.sh: frames consumed by every running part's ffmpeg (from /proc io rchar / one RGBA frame), plus the finished parts of the running render
for pid in $(pgrep -f "ffmpeg -y -loglevel error -f rawvideo"); do
  rc=$(awk '/^rchar/ {print $2}' /proc/$pid/io 2>/dev/null); [ -z "$rc" ] && continue
  cmd=$(tr '\0' ' ' < /proc/$pid/cmdline)
  part=$(echo "$cmd" | grep -o "[A-Za-z0-9_/.-]*part_[0-9]*.tmp.mp4" | head -1)
  size=$(echo "$cmd" | grep -o -E -- "-s [0-9]+x[0-9]+" | head -1 | sed 's/-s //'); w=${size%x*}; h=${size#*x}
  bytes=$(( ${w:-1920} * ${h:-1080} * 4 ))
  el=$(ps -o etimes= -p $pid | tr -d ' ')
  echo "$(basename "$(dirname "$(dirname "$(dirname "$part")")")" 2>/dev/null) $(basename "$part"): $(python3 -c "print(round($rc/$bytes,1))") frames in ${el}s -> $(python3 -c "f=$rc/$bytes; print(round(${el:-1}/max(f,0.1),1))") s/frame"
done
for d in ~/hermes-run/Hermes/Motion_as_kit/episodes/*/out/picture_parts; do n=$(ls $d/part_*.mp4 2>/dev/null | grep -vc tmp); [ "$n" -gt 0 ] && echo "$(basename $(dirname $(dirname $d))): $n finished parts"; done
