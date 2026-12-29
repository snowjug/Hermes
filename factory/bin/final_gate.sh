#!/usr/bin/env bash
# final_gate.sh <episode-folder> [--quick] [--no-whisper] [--no-sheet]
#
# The release gate for ONE finished piece (BRIEF2 section 8, gates 4, 5 and 6; the picture gate of the deadline addendum). <episode-folder> is a path or an
# id under ~/hermes-run/Hermes/Motion_as_kit/episodes/. It looks at <episode>/out/final.mp4 and <episode>/publish/ and changes nothing but its own outputs:
#
#   out/gates.json        {lufs, true_peak, lra, whisper, silence_max, freeze_windows[], duration_v, duration_a, size_mb, lint:{pass,fails[],warns[],to_fill[]}, pass, ...}
#   out/qa_sheet.jpg      a labelled frame every 1.5 s (every 5 s above 200 s; Short: 10 columns of 108 px cells; video: 6 columns of 320 px); frozen frames are marked
#   out/gate_logs/        lint.txt/json, qa_audio.txt, check_video.txt, freeze.json (every freeze and near-static window with its time), gate.log
#
# What runs (one after another, `nice -n 10 taskset -c 4-6`, and only ONE gate run at a time machine-wide: it waits for `flock ~/hermes-run/.gate.lock`):
#   1 bin/lint_publish.py          file + metadata + thumbnail + captions gates (see its header: ffprobe, title, chapters, hashtags, tags, disclosure, ...)
#   2 analysis/qa_audio.py         -14 LUFS +/- 0.7, true peak <= -1.0 dBTP, no clipping, no silence > 1.5 s, Whisper >= 0.95 against script.json (with its spoken/fix maps), and the SOUND gates of
#                                  RUNBOOK section 18: `sfx_density` (S1-S3: hits per minute, micro sounds, bursts, one sound at most 6 a minute, on out/sfx_cues.json) and `voice>sfx` (S5: the effects
#                                  stay under the voice, on out/stems) and `sfx_audible` (S8: every hit is heard; the peak of each hit as rendered is in out/sound_report.json, a silent hit FAILS);
#                                  all are rows of the summary below and the `sound` block of out/gates.json, and a FAIL blocks the upload like any other gate
#   3 analysis/check_video.py      black frames, the engine's error fill, stream lengths
#   4 bin/gate_report.py freeze    ffmpeg freezedetect n=-60dB d=1.0: every frozen stretch >= 1.0 s is a FAIL; mpdecimate motion stats and near-static stretches (>= 1.5 s: a warning)
#   4b bin/lint_format.py --craft-only   SHORTS only (id ends in -short): the SHORT CRAFT check (RUNBOOK section 17): the picture moves in the first 2 s, a new visual at least every 3.5 s,
#                                  no silence over 0.4 s, and the declared points in publish/format.json; FAIL for the runs that follow the rule, WARN for the older ones -> out/gate_logs/craft.json
#   5 bin/gate_report.py sheet     out/qa_sheet.jpg (look at it: it is what the picture gate gives you in one image)
#   6 bin/gate_report.py assemble  out/gates.json and the summary below. TO-FILL lines (the Short's {{VIDEO_URL}}) are reported but do not fail.
# Exit code: 0 = every gate passed (a release gate), 1 = something failed, 2 = bad usage / no such folder, 3 = gave up waiting for the lock.
#
#   ~/hermes-run/bin/final_gate.sh 2026-12-19-deskdive                 # an id under episodes/
#   ~/hermes-run/bin/final_gate.sh ~/hermes-run/Hermes/Motion_as_kit/episodes/2026-12-19-deskdive-short --quick   # no Whisper, no sheet: a fast check, never a release gate
# Environment: GATE_CPUS (default 4-6), GATE_FREEZE_MAX (seconds, default 1.0), GATE_WAIT (seconds to wait for the lock, default 3600).
# A full run takes about 1-3 minutes for a 100 s video on a quiet machine (Whisper is the long part).

set -u
HERMES="$HOME/hermes-run"
KIT="$HERMES/Hermes/Motion_as_kit"
BIN="$HERMES/bin"
PY="$HERMES/venv-media/bin/python"
LOCK="$HERMES/.gate.lock"
CPUS="${GATE_CPUS:-4-6}"
FREEZE_MAX="${GATE_FREEZE_MAX:-1.0}"
WAIT="${GATE_WAIT:-3600}"
QUICK=0; NOWHISPER=0; NOSHEET=0; ARG=""

for a in "$@"; do
  case "$a" in
    --quick) QUICK=1; NOWHISPER=1; NOSHEET=1 ;;
    --no-whisper) NOWHISPER=1 ;;
    --no-sheet) NOSHEET=1 ;;
    -h|--help) sed -n '2,$p' "$0" | sed -n '/^#/!q;p' | sed 's/^# \{0,1\}//'; exit 0 ;;
    -*) echo "final_gate: unknown option $a" >&2; exit 2 ;;
    *) ARG="$a" ;;
  esac
done
[ -n "$ARG" ] || { echo "usage: final_gate.sh <episode-folder> [--quick] [--no-whisper] [--no-sheet]" >&2; exit 2; }
if [ -d "$ARG" ]; then EP="$(cd "$ARG" && pwd)"; elif [ -d "$KIT/episodes/$ARG" ]; then EP="$KIT/episodes/$ARG"; else echo "final_gate: no such episode folder: $ARG" >&2; exit 2; fi
ID="$(basename "$EP")"
[ -x "$PY" ] || { echo "final_gate: missing $PY" >&2; exit 2; }

