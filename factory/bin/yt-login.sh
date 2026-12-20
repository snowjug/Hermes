#!/usr/bin/env bash
# yt-login.sh: the one-time YouTube sign-in for the upload robot on this VM (the OWNER does the signing in).
#
# It starts a private virtual screen (Xvfb), a VNC server that listens on 127.0.0.1 only (random password in a mode-600
# file), noVNC on 127.0.0.1:6080, and runs `ytauto login`: plain Chrome on the automation profile at
# studio.youtube.com. Open the screen through an SSH tunnel from your own computer:
#
#   ssh -L 6080:localhost:6080 USER@VM-ADDRESS        (leave it open, then run this script in that session)
#   http://localhost:6080/vnc.html?autoconnect=true&resize=scale     (the password is in ~/hermes-run/vnc-password.txt)
#
# Sign in to YouTube Studio with the Google account that owns @tooladay, complete whatever Google asks, and when Studio
# shows the channel close Chrome (Ctrl+Shift+Q). `ytauto login` then removes yt-automation/NEEDS_LOGIN and the next cron
# tick uploads the queued Short. This script never types or stores a Google password and stops everything it started.
#
#   YT_LOGIN_NOVNC_PORT (6080)  YT_LOGIN_VNC_PORT (5990)  YT_LOGIN_SIZE (1366x900)  YT_LOGIN_NO_LOGIN=1 (start the pieces only)
set -euo pipefail

H="$HOME/hermes-run"
YT="$H/Hermes/yt-automation"
RUN="$H/run"
PASSFILE="$H/vnc-password.txt"
RFBAUTH="$RUN/vnc.rfbauth"
NOVNC_PORT="${YT_LOGIN_NOVNC_PORT:-6080}"
VNC_PORT="${YT_LOGIN_VNC_PORT:-5990}"
SIZE="${YT_LOGIN_SIZE:-1366x900}"
export PATH="$HOME/.local/bin:/usr/local/bin:/usr/bin:/bin"
mkdir -p "$RUN" && chmod 700 "$RUN"

pids=()
cleanup() {
  trap - EXIT INT TERM
  for ((i = ${#pids[@]} - 1; i >= 0; i--)); do kill "${pids[$i]}" 2>/dev/null || true; done
  sleep 1
  for p in "${pids[@]}"; do kill -0 "$p" 2>/dev/null && kill -9 "$p" 2>/dev/null || true; done
  rm -f "$RUN/yt-login.pids" "$RUN/yt-login.display"
  echo "stopped the sign-in screen"
}
trap cleanup EXIT
trap 'exit 130' INT
trap 'exit 143' TERM

if [ -s "$RUN/yt-login.pids" ] && kill -0 "$(head -n1 "$RUN/yt-login.pids")" 2>/dev/null; then
  echo "the sign-in screen is already running (see $RUN/yt-login.pids); open http://localhost:$NOVNC_PORT/vnc.html" >&2
  trap - EXIT INT TERM
  exit 1
fi
for port in "$NOVNC_PORT" "$VNC_PORT"; do
  if ss -ltn "( sport = :$port )" 2>/dev/null | grep -q LISTEN; then echo "port $port is in use; set YT_LOGIN_NOVNC_PORT / YT_LOGIN_VNC_PORT" >&2; exit 1; fi
done

# a random VNC password: kept in a mode-600 file for you, and hashed for x11vnc
umask 077
pw="$(python3 -c 'import secrets,string; print("".join(secrets.choice(string.ascii_letters + string.digits) for _ in range(8)))')"
printf '%s\n' "$pw" > "$PASSFILE"
x11vnc -storepasswd "$pw" "$RFBAUTH" >/dev/null 2>&1
unset pw
chmod 600 "$PASSFILE" "$RFBAUTH"
umask 022

# the first free X display from :99 up (xvfb-run -a, used by the cron tick, takes the next free one)
disp=""
for n in $(seq 99 130); do
  if [ ! -e "/tmp/.X${n}-lock" ] && [ ! -e "/tmp/.X11-unix/X${n}" ]; then disp=":$n"; break; fi
done
[ -n "$disp" ] || { echo "no free X display" >&2; exit 1; }
Xvfb "$disp" -screen 0 "${SIZE}x24" -nolisten tcp >"$RUN/xvfb.log" 2>&1 &
pids+=($!)
for _ in $(seq 1 50); do [ -e "/tmp/.X11-unix/X${disp#:}" ] && break; sleep 0.2; done
[ -e "/tmp/.X11-unix/X${disp#:}" ] || { echo "Xvfb did not start; see $RUN/xvfb.log" >&2; exit 1; }

x11vnc -display "$disp" -localhost -rfbport "$VNC_PORT" -rfbauth "$RFBAUTH" -forever -shared -noxdamage -quiet >"$RUN/x11vnc.log" 2>&1 &
pids+=($!)
websockify --web /usr/share/novnc "127.0.0.1:$NOVNC_PORT" "127.0.0.1:$VNC_PORT" >"$RUN/websockify.log" 2>&1 &
pids+=($!)
printf '%s\n' "${pids[@]}" > "$RUN/yt-login.pids"
echo "$disp" > "$RUN/yt-login.display"
for _ in $(seq 1 50); do
  ss -ltn "( sport = :$VNC_PORT )" 2>/dev/null | grep -q LISTEN && ss -ltn "( sport = :$NOVNC_PORT )" 2>/dev/null | grep -q LISTEN && break
  sleep 0.2
done

cat <<EOF
The sign-in screen is up (display $disp, VNC on 127.0.0.1:$VNC_PORT, noVNC on 127.0.0.1:$NOVNC_PORT; nothing listens outside this VM).

  1. On your computer:  ssh -L $NOVNC_PORT:localhost:$NOVNC_PORT USER@VM-ADDRESS     (this session is that tunnel's other end)
  2. Open:              http://localhost:$NOVNC_PORT/vnc.html?autoconnect=true&resize=scale
  3. Password:          the one line in $PASSFILE (cat it in this session)
  4. In the window: sign in to YouTube Studio with the account that owns @tooladay and complete any check Google shows.
     When Studio shows your channel, close Chrome (Ctrl+Shift+Q). This script then finishes and uploads are enabled.
EOF

if [ "${YT_LOGIN_NO_LOGIN:-0}" = "1" ]; then
  echo "YT_LOGIN_NO_LOGIN=1: pieces started, not running ytauto login. Press Ctrl+C (or send SIGTERM to this script) to stop them."
  while true; do sleep 3600 & wait $!; done
fi
cd "$YT"
DISPLAY="$disp" .venv/bin/ytauto login &
login_pid=$!
pids+=("$login_pid")
if wait "$login_pid"; then
  echo "signed in: NEEDS_LOGIN is gone and the next cron tick (every 10 minutes) uploads the queued Short."
else
  echo "still signed out: run ~/hermes-run/bin/yt-login.sh again (Google may have asked for a step that was not finished)." >&2
  exit 1
fi
