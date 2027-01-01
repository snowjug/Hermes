#!/usr/bin/env bash
# voice_chain.sh <episode>...: TTS per episode.json voice.engine (Chatterbox, Ming or Kokoro; checked by Whisper) -> forced alignment -> audio data. audio_vo.py masters the voice first
# (episode.json "voice": {"master": ...}, on by default; analysis/master_vo.py), so the finished voiceover.wav/.mp3 are the mastered voice.
# One voice / TTS model job at a time machine-wide, for every agent (lead, 29 Dec): each episode runs under ~/.voice.lock (flock), nice 10, cores 0..nproc-2 ($TTS_CORES).
# A long script is voiced in slices ($VOICE_SLICE_S, 30 min; takes are cached): between them the lock is free for the other agents' jobs. Run this script plainly:
# wrapped in `flock ~/.voice.lock ...` it works too (a lock this shell already holds is not taken again) but then keeps the lock to the end.
# A Chatterbox episode waits for ~5 GB of free memory ($VOICE_MIN_GB) BEFORE it takes the lock, never while holding it (foreman, 1 Jan); if memory ran short by the
# time its turn came, it gives the lock back and waits again outside it. A failed or killed voice run is tried twice more.
# Usage: voice_chain.sh 2026-12-21-liquidglass [more episodes]
cd ~/hermes-run/Hermes/Motion_as_kit || exit 1
LOCK=~/.voice.lock
LOCK_WAIT="${VOICE_LOCK_WAIT:-21600}"
export VOICE_SLICE_S="${VOICE_SLICE_S:-1800}"
N=$(nproc); CORES="${TTS_CORES:-0-$((N-2))}"
PY=~/hermes-run/venv-media/bin/python
NI=$(nice); ADJ=$((10 - NI)); [ "$ADJ" -lt 0 ] && ADJ=0   # absolute niceness 10 (a nice-10 shell stays at 10 instead of 19)
LOGS=~/hermes-run/batch/logs
mkdir -p "$LOGS"
FAILED=0

loop_gate() {  # RUNBOOK section 5: a Short of a run launched from Wed 23 Dec 21:50 IST keeps a loop chain (loopcheck.py must PASS); any script that carries one is checked too
  local script=episodes/$1/script.json
  case "$1" in *-short) ;; *) return 0;; esac
  [ -f "$script" ] || return 0
  if [[ "${PAIR_RUNID:-}" > "r20261223-2150" ]] || grep -q '"opens"' "$script"; then
    $PY analysis/loopcheck.py "$script"
  fi
}

holds_lock() {  # true when this shell already holds the lock (flock(1) above it, a 9>lock redirection): taking it again would wait for ourselves
  local ino
  ino=$(stat -c %i "$LOCK" 2>/dev/null) || return 1
  grep -hs '^lock:' /proc/$$/fdinfo/* 2>/dev/null | grep -v -- '->' | grep -q "FLOCK.*:${ino} "
}

mem_gb() { awk '/^MemAvailable:/{print int($2 / 1048576)}' "${VOICE_MEMINFO:-/proc/meminfo}"; }

mem_short() {  # a Chatterbox job (the worker takes ~3 GB and Whisper ~1 GB) needs ~5 GB free
  grep -q '"chatterbox"' "episodes/$1/episode.json" 2>/dev/null && [ "$(mem_gb)" -lt "${VOICE_MIN_GB:-5}" ]
}

wait_for_memory() {  # never under the voice lock
  local ep=$1 i=0
  while mem_short "$ep"; do
    [ $((i % 5)) = 0 ] && echo "waiting for ${VOICE_MIN_GB:-5} GB of free memory ($(mem_gb) GB now), without the voice lock"
    touch "episodes/$ep"  # the supervisor counts it as progress
    sleep "${VOICE_MEM_POLL_S:-60}"; i=$((i + 1))
  done
}

take_lock() {  # fd 9 is the lock file. ONE blocking flock keeps our place in the queue (retrying would go to the back each time); a ticker without fd 9
  local rc ticker  # touches the episode meanwhile (the supervisor counts it as progress)
  flock -n 9 && return 0
  ( exec 9>&-; while /bin/sleep 600 >/dev/null 2>&1; do echo "still waiting for the voice lock"; touch "episodes/$1"; done ) &
  ticker=$!
  flock -w "$LOCK_WAIT" 9; rc=$?
  kill "$ticker" 2>/dev/null; wait "$ticker" 2>/dev/null
  return "$rc"
}

steps() {
  local ep=$1 rc
  mem_short "$ep" && return 76  # memory ran short while we waited for the lock: give it back
  echo "=== $ep running $(date -Is)"
  export EPISODE=$ep KOKORO_THREADS=3
  taskset -c "$CORES" nice -n $ADJ $PY analysis/tts_kokoro.py 2>&1 | tail -45
  rc=${PIPESTATUS[0]}
  [ "$rc" = 0 ] || return "$rc"  # 75: a slice is done; anything else: the voice failed, so do not align a stale voiceover
  taskset -c "$CORES" nice -n $ADJ $PY analysis/align_vo.py > "$LOGS/align_$ep.log" 2>&1 && echo "aligned" || { echo "ALIGN FAILED"; tail -5 "$LOGS/align_$ep.log"; }
  taskset -c "$CORES" nice -n $ADJ $PY analysis/audio_vo.py 2>&1 | tail -4
}

for ep in "$@"; do
  if ! loop_gate "$ep"; then
    echo "=== $ep NOT voiced: the loop chain check failed (RUNBOOK section 5): fix script.json, then run again"
    FAILED=1
    continue
  fi
  echo "=== $ep $(date -Is) (waiting for the voice lock if another voice job runs)"
  tries=0
  while :; do
    if holds_lock; then
      steps "$ep"; rc=$?
      [ "$rc" = 76 ] && echo "=== $ep: not enough free memory and this shell already holds the voice lock: run voice_chain.sh plainly (it waits without the lock)" && break
    else
      wait_for_memory "$ep"
      (
        take_lock "$ep" || { echo "could not get the voice lock"; exit 1; }
        steps "$ep"
      ) 9>"$LOCK"
      rc=$?
    fi
    if [ "$rc" = 76 ]; then
      echo "=== $ep: memory ran short while waiting for the voice lock; the lock is given back"
      sleep "${VOICE_MEM_POLL_S:-60}"
    elif [ "$rc" = 75 ]; then
      tries=0
      echo "=== $ep: a slice is done; the voice lock is free for other jobs for a moment"
      sleep "${VOICE_SLICE_GAP_S:-60}"
    elif [ "$rc" != 0 ] && [ "$tries" -lt 2 ]; then
      tries=$((tries + 1))
      echo "=== $ep: the voice failed (exit $rc; killed for memory?): trying again in a minute, finished takes are cached"
      sleep 60
    else
      break
    fi
  done
  [ "$rc" = 0 ] || { echo "=== $ep VOICE FAILED (exit $rc)"; FAILED=1; }
done
echo "[chain done] $(date -Is)"
exit $FAILED