# one gate run at a time (the whole machine shares the CPUs; Whisper and the decoders are heavy)
exec 9>"$LOCK"
if ! flock -n 9; then
  echo "final_gate: another gate run holds $LOCK, waiting (up to ${WAIT}s) ..."
  flock -w "$WAIT" 9 || { echo "final_gate: gave up waiting for $LOCK" >&2; exit 3; }
fi

if taskset -c "$CPUS" true 2>/dev/null; then NT=(nice -n 10 taskset -c "$CPUS"); else NT=(nice -n 10); fi
export PYTHONUNBUFFERED=1
OUT="$EP/out"; LOGS="$OUT/gate_logs"; mkdir -p "$LOGS" "$KIT/out"
rm -f "$OUT/gates.json" "$LOGS/rc" "$LOGS/craft.json" "$LOGS/craft.txt"   # a crashed run must not leave the previous verdict behind
touch "$LOGS/.start"   # files changed after this moment were edited (or muxed) while the gate read them
T0=$(date +%s)
{
echo "final_gate $ID  ($(date -u +%FT%TZ), cpus $CPUS, freeze limit ${FREEZE_MAX}s$([ $QUICK = 1 ] && echo ', QUICK'))"

echo; echo "== 1/6 lint_publish: file, metadata, thumbnail, captions"
"${NT[@]}" "$PY" "$BIN/lint_publish.py" "$EP" --json "$LOGS/lint.json" 2>&1 | tee "$LOGS/lint.txt"; RC_LINT=${PIPESTATUS[0]}

RC_AUDIO=-1; RC_VIDEO=-1
if [ -f "$OUT/final.mp4" ]; then
  echo; echo "== 2/6 qa_audio: loudness, true peak, clipping, silence, voice>music, voice>sfx, sfx_density, Whisper vs script.json"
  AARGS=("$OUT/final.mp4" --threads 3)
  [ -f "$EP/script.json" ] && AARGS+=(--script "$EP/script.json")
  [ $NOWHISPER = 1 ] && AARGS+=(--no-whisper)
  timeout 1800 "${NT[@]}" "$PY" "$KIT/analysis/qa_audio.py" "${AARGS[@]}" 2>&1 | tee "$LOGS/qa_audio.txt"; RC_AUDIO=${PIPESTATUS[0]}

  echo; echo "== 3/6 check_video: black frames, error fill, stream lengths"
  timeout 900 "${NT[@]}" "$PY" "$KIT/analysis/check_video.py" "$OUT/final.mp4" 2>&1 | tee "$LOGS/check_video.txt"; RC_VIDEO=${PIPESTATUS[0]}

  echo; echo "== 4/6 frozen frames (freezedetect) and motion (mpdecimate)"
  timeout 900 "${NT[@]}" "$PY" "$BIN/gate_report.py" freeze "$OUT/final.mp4" "$LOGS/freeze.json" --max "$FREEZE_MAX" 2>&1 | tee "$LOGS/freeze.txt"

  if [[ "$ID" == *-short ]]; then
    echo; echo "== 4b short_craft: hook motion in 2 s, a new visual every 3.5 s, no silence over 0.4 s, the declared craft points (lint_format.py --craft-only)"
    timeout 600 "${NT[@]}" "$PY" "$BIN/lint_format.py" "$EP" --craft-only --json "$LOGS/craft.json" 2>&1 | tee "$LOGS/craft.txt"
  fi

  if [ $NOSHEET = 0 ]; then
    echo; echo "== 5/6 qa_sheet.jpg"
    timeout 900 "${NT[@]}" "$PY" "$BIN/gate_report.py" sheet "$OUT/final.mp4" "$OUT/qa_sheet.jpg" --freeze "$LOGS/freeze.json" --label "$ID" 2>&1 | tee "$LOGS/sheet.txt"
  else
    echo; echo "== 5/6 qa_sheet.jpg skipped"
  fi
else
  echo; echo "== 2-5/6 skipped: $OUT/final.mp4 does not exist"
  rm -f "$LOGS/qa_audio.txt" "$LOGS/check_video.txt" "$LOGS/freeze.json" "$LOGS/freeze.txt"
fi

echo; echo "== 6/6 gates.json"
QARG=(); [ $QUICK = 1 ] && QARG=(--quick)
"$PY" "$BIN/gate_report.py" assemble "$EP" --logs "$LOGS" --rc-lint "$RC_LINT" --rc-audio "$RC_AUDIO" --rc-video "$RC_VIDEO" "${QARG[@]}"
echo "$?" > "$LOGS/rc"
CHANGED=$(cd "$EP" && find . -type f -newer "$LOGS/.start" \( -path './out/final.mp4' -o -path './out/mix.wav' -o ! -path './out/*' ! -path './work/*' ! -path './data/*' ! -path './audio/*' \) ! -path '*/__pycache__/*' | head -5 | tr '\n' ' ')
if [ -n "$CHANGED" ]; then
  echo "FAIL: files changed while the gate ran: $CHANGED(a check in the same tool block as an edit or the mux reads old or half-written files, MISTAKES M166): run the gate again"
  [ -f "$OUT/gates.json" ] && "$PY" -c 'import json,sys; p=sys.argv[1]; d=json.load(open(p)); d["pass"]=False; d["changed_during_gate"]=sys.argv[2:]; json.dump(d,open(p,"w"),indent=1)' "$OUT/gates.json" $CHANGED
  echo 1 > "$LOGS/rc"
fi
echo; echo "final_gate done in $(( $(date +%s) - T0 )) s"
} 2>&1 | tee "$LOGS/gate.log"
exit "$(cat "$LOGS/rc" 2>/dev/null || echo 1)"
