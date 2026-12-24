#!/bin/bash
# One foreman shift (brief: FOREMAN-BRIEF.md), then publish the knowledge. Started by run.sh.
cd "$HOME/foreman" || exit 1
export PATH="$HOME/.local/bin:/usr/local/bin:/usr/bin:/bin:$PATH"
mkdir -p copilot-logs kb
echo "shift start $(date -u '+%F %R') UTC" >>shifts.log
timeout --foreground 150m copilot -p "Read ~/foreman/FOREMAN-BRIEF.md and work one full shift, then stop." \
  --autopilot --yolo --no-ask-user \
  --model "${AGENT_MODEL:-claude-sonnet-5.6}" --reasoning-effort max --context long_context \
  --max-autopilot-continues 300 --log-dir "$HOME/foreman/copilot-logs" \
  --deny-tool='shell(pkill:*)' --deny-tool='shell(killall:*)' \
  --deny-tool='shell(tmux kill-server:*)' --deny-tool='shell(tmux kill-session:*)' \
  --deny-tool='shell(reboot:*)' --deny-tool='shell(shutdown:*)' --deny-tool='shell(sudo:*)' \
  --deny-tool='shell(systemctl:*)' --deny-tool='shell(crontab:*)' \
  --deny-tool='shell(git push)' --deny-tool='shell(git push:*)' --deny-tool='shell(git add:*)' --deny-tool='shell(git commit:*)' \
  --deny-tool='shell(git checkout:*)' --deny-tool='shell(git reset:*)' --deny-tool='shell(git clean:*)' --deny-tool='shell(git stash:*)' \
  --deny-tool='write(~/publish/publish.py)' --deny-tool='write(~/publish/mask.txt)' \
  --deny-tool='write(~/hermes-run/Hermes/yt-automation/browser-profile/**)' --deny-tool='read(~/hermes-run/Hermes/yt-automation/browser-profile/**)' \
  --deny-tool='read(~/hermes-run/secrets/**)' --deny-tool='write(~/hermes-run/secrets/**)' \
  --deny-tool='write(~/Tailgate/**)' --deny-tool='write(~/Tailgate-bench-v2/**)' --deny-tool='write(~/.tailgate/**)' --deny-tool='read(~/.tailgate/**)' \
  --deny-tool='write(~/Beekeeper/**)' --deny-tool='write(~/beekeeper-run/**)' --deny-tool='read(~/beekeeper-run/**)' \
  --deny-tool='write(~/.ssh/**)' --deny-tool='read(~/.ssh/**)' \
  --deny-tool='read(~/.copilot/config.json)' --deny-tool='read(~/.config/gh/**)'
echo "shift end $(date -u '+%F %R') UTC, copilot exit $?" >>shifts.log
python3 "$HOME/publish/publish.py" >>"$HOME/publish/publish.log" 2>&1
