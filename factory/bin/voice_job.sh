#!/usr/bin/env bash
# voice_job.sh COMMAND...: one voice / TTS model job at a time machine-wide (~/.voice.lock). Free memory ($VOICE_MIN_MB, default 5000) is waited for BEFORE
# the lock is taken, never while holding it (foreman, 1 Jan); if it ran short by the time the turn came, the lock is given back and the wait starts again.
min=${VOICE_MIN_MB:-5000}
free_mb() { free -m | awk '/^Mem:/{print $7}'; }
if [ "$1" = --locked ]; then
  shift
  [ "$(free_mb)" -ge "$min" ] || exit 75
  exec "$@"
fi
while :; do
  until [ "$(free_mb)" -ge "$min" ]; do sleep 30; done
  flock "$HOME/.voice.lock" "$0" --locked "$@"
  code=$?
  [ "$code" -eq 75 ] || exit "$code"
  sleep 30
done
