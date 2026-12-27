#!/usr/bin/env bash
# voice_chain.sh <episode>...: TTS per episode.json voice.engine (Chatterbox, Ming or Kokoro; checked by Whisper) -> forced alignment -> audio data. audio_vo.py masters the voice first
# (episode.json "voice": {"master": ...}, on by default; analysis/master_vo.py), so the finished voiceover.wav/.mp3 are the mastered voice.
# One voice job at a time machine-wide: every episode runs under ~/hermes-run/.tts.lock (flock), nice 10, cores 0..nproc-2 ($TTS_CORES).
# Wrapping this script in `flock ~/hermes-run/.tts.lock ...` is harmless: a lock this shell already holds is not taken again.
# A Chatterbox episode first waits for ~7 GB of free memory ($VOICE_MIN_GB, at most 2 h).
# Usage: voice_chain.sh 2026-12-21-liquidglass [more episodes]
cd ~/hermes-run/Hermes/Motion_as_kit || exit 1
LOCK=~/hermes-run/.tts.lock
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

mem_gb() { awk '/^MemAvailable:/{print int($2 / 1048576)}' /proc/meminfo; }

wait_for_memory() {  # Chatterbox needs ~7 GB, and another factory's voice jobs share this 16 GB VM: wait up to 2 h, then go anyway (zram swap)
  local ep=$1 need=${VOICE_MIN_GB:-7} i=0
  grep -q '"chatterbox"' "episodes/$ep/episode.json" 2>/dev/null || return 0
  while [ "$(mem_gb)" -lt "$need" ] && [ "$i" -lt 120 ]; do
    [ $((i % 10)) = 0 ] && echo "waiting for $need GB of free memory ($(mem_gb) GB now)"
    touch "episodes/$ep"  # the supervisor counts it as progress
    sleep 60; i=$((i + 1))
  done
}

steps() {
  local ep=$1
  wait_for_memory "$ep"
  echo "=== $ep running $(date -Is)"
  export EPISODE=$ep KOKORO_THREADS=3
  taskset -c "$CORES" nice -n $ADJ $PY analysis/tts_kokoro.py 2>&1 | tail -45
  taskset -c "$CORES" nice -n $ADJ $PY analysis/align_vo.py > "$LOGS/align_$ep.log" 2>&1 && echo "aligned" || { echo "ALIGN FAILED"; tail -5 "$LOGS/align_$ep.log"; }
  taskset -c "$CORES" nice -n $ADJ $PY analysis/audio_vo.py 2>&1 | tail -4
}

for ep in "$@"; do
  if ! loop_gate "$ep"; then
    echo "=== $ep NOT voiced: the loop chain check failed (RUNBOOK section 5): fix script.json, then run again"
    FAILED=1
    continue
  fi
  echo "=== $ep $(date -Is) (waiting for the TTS lock if another voice job runs)"
  if holds_lock; then
    steps "$ep"
  else
    (
      flock -w 7200 9 || { echo "could not get the TTS lock"; exit 1; }
      steps "$ep"
    ) 9>"$LOCK"
  fi
done
echo "[chain done] $(date -Is)"
exit $FAILED
