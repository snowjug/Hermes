#!/usr/bin/env bash
# daily_check.sh: one compact overnight check of the daily factory (for the idle agent; read-only).
TZ=Asia/Kolkata date '+%a %d %b %H:%M IST'
H=~/hermes-run
echo "--- runs"
for d in $H/daily/runs/r*/; do
  r=$(basename "$d")
  st=$(python3 - "$d" <<'EOF'
import json, sys, os, time
d = sys.argv[1]
try:
    s = json.load(open(d + "STATUS.json"))
except Exception:
    s = {}
flag = "DONE" if os.path.exists(d + "DONE") else "FAILED" if os.path.exists(d + "FAILED") else "run"
newest = 0
for dp, dn, fn in os.walk(d):
    for f in fn:
        if f in ("meta.json", "SUPERVISOR.log"):
            continue
        try:
            newest = max(newest, os.stat(os.path.join(dp, f)).st_mtime)
        except OSError:
            pass
age = f"{(time.time() - newest) / 60:.0f}m" if newest else "-"
t = (s.get("topic") or {}).get("name", "-")
print(f"{flag} stage={s.get('stage')} topic={t} eps={','.join(s.get('episodes') or [])} last_write={age} ago")
EOF
)
  alive=$(pgrep -f "pair builder $r" | head -1)
  echo "$r  alive=${alive:+yes}${alive:-NO}  $st"
done
echo "--- topics (claims)"; python3 $H/bin/topic_claim.py list | tail -5
echo "--- render queue"; python3 $H/bin/rq list 2>&1 | grep -E "running|queued" | cut -c1-150 | head -6
echo "--- machine"; grep MemAvailable /proc/meminfo | awk '{printf "mem avail %.1f GB, ", $2/1048576}'; df -h ~ | tail -1 | awk '{printf "disk free %s, ", $4}'; uptime | sed 's/.*load/load/'
echo "--- owner projects"; (ss -ltn | grep -E ':5173|:8000' | awk '{printf "%s ", $4}'); tmux has-session -t tailgate 2>/dev/null && echo -n "tailgate-up "; tmux has-session -t beekeeper 2>/dev/null && echo "beekeeper-up"
echo "--- supervisor"; python3 -c "
import json; d=json.load(open('$H/daily/heartbeat.json')); print('heartbeat', d['ts'], 'errors', d.get('errors'))"; ls $H/daily/ALERT.md 2>/dev/null && head -5 $H/daily/ALERT.md
crontab -l | grep -v '^#' | grep -c -E "ytauto tick|ytauto verify|daily_supervisor|beekeeper" | awk '{print "cron lines of interest:", $1, "(expect 5)"}'
tail -4 $H/daily/supervisor.log | cut -c1-200
