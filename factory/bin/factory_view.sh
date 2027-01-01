#!/usr/bin/env bash
# factory_view.sh: one-screen live view of the Tool Man daily factory. The supervisor keeps it running under `watch` in tmux window `factory` of session hermes
# (attach with: tmux attach -t hermes, then Ctrl-b and the window number of `factory`). Read-only: it only prints.
export TZ=Asia/Kolkata
D="$HOME/hermes-run/daily"
echo "TOOL MAN DAILY FACTORY   $(date '+%a %d %b %H:%M:%S IST')"
echo "goal (daily/NEW-FORMAT.md, from 2 Jan): a long video Tue + Fri 20:00 with its Short 22:00 and a Short 18:30; one Short 22:00 on the other days"
if [ -f "$D/heartbeat.json" ]; then
  age=$(( ($(date +%s) - $(stat -c %Y "$D/heartbeat.json")) / 60 ))
  if [ "$age" -le 15 ]; then echo "supervisor: alive, last pass $age min ago (cron, every 10 min)"; else echo "supervisor: STALE, last pass $age min ago (check cron)"; fi
else
  echo "supervisor: no heartbeat yet"
fi
[ -f "$D/PAUSE" ] && echo "*** PAUSED: no new builders until you rm $D/PAUSE ***"
[ -f "$D/STOP" ] && echo "*** STOPPED: builders killed until you rm $D/STOP ***"
[ -f "$D/NO-BUMP" ] && echo "kill switch NO-BUMP is set: breaking pairs may not displace scheduled pairs (rm $D/NO-BUMP to allow)"
[ -f "$D/NO-TREND-AUTO" ] && echo "kill switch NO-TREND-AUTO is set: the trend scan may not add priority entries by itself (rm $D/NO-TREND-AUTO to allow)"
if [ -f "$D/ALERT.md" ]; then echo "*** ALERT ***"; head -n 6 "$D/ALERT.md" | cut -c1-180; fi
echo
echo "PRIORITY ENTRIES AND THE BREAKING LANE (one breaking builder at a time, outside the normal cadence)"
python3 "$HOME/hermes-run/bin/priority.py" list 2>/dev/null | cut -c1-150
grep -E '^- (breaking run|breaking lane waiting)' "$D/STATUS.md" 2>/dev/null | cut -c1-170
bump=$(grep -E '"event": "bump_' "$D/supervisor.log" 2>/dev/null | tail -n 1 | cut -c1-170)
[ -n "$bump" ] && echo "last slot bump: $bump"
echo
echo "QUOTAS (last 24 h / last 4 videos)"
python3 "$HOME/hermes-run/bin/topic_claim.py" quota 2>/dev/null | python3 -c '
import json, sys
try:
    q = json.load(sys.stdin)
except ValueError:
    sys.exit(0)
lanes = q.get("claims_by_lane_last_24h", {})
print("  claims by lane, last 24 h: " + ", ".join(f"{k} {v}" for k, v in lanes.items()))
print("  formats of the last 4 videos: " + ", ".join(f"{k} {v}" for k, v in q.get("last4_videos_by_format", {}).items()))
print("  the next builder owes: " + ("a TREND topic" if q.get("need_trend") else "no trend topic") + " | " + ("a TRANSFORMATION video" if q.get("need_transformation") else "no transformation video"))
'
echo
age="no scan yet"
[ -f "$D/trends.json" ] && age="scan $(( ($(date +%s) - $(stat -c %Y "$D/trends.json")) / 60 )) min ago, every 3 h"
echo "HOT NOW: top 3 of daily/TRENDS.md ($age)"
awk -F'|' '/^\| [0-9]+ \|/ && $2+0 <= 3 { for (i = 3; i <= 10; i++) gsub(/^ +| +$/, "", $i); printf "  #%d %-34s score %-5s HN %-5s stars %-8s %s%s\n", $2, $3, $4, ($8 == "" ? "-" : $8), $7, ($10 ~ /BREAKING/ ? "BREAKING " : ""), ($10 ~ /RADIO/ ? "RADIO (RUNBOOK 3a)" : "") }' "$D/TRENDS.md" 2>/dev/null
echo
an="not read yet"
[ -f "$D/analytics-state.json" ] && an="$(python3 -c 'import json,sys; print(json.load(open(sys.argv[1])).get("state", "?"))' "$D/analytics-state.json" 2>/dev/null | cut -c1-110)"
echo "ANALYTICS (daily/ANALYTICS.md, read by the topic stage; refreshed daily from 14:30 IST): $an"
pb="$D/PLAYBOOK.md"; pa="missing"
[ -f "$pb" ] && pa="$(( ($(date +%s) - $(stat -c %Y "$pb")) / 3600 )) h ago"
echo "LEARNING LOOP: mistakes: $(python3 "$HOME/hermes-run/bin/mistakes.py" status 2>/dev/null || echo unreadable) | PLAYBOOK.md updated $pa"
rv="not run yet"
[ -f "$D/review-state.json" ] && rv="$(python3 -c 'import json,sys; print(json.load(open(sys.argv[1])).get("state", "?"))' "$D/review-state.json" 2>/dev/null | cut -c1-120)"
[ -f "$D/NO-REVIEW" ] && rv="switched off (daily/NO-REVIEW)"
echo "RESULTS: $(python3 "$HOME/hermes-run/bin/retro.py" hitrate 2>/dev/null || echo unreadable) | REVIEW: $rv"
echo "STUDIO CHORES (pinned comment, Short's Related video; daily/NO-CHORES stops them): $(python3 "$HOME/hermes-run/bin/studio_chores.py" --status 2>/dev/null | cut -c1-140 || echo unreadable)"
echo
echo "NEXT SLOTS AND WHO HOLDS THEM"
python3 "$HOME/hermes-run/bin/next_pair_slots.py" --table 5 2>/dev/null | grep -v "(past)" | cut -c1-120
echo
sed -n '/^## Builders/,/^## Scheduled/p' "$D/STATUS.md" 2>/dev/null | grep -v '^## Scheduled' | cut -c1-170
echo "RENDER QUEUE (not finished)"
python3 "$HOME/hermes-run/bin/rq" list 2>/dev/null | grep -v " done " | head -7 | cut -c1-120
echo
sed -n '/^## Last events/,/^## Machine/p' "$D/STATUS.md" 2>/dev/null | grep -v '^## Machine' | tail -n 7 | cut -c1-170
sed -n '/^## Machine/,$p' "$D/STATUS.md" 2>/dev/null | tail -n +2 | head -4 | cut -c1-170
n=$(grep -c '^## ' "$D/OWNER-TODO.md" 2>/dev/null)
echo
echo "owner to-do: ${n:-0} run(s) listed in $D/OWNER-TODO.md"
