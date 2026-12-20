#!/usr/bin/env bash
# Starts the autonomous Hermes BATCH producer (4 tool pairs) in this terminal; run it inside tmux session `hermes`, window `agent`.
# Same shape as the owner's Tailgate agent: autopilot, Claude Sonnet 5.5, max reasoning effort, 1M context (long_context).
cd "$HOME/hermes-run/Hermes" || exit 1
mkdir -p "$HOME/hermes-run/copilot-logs" "$HOME/hermes-run/batch"
export PATH="$HOME/.local/bin:$PATH"
BRIEF="$HOME/hermes-run/BRIEF2.md"
PROMPT="You are the autonomous producer for the Tool Man (@tooladay) channel on this VM. Read $BRIEF first and follow it exactly: it holds the owner's request (4 tool pairs = 4 videos + 4 Shorts in 8 different styles, DeskDive is one of the tools, schedule everything at the best times), the hard rules (the owner's Tailgate and Beekeeper projects share this machine: never touch them), the current state of the machine and the channel, the quality bar, the pipeline upgrades to do first, the gates and the scheduling guidance. Then read the files it lists, run git status, read ~/hermes-run/PROGRESS.md and ~/hermes-run/batch/status.json if they exist, and continue from whatever is on disk. Do not stop to ask questions: if something is blocked, record it in PROGRESS.md and continue with the best fallback. Never type any password and never complete any Google verification."
exec copilot --autopilot --yolo --no-ask-user \
  --model "${AGENT_MODEL:-claude-sonnet-5.5}" \
  --reasoning-effort "${AGENT_EFFORT:-max}" \
  --context "${AGENT_CONTEXT:-long_context}" \
  --max-autopilot-continues "${MAX_CONTINUES:-600}" \
  --log-dir "$HOME/hermes-run/copilot-logs" \
  --deny-tool='shell(pkill:*)' --deny-tool='shell(killall:*)' \
  --deny-tool='shell(tmux kill-server:*)' --deny-tool='shell(tmux kill-session:*)' \
  --deny-tool='shell(reboot:*)' --deny-tool='shell(shutdown:*)' --deny-tool='shell(sudo reboot:*)' --deny-tool='shell(sudo shutdown:*)' \
  --deny-tool='shell(systemctl:*)' --deny-tool='shell(sudo systemctl:*)' \
  --deny-tool='shell(git push)' --deny-tool='shell(crontab -r)' \
  --deny-tool='write(~/Tailgate/**)' --deny-tool='write(~/Tailgate-bench-v2/**)' --deny-tool='write(~/.tailgate/**)' --deny-tool='read(~/.tailgate/**)' \
  --deny-tool='write(~/Beekeeper/**)' --deny-tool='write(~/beekeeper-run/**)' --deny-tool='read(~/beekeeper-run/**)' \
  --deny-tool='write(~/.ssh/**)' --deny-tool='read(~/.ssh/**)' \
  -i "$PROMPT"

